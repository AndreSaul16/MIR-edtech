import { isExplanation, isQuestion, type Content } from './content';

export function readCachedContent(key: string): Content | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (value?.source === 'oficial' && Array.isArray(value.questions) && value.questions.length
      && value.questions.every(isQuestion) && new Set(value.questions.map((q: { id: string }) => q.id)).size === value.questions.length
      && value.explanations && typeof value.explanations === 'object' && Object.values(value.explanations).every(isExplanation)) return value;
  } catch { /* Local storage can be unavailable. */ }
}
export function cacheContent(key: string, content: Content) {
  if (content.source !== 'oficial') return;
  try { localStorage.setItem(key, JSON.stringify(content)); } catch { /* Published JSON can still be served by the SW. */ }
}
export function mergeContent(previous: Content, incoming: Content): Content {
  if (incoming.source !== 'oficial') return previous;
  if (previous.source !== 'oficial') return incoming;
  return {
    source: 'oficial',
    extras: incoming.extras ?? previous.extras,
    years: incoming.years ?? previous.years,
    questions: [...new Map([...previous.questions, ...incoming.questions].map((q) => [q.id, q])).values()].sort((a, b) => b.anio - a.anio || a.num - b.num),
    explanations: { ...previous.explanations, ...incoming.explanations },
  };
}
