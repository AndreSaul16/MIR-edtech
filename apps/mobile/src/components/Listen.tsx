import { useEffect, useRef, useState } from 'react';
import type { Explicacion } from '../types';
import type { ReviewEntry } from '../lib/review';

export function Listen({ queue, explanations }: { queue: ReviewEntry[]; explanations: Record<string, Explicacion> }) {
  // Freeze the session: background sync must not move the perla currently playing.
  const [items] = useState(() => queue.filter((entry) => entry.lastAttempt.elegida !== entry.question.correcta && explanations[entry.question.id]?.perla));
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const pausedRef = useRef(false);
  const synth = 'speechSynthesis' in window ? window.speechSynthesis : undefined;
  const current = items[index];
  const text = current ? explanations[current.question.id].perla : '';
  const pause = () => { synth?.pause(); pausedRef.current = true; setPaused(true); };
  const play = () => {
    setError('');
    if (pausedRef.current && synth?.speaking) synth.resume();
    pausedRef.current = false; setPaused(false); setPlaying(true);
  };
  const next = () => { setIndex((i) => Math.min(items.length - 1, i + 1)); };

  useEffect(() => {
    if (!synth || !playing || !current) return;
    const token = ++generation.current;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'es-ES';
    const voices = synth.getVoices();
    utterance.voice = voices.find((v) => v.lang === 'es-ES' && v.localService)
      ?? voices.find((v) => v.lang === 'es-ES') ?? voices.find((v) => v.lang.startsWith('es')) ?? null;
    utterance.onend = () => {
      if (generation.current !== token) return;
      if (index + 1 < items.length) setIndex(index + 1); else { setPlaying(false); setPaused(false); pausedRef.current = false; }
    };
    utterance.onerror = (event) => {
      if (generation.current !== token || event.error === 'interrupted' || event.error === 'canceled') return;
      setError('No se pudo reproducir. Comprueba que tienes una voz española instalada.'); setPlaying(false);
    };
    synth.speak(utterance);
    if (pausedRef.current) synth.pause();
    return () => { generation.current++; synth.cancel(); };
  }, [current, index, items.length, playing, synth, text]);

  // Optional lock-screen controls. Speech itself remains under browser control.
  useEffect(() => {
    if (!('mediaSession' in navigator) || !synth || !current) return;
    const actions: [MediaSessionAction, () => void][] = [['play', play], ['pause', pause], ['nexttrack', next]];
    for (const [action, handler] of actions) { try { navigator.mediaSession.setActionHandler(action, handler); } catch { /* Optional browser support. */ } }
    if ('MediaMetadata' in window) navigator.mediaSession.metadata = new MediaMetadata({ title: `Perla · ${current.question.asignatura}`, artist: 'MIR visual' });
    navigator.mediaSession.playbackState = playing && !paused ? 'playing' : 'paused';
    return () => { for (const [action] of actions) { try { navigator.mediaSession.setActionHandler(action, null); } catch { /* Optional. */ } } };
  }, [current, items.length, paused, playing, synth]);
  return <><div className="eyebrow">Repasa sin mirar</div><h1>Modo escucha</h1>
    <p>Perlas de tus fallos en el orden de la cola de repaso.</p>
    <p className="small muted">La voz depende del navegador y de las voces instaladas. La reproducción con la pantalla bloqueada puede detenerse; vuelve aquí para continuar.</p>
    {!synth ? <p role="status">Este navegador no admite lectura en voz alta.</p> : !current ? <p role="status">No hay perlas de fallos pendientes para escuchar.</p> : <section className="card stack">
      <p>{index + 1} / {items.length} · {current.question.asignatura} · {current.question.id}</p><p>{text}</p>
      <button className="primary" onClick={playing && !paused ? pause : play}>{playing && !paused ? 'Pausar' : paused ? 'Continuar lectura' : 'Reproducir'}</button>
      {paused && <p>En pausa.</p>}
      <button disabled={index + 1 >= items.length} onClick={next}>Siguiente perla →</button>
      {error && <p role="alert">{error}</p>}
    </section>}
  </>;
}
