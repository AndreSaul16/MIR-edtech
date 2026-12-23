import { afterEach, describe, expect, it, vi } from 'vitest';
import { imageUrl, isExplanation, isQuestion, loadContent, loadManifest, sampleContent } from './content';

afterEach(() => vi.unstubAllGlobals());
const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200 });
const manifest = { years: [{ year: 2026, explanations: true }] };
const withManifest = (fetchContent: (path: string) => Promise<Response>) => {
  const fetchMock = vi.fn(async (path: string) => path.endsWith('manifest.json') ? json(manifest) : fetchContent(path));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('content loader', () => {
  it('ships twelve matching, valid fictional fixtures with images, reserves, annulment and visuals', () => {
    expect(sampleContent.questions).toHaveLength(12);
    expect(sampleContent.questions.every(isQuestion)).toBe(true);
    expect(Object.values(sampleContent.explanations).every(isExplanation)).toBe(true);
    expect(sampleContent.questions.filter((q) => q.correcta === null)).toHaveLength(1);
    expect(sampleContent.questions.filter((q) => q.reserva)).toHaveLength(2);
    expect(sampleContent.questions.some((q) => q.imagen)).toBe(true);
    for (const q of sampleContent.questions) expect(sampleContent.explanations[q.id].id).toBe(q.id);
  });

  it('uses demo data only when the manifest is missing', async () => {
    const fetchMock = vi.fn(async () => new Response('', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await loadContent()).toBe(sampleContent);
    expect(fetchMock.mock.calls).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledWith('/content/manifest.json', expect.objectContaining({ headers: { Accept: 'application/json' } }));
  });

  it.each(['offline', '500', 'html', 'invalid'])('rejects a %s manifest without enabling demo data', async (failure) => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      if (failure === 'offline') throw new TypeError('offline');
      if (failure === '500') return new Response('', { status: 500 });
      if (failure === 'html') return new Response('<html>SPA fallback</html>');
      return json({ years: [2026] });
    }));
    await expect(loadContent()).rejects.toThrow();
  });

  it.each(['offline', '404', 'html', 'invalid', 'empty', 'duplicate', 'wrong-year'])('rejects %s published questions without substituting demo data', async (failure) => {
    withManifest(async () => {
      if (failure === 'offline') throw new TypeError('offline');
      if (failure === '404') return new Response('', { status: 404 });
      if (failure === 'html') return new Response('<html>SPA fallback</html>');
      if (failure === 'empty') return json([]);
      if (failure === 'duplicate') return json([sampleContent.questions[0], sampleContent.questions[0]]);
      if (failure === 'wrong-year') return json([{ ...sampleContent.questions[0], anio: 2025 }]);
      return json([{ ...sampleContent.questions[0], correcta: 5 }]);
    });
    await expect(loadContent()).rejects.toThrow();
  });

  it('loads years from the index and question/explanation arrays from the requested year paths', async () => {
    const fetchMock = withManifest(async (path) => json(path.includes('preguntas') ? sampleContent.questions : Object.values(sampleContent.explanations)));
    expect(await loadManifest()).toEqual(manifest);
    fetchMock.mockClear();
    const result = await loadContent();
    expect(result).toMatchObject({ source: 'oficial', questions: sampleContent.questions, explanations: sampleContent.explanations, years: manifest.years });
    expect(fetchMock.mock.calls.map(([path]) => path)).toEqual(['/content/manifest.json', '/content/preguntas-2026.json', '/content/explicaciones-2026.json']);
    await expect(loadContent(2021)).rejects.toThrow('no está publicado');
  });

  it('does not request explanations declared absent in the manifest', async () => {
    const fetchMock = vi.fn(async () => json([sampleContent.questions[0]]));
    vi.stubGlobal('fetch', fetchMock);
    expect(await loadContent(2026, { years: [{ year: 2026, explanations: false }] })).toMatchObject({ source: 'oficial', explanations: {} });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/content/preguntas-2026.json', expect.anything());
  });

  it('never substitutes demo explanations if published explanations fail', async () => {
    withManifest(async (path) => path.includes('preguntas') ? json([sampleContent.questions[0]]) : new Response('', { status: 404 }));
    expect(await loadContent()).toMatchObject({ source: 'oficial', explanations: {} });
  });

  it('drops malformed and unrelated explanations without dropping valid question keys', async () => {
    withManifest(async (path) => json(path.includes('preguntas') ? [sampleContent.questions[0]] : [{ ...sampleContent.explanations['2026-001'], visual: null }, sampleContent.explanations['2026-002']]));
    const result = await loadContent();
    expect(result.source).toBe('oficial');
    expect(result.explanations).toEqual({});
    expect(result.questions[0].correcta).toBe(1);
  });

  it('resolves the actual published image path format and app-owned sample images', () => {
    expect(imageUrl('img/2026-img1.webp')).toBe('/content/img/2026-img1.webp');
    expect(imageUrl('/img/placeholder.svg')).toBe('/img/placeholder.svg');
    expect(isQuestion({ ...sampleContent.questions[0], imagen_pendiente: 'true' })).toBe(false);
  });
});
