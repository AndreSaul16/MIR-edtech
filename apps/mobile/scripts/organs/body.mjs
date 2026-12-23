/**
 * Genera public/organos/cuerpo.glb (cuerpo completo por capas) a partir de BodyParts3D 4.0,
 * en la conversión de github.com/ashemag/human-atlas. Datos: CC BY 4.0.
 * Descarga los originales (unos 59 MB) la primera vez, fijados a un commit.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { clasificar } from './nombres.mjs';
import { sombras } from './sombra.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const source = resolve(root, '.organ-cache/body');
const ORIGEN = 'https://raw.githubusercontent.com/ashemag/human-atlas/1c38bf35c254a891200d3cedecfd57abebe83d8d/public/models';
async function original(name) {
  const path = resolve(source, name);
  try { return await readFile(path); } catch { /* aún no descargado */ }
  const response = await fetch(`${ORIGEN}/${name}`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  await writeFile(path, bytes); return bytes;
}
/** Fracción de triángulos que se conserva por capa: el original (2,3 M) no cabe en un móvil. */
const RATIO = { huesos: 0.3, musculos: 0.24, visceras: 0.35, arterias: 0.22, venas: 0.2, nervioso: 0.3 };
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, mkdir(source, { recursive: true })]);
const atlas = JSON.parse((await original('atlas.json')).toString('utf8'));
const chunks = await Promise.all(atlas.chunks.map(async (_, i) => { const b = await original(`body-${i}.bin`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }));

const groups = new Map(); let sideErrors = 0; const skipped = new Set();
for (const part of atlas.parts) {
  const info = clasificar(part);
  if (!info) { skipped.add(part.name); continue; }
  const x = (part.bounds[0][0] + part.bounds[1][0]) / 2;
  // +x es la izquierda del cuerpo. Manda la geometría: el flexor corto del pulgar viene con los lados cambiados.
  if ((info.lado === 'izq.' && x < -0.002) || (info.lado === 'dcho.' && x > 0.002)) { sideErrors++; info.lado = x > 0 ? 'izq.' : 'dcho.'; }
  const key = `${info.capa}|${info.nombre}|${info.lado}`;
  if (!groups.has(key)) groups.set(key, { ...info, parts: [] });
  groups.get(key).parts.push(part);
}

const document = new Document(); const buffer = document.createBuffer(); const scene = document.createScene('cuerpo');
document.getRoot().getAsset().copyright = 'BodyParts3D, © The Database Center for Life Science, CC BY 4.0, vía ashemag/human-atlas. Modificado: agrupado, simplificado y traducido.';
const material = document.createMaterial('tejido').setDoubleSided(true);
const accessor = (type, array) => document.createAccessor().setType(type).setArray(array).setBuffer(buffer);
const tris = {}; let n = 0; const piezas = [];
for (const { capa, nombre, lado, parts } of groups.values()) {
  const positions = []; const normals = []; const indices = [];
  for (const part of parts) {
    const bytes = chunks[part.chunk];
    const raw = new Float32Array(bytes, part.positions, part.vertexCount * 3);
    const rawIndices = new Uint32Array(bytes, part.indices, part.indexCount);
    // Se sueldan los vértices repetidos en las costuras; si no, el simplificador las trata como bordes y apenas reduce.
    const seen = new Map(); const points = []; const weld = new Uint32Array(part.vertexCount);
    for (let i = 0; i < part.vertexCount; i++) {
      const key = `${Math.round(raw[i * 3] * 1e5)},${Math.round(raw[i * 3 + 1] * 1e5)},${Math.round(raw[i * 3 + 2] * 1e5)}`;
      if (!seen.has(key)) { seen.set(key, points.length / 3); points.push(raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]); }
      weld[i] = seen.get(key);
    }
    const p = new Float32Array(points); const kept = [];
    for (let i = 0; i < rawIndices.length; i += 3) {
      const [x, y, z] = [weld[rawIndices[i]], weld[rawIndices[i + 1]], weld[rawIndices[i + 2]]];
      if (x !== y && y !== z && x !== z) kept.push(x, y, z);
    }
    const all = new Uint32Array(kept);
    const target = Math.max(40, Math.floor(all.length / 3 * RATIO[capa])) * 3;
    const [reduced] = target < all.length ? MeshoptSimplifier.simplify(all, p, 3, target, 0.06) : [all];
    const [remap, count] = MeshoptSimplifier.compactMesh(reduced);
    const base = positions.length / 3; const at = new Uint32Array(count); const n3 = new Float32Array(count * 3);
    remap.forEach((to, from) => { if (to !== 0xffffffff) at[to] = from; });
    for (let i = 0; i < reduced.length; i += 3) {
      const [a, b, c] = [at[reduced[i]] * 3, at[reduced[i + 1]] * 3, at[reduced[i + 2]] * 3];
      const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]]; const v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) n3[reduced[i + j] * 3 + k] += f[k];
    }
    for (let i = 0; i < count; i++) {
      const l = Math.hypot(n3[i * 3], n3[i * 3 + 1], n3[i * 3 + 2]) || 1;
      for (let k = 0; k < 3; k++) { positions.push(p[at[i] * 3 + k]); normals.push(n3[i * 3 + k] / l); }
    }
    for (const i of reduced) indices.push(base + i);
  }
  tris[capa] = (tris[capa] ?? 0) + indices.length / 3;
  piezas.push({ capa, nombre: lado ? `${nombre} (${lado})` : nombre, positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint32Array(indices) });
}
// La sombra se calcula capa a capa: las capas se encienden y apagan, y un músculo oculto no debe oscurecer el hueso.
for (const capa of new Set(piezas.map((p) => p.capa))) {
  const suyas = piezas.filter((p) => p.capa === capa);
  sombras(suyas, { radio: 0.05, rayos: 32, salto: 0.0005 }).forEach((s, i) => { suyas[i].sombra = s.filter((_, k) => k % 2 === 0); });
}
for (const { capa, nombre, positions, normals, indices, sombra } of piezas) {
  scene.addChild(document.createNode(`p${n++}`).setExtras({ capa, nombre })
    .setMesh(document.createMesh().addPrimitive(document.createPrimitive().setMaterial(material)
      .setIndices(accessor('SCALAR', indices)).setAttribute('POSITION', accessor('VEC3', positions))
      .setAttribute('NORMAL', accessor('VEC3', normals)).setAttribute('_SOMBRA', accessor('SCALAR', sombra).setNormalized(true)))));
}
// Un único volumen de cuantización: todas las piezas comparten transformación y se pueden dibujar por lotes.
await document.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene', quantizePosition: 16 }));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const glb = await io.writeBinary(document);
await writeFile(resolve(root, 'public/organos/cuerpo.glb'), glb);
console.log(`cuerpo: ${groups.size} estructuras, ${Object.values(tris).reduce((a, b) => a + b)} triángulos, ${(glb.byteLength / 1024 / 1024).toFixed(2)} MB; lados corregidos: ${sideErrors}; omitidas: ${skipped.size}`, tris);
if (process.env.VERBOSE) console.log([...skipped].join(' | '));
