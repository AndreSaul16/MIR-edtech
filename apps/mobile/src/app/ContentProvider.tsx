import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { loadContent, loadExtras, loadManifest, sampleContent, SIN_EXTRAS, type Content } from '../content';
import { cacheContent, mergeContent, readCachedContent } from '../contentCache';
import { db } from '../db';
import { sinSimulacroAbierto } from '../lib/simulacro';

export const emptyContent: Content = { questions: [], explanations: {}, source: 'oficial' };
export const ContentContext = createContext<Content>(emptyContent);

function cachedContent(): Content {
  let cached = readCachedContent('mir:content:2026') ?? emptyContent;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('mir:exam:') || key?.startsWith('mir:content:')) {
        const content = readCachedContent(key);
        if (content) cached = mergeContent(cached, content);
      }
    }
  } catch { /* Fetch the published content if local storage is unavailable. */ }
  return cached;
}

export function ContentProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState(cachedContent);
  const [available, setAvailable] = useState<Content>();
  const [error, setError] = useState('');
  const { pathname } = useLocation();
  useEffect(() => {
    let active = true;
    void (async () => {
      const manifest = await loadManifest();
      if (!manifest) {
        if (active) setAvailable(sampleContent);
        return;
      }
      if (!manifest.years.length) throw new Error('No hay años publicados.');
      const [extras, ...loaded] = await Promise.all([loadExtras(manifest), ...manifest.years.map(async ({ year }) => {
        try {
          const result = await loadContent(year, manifest);
          cacheContent(`mir:content:${year}`, result);
          return result;
        } catch (error) {
          const cached = readCachedContent(`mir:content:${year}`) ?? readCachedContent(`mir:exam:${year}`);
          if (cached) return { ...cached, years: manifest.years };
          throw error;
        }
      })]);
      if (active) setAvailable({ ...loaded.reduce(mergeContent, emptyContent), extras });
    })().catch(() => { if (active) setError('No se pudo cargar el contenido oficial. Comprueba la conexión y vuelve a cargar.'); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    // Freeze the question/key during an answer or solution.
    if (available && (!content.questions.length || !/^\/(pregunta|solucion)\//.test(pathname))) setContent(available);
  }, [available, pathname, content.questions.length]);
  if (!content.questions.length) return <main>{error ? <><p role="alert">{error}</p><button onClick={() => window.location.reload()}>Volver a cargar</button></> : <p role="status">Cargando cuadernos oficiales…</p>}</main>;
  return <ContentContext.Provider value={content}>{children}</ContentContext.Provider>;
}

export const useContent = () => useContext(ContentContext);
export const useExtras = () => useContext(ContentContext).extras ?? SIN_EXTRAS;

/** Todo lo guardado, también lo de un simulacro sin terminar. */
export function useAllAttempts() {
  const { source } = useContext(ContentContext);
  return useLiveQuery(() => db.intentos.where('origen').equals(source).sortBy('fecha'), [source], []);
}

export function useAttempts() {
  const todos = useAllAttempts();
  return useMemo(() => sinSimulacroAbierto(todos), [todos]);
}
