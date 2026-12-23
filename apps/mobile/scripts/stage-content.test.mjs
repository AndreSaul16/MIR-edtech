// @vitest-environment node
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stageContent } from './stage-content.mjs';
import { imageUrl, isQuestion, loadContent, loadExtras } from '../src/content';
import { organoPorId } from '../src/features/atlas/organos';

// Exercise Workbox's actual file discovery with the app's configuration, without a build.
vi.mock('vite-plugin-pwa', () => ({ VitePWA: vi.fn(() => ({ name: 'test-pwa' })) }));
import { VitePWA } from 'vite-plugin-pwa';
import '../vite.config';
const workboxOptions = VitePWA.mock.calls[0][0].workbox;
const require = createRequire(import.meta.url);
const pwaRequire = createRequire(require.resolve('vite-plugin-pwa'));
const { getManifest } = pwaRequire('workbox-build');
const temporary = [];
const scratch = async () => {
  const directory = await mkdtemp(resolve(tmpdir(), 'mir-content-'));
  temporary.push(directory);
  return directory;
};
afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all(temporary.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe('published content staging and offline inventory', () => {
  it('copies the real years, taxonomy and every referenced image, and precaches every JSON/WebP', async () => {
    const destination = resolve(await scratch(), 'content');
    await stageContent(undefined, destination);
    const manifest = JSON.parse(await readFile(resolve(destination, 'manifest.json'), 'utf8'));
    expect(manifest.years).toEqual([2026, 2025, 2024, 2023, 2022].map((year) => ({ year, explanations: false })));
    expect(JSON.parse(await readFile(resolve(destination, 'taxonomia.json'), 'utf8'))).toHaveProperty('asignaturas');
    vi.stubGlobal('fetch', vi.fn(async (path) => new Response(await readFile(resolve(destination, path.replace(/^\/content\//, '')), 'utf8'))));
    let total = 0;
    for (const { year } of manifest.years) {
      const content = await loadContent(year, manifest);
      total += content.questions.length;
      expect(content.questions.every(isQuestion)).toBe(true);
      expect(content.explanations).toEqual({});
      for (const question of content.questions.filter((q) => q.imagen)) {
        const image = resolve(destination, imageUrl(question.imagen).replace(/^\/content\//, ''));
        expect((await readFile(image)).length).toBeGreaterThan(0);
      }
      if (year === 2025) expect(content.questions.filter((q) => q.imagen_pendiente)).toHaveLength(25);
    }
    expect(total).toBe(1050);
    const { globPatterns, globIgnores, maximumFileSizeToCacheInBytes } = workboxOptions;
    const result = await getManifest({ globDirectory: resolve(destination, '..'), globPatterns, globIgnores, maximumFileSizeToCacheInBytes });
    expect(result.warnings).toEqual([]);
    const expected = (await readdir(destination, { recursive: true })).filter((file) => /\.(json|webp)$/.test(file)).map((file) => `content/${file}`).sort();
    expect(result.manifestEntries.map((entry) => entry.url).sort()).toEqual(expected);
    expect(result.size).toBeGreaterThan(7_000_000);
    expect(result.manifestEntries.every((entry) => entry.revision)).toBe(true);
  });

  it('el material curado apunta a preguntas, estructuras y recortes que existen', async () => {
    const destination = resolve(await scratch(), 'content'); await stageContent(undefined, destination);
    const leer = async (f) => JSON.parse(await readFile(resolve(destination, f), 'utf8'));
    const manifest = await leer('manifest.json'); expect(manifest.extras).toEqual(['parejas', 'enlaces3d', 'recortes']);
    vi.stubGlobal('fetch', vi.fn(async (path) => new Response(await readFile(resolve(destination, path.replace(/^\/content\//, '')), 'utf8'))));
    const { parejas, enlaces3d, recortes } = await loadExtras(manifest);
    const preguntas = new Map((await Promise.all(manifest.years.map(({ year }) => leer(`preguntas-${year}.json`)))).flat().map((q) => [q.id, q]));
    expect(parejas).toHaveLength((await leer('parejas.json')).length); expect(Object.keys(enlaces3d)).toHaveLength(Object.keys(await leer('enlaces3d.json')).length);
    for (const { ids } of parejas) for (const id of ids) expect(preguntas.get(id)?.correcta, id).toBeGreaterThan(0);
    for (const [id, e] of Object.entries(enlaces3d)) {
      expect(preguntas.has(id), id).toBe(true); if (!e) continue;
      const organo = organoPorId(e.organo); expect(organo, `${id} ${e.organo}`).toBeDefined();
      if (e.estructura) expect(organo.estructuras.some((x) => x.id === e.estructura), `${id} ${e.estructura}`).toBe(true);
      if (e.localizar) expect(e.estructura, id).toBeTruthy();
    }
    expect(Object.keys(recortes).sort()).toEqual([...preguntas.values()].filter((q) => q.imagen).map((q) => q.id).sort());
    for (const fichero of Object.values(recortes).flat()) expect((await readFile(resolve(destination, fichero.replace(/^\/content\//, '')))).length).toBeGreaterThan(1000);
  });

  it('updates explanation availability and removes stale files; a missing source leaves no manifest', async () => {
    const directory = await scratch();
    const source = resolve(directory, 'source');
    const destination = resolve(directory, 'public/content');
    await mkdir(source);
    await writeFile(resolve(source, 'preguntas-2026.json'), '[]');
    await writeFile(resolve(source, 'explicaciones-2026.json'), '[]');
    await stageContent(source, destination);
    expect(JSON.parse(await readFile(resolve(destination, 'manifest.json'), 'utf8')).years).toEqual([{ year: 2026, explanations: true }]);
    await rm(resolve(source, 'explicaciones-2026.json'));
    await stageContent(source, destination);
    expect(JSON.parse(await readFile(resolve(destination, 'manifest.json'), 'utf8')).years).toEqual([{ year: 2026, explanations: false }]);
    await expect(readFile(resolve(destination, 'explicaciones-2026.json'))).rejects.toHaveProperty('code', 'ENOENT');
    await rm(source, { recursive: true });
    await stageContent(source, destination);
    await expect(readFile(resolve(destination, 'manifest.json'))).rejects.toHaveProperty('code', 'ENOENT');
  });
});
