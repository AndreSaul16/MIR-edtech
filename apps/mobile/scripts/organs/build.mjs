/**
 * Genera public/organos/<órgano>.glb a partir del Human Reference Atlas.
 * Uso: pnpm organs [órgano…]
 * Cada estructura queda en un nodo con su id; el órgano se centra y escala a radio 1.
 */
import { access, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { contornos, tapar, volumen } from './cierre.mjs';
import { sombras } from './sombra.mjs';
import { FILES, MACIZAS, ORGANS, TAPAR } from './sources.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const cache = resolve(root, '.organ-cache');
const out = resolve(root, 'public/organos');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready, mkdir(cache, { recursive: true }), mkdir(out, { recursive: true })]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const loaded = new Map();
function load(file) {
  if (!loaded.has(file)) loaded.set(file, (async () => {
    const path = resolve(cache, `${file}.glb`);
    try { await access(path); } catch {
      const response = await fetch(FILES[file]);
      if (!response.ok) throw new Error(`${FILES[file]}: ${response.status}`);
      await writeFile(path, Buffer.from(await response.arrayBuffer()));
    }
    const document = await io.read(path);
    return new Map(document.getRoot().listNodes().map((node) => [node.getName().replace(/^(VH_F_|Allen_)/, ''), node]));
  })());
  return loaded.get(file);
}

/** Une las mallas y suelda vértices coincidentes (los originales traen normales duras). */
function gather(nodes, names, clip, label) {
  const index = new Map(); const positions = []; const triangles = [];
  for (const name of names) {
    const mesh = nodes.get(name)?.getMesh();
    if (!mesh) throw new Error(`${label}: no existe la malla «${name}»`);
    for (const primitive of mesh.listPrimitives()) {
      const source = primitive.getAttribute('POSITION').getArray();
      const indices = primitive.getIndices()?.getArray() ?? Uint32Array.from({ length: source.length / 3 }, (_, i) => i);
      const remap = new Uint32Array(source.length / 3);
      for (let i = 0; i < remap.length; i++) {
        const p = [source[i * 3], source[i * 3 + 1], source[i * 3 + 2]];
        const key = p.map((v) => Math.round(v * 2e6)).join();
        if (!index.has(key)) { index.set(key, positions.length / 3); positions.push(...p); }
        remap[i] = index.get(key);
      }
      for (let i = 0; i < indices.length; i += 3) {
        const [a, b, c] = [remap[indices[i]], remap[indices[i + 1]], remap[indices[i + 2]]];
        if (a === b || b === c || a === c) continue;
        const y = (positions[a * 3 + 1] + positions[b * 3 + 1] + positions[c * 3 + 1]) / 3;
        if (clip && (y < (clip.minY ?? -Infinity) || y > (clip.maxY ?? Infinity))) continue;
        triangles.push(a, b, c);
      }
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(triangles) };
}

function simplify({ positions, indices }, tris) {
  const [reduced] = indices.length / 3 > tris
    ? MeshoptSimplifier.simplify(indices, positions, 3, tris * 3, 0.02) : [indices];
  const [remap, count] = MeshoptSimplifier.compactMesh(reduced);
  const compact = new Float32Array(count * 3);
  for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) compact.set(positions.subarray(i * 3, i * 3 + 3), remap[i] * 3);
  return { positions: compact, indices: reduced };
}

function normals({ positions, indices }) {
  const n = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    const u = [0, 1, 2].map((k) => positions[b + k] - positions[a + k]);
    const v = [0, 1, 2].map((k) => positions[c + k] - positions[a + k]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const o of [a, b, c]) for (let k = 0; k < 3; k++) n[o + k] += f[k];
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
}

async function build(organ) {
  const parts = [];
  for (const [id, { file, nodes, tris, clip }] of Object.entries(ORGANS[organ])) {
    const mesh = simplify(gather(await load(file), nodes, clip, `${organ}/${id}`), tris);
    const part = { id, solid: !!MACIZAS[organ]?.includes(id), ...(TAPAR.includes(id) ? tapar(mesh) : mesh) };
    if (part.solid && contornos(part).length) throw new Error(`${organ}/${id}: no se puede cortar maciza, tiene ${contornos(part).length} huecos`);
    parts.push(part);
  }
  const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of parts) for (let i = 0; i < positions.length; i++) {
    min[i % 3] = Math.min(min[i % 3], positions[i]); max[i % 3] = Math.max(max[i % 3], positions[i]);
  }
  const center = min.map((v, k) => (v + max[k]) / 2);
  const scale = 2 / Math.max(...max.map((v, k) => v - min[k]));
  const document = new Document(); const buffer = document.createBuffer();
  document.getRoot().getAsset().copyright = 'Human Reference Atlas (HuBMAP), CC BY 4.0. Modificado: mallas agrupadas, simplificadas y reescaladas.';
  const scene = document.createScene(organ); const material = document.createMaterial('tejido').setDoubleSided(true);
  let total = 0;
  for (const part of parts) {
    part.normals = normals(part);
    part.positions = part.positions.map((v, i) => (v - center[i % 3]) * scale);
  }
  // Donde dos piezas macizas se pisan, la menor se pinta después: la sustancia negra se ve sobre el mesencéfalo.
  const solid = parts.filter((p) => p.solid).sort((a, b) => volumen(b) - volumen(a));
  const shade = sombras(parts);
  for (const [i, part] of parts.entries()) {
    const accessor = (type, array) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
    const primitive = document.createPrimitive().setMaterial(material).setIndices(accessor('SCALAR', part.indices))
      .setAttribute('POSITION', accessor('VEC3', part.positions)).setAttribute('NORMAL', accessor('VEC3', part.normals));
    primitive.setAttribute('_SOMBRA', accessor('VEC2', shade[i]).setNormalized(true));
    scene.addChild(document.createNode(part.id).setExtras(part.solid ? { maciza: solid.indexOf(part) } : {}).setMesh(document.createMesh(part.id).addPrimitive(primitive)));
    if (process.env.VERBOSE) {
      const mean = (c) => (shade[i].reduce((sum, v, k) => sum + (k % 2 === c ? v : 0), 0) / shade[i].length * 2 / 255).toFixed(2);
      console.log(`  ${part.id}: despejado montado ${mean(0)}, sola ${mean(1)}`);
    }
    total += part.indices.length / 3;
  }
  await document.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const glb = await io.writeBinary(document);
  await writeFile(resolve(out, `${organ}.glb`), glb);
  console.log(`${organ}: ${parts.length} estructuras, ${total} triángulos, ${(glb.byteLength / 1024).toFixed(0)} KB`);
}

const wanted = process.argv.slice(2);
for (const organ of wanted.length ? wanted : Object.keys(ORGANS)) await build(organ);
