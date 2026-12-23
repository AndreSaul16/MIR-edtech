import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { loadContent, type Content } from '../content';
import { db, saveAttempt } from '../db';
import { cacheContent, readCachedContent } from '../contentCache';
import { deriveExam, encodeExamAction, isCompleteExam, isExamMarker, type ExamAction } from '../lib/simulacro';
import { orderedAttempts } from '../lib/review';
import { scoreSimulacro } from '../lib/scoring';
import { useSync } from '../sync/SyncProvider';
import { Question } from './Question';

const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
export function Simulacro({ content }: { content: Content }) {
  const years = content.years?.map((entry) => entry.year) ?? [...new Set(content.questions.map((q) => q.anio))].sort((a, b) => b - a);
  const attempts = useLiveQuery(() => db.intentos.where('origen').equals('oficial').toArray(), [], []);
  const [year, setYear] = useState(years[0] ?? 2026);
  const [examContent, setExamContent] = useState<Content>({ ...content, questions: content.questions.filter((q) => q.anio === year) });
  const [selectedId, setSelectedId] = useState<string>();
  const [now, setNow] = useState(Date.now());
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const loadingYear = useRef<number | undefined>(undefined);
  const { sync, configured } = useSync();
  const sinImagen = content.questions.filter((q) => q.anio === year && q.imagen_pendiente).length;
  const ids = [...new Set(orderedAttempts(attempts).filter((a) => isExamMarker(a)).map((a) => a.simulacroId).filter((id): id is string => !!id))];
  const sessions = ids.map((id) => deriveExam(attempts, id, now)).filter((s) => s !== undefined).reverse();
  const session = selectedId ? sessions.find((s) => s.id === selectedId) : sessions.find((s) => !s.finished) ?? sessions[0];
  const questions = [...examContent.questions].sort((a, b) => a.num - b.num);
  const complete = examContent.source === 'oficial' && isCompleteExam(questions, session?.year ?? year);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const refresh = () => setNow(Date.now());
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  useEffect(() => {
    if (!session || loadingYear.current === session.year) return;
    loadingYear.current = session.year;
    let active = true;
    const cached = readCachedContent(`mir:exam:${session.year}`) ?? readCachedContent(`mir:content:${session.year}`);
    if (cached && isCompleteExam(cached.questions, session.year)) setExamContent(cached);
    void loadContent(session.year).then((loaded) => {
      if (active && loaded.source === 'oficial') setExamContent(loaded);
    }).catch(() => {});
    return () => { active = false; loadingYear.current = undefined; };
  }, [session?.year]);

  async function record(action: ExamAction, id = session?.id) {
    if (!id) return;
    await saveAttempt({ preguntaId: encodeExamAction(action), elegida: null, seguridad: 'segura', ms: 0, modo: 'simulacro', simulacroId: id }, 'oficial');
    setNow(Date.now());
    void sync();
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setNotice('');
    try { await action(); } catch { setNotice('No se ha podido guardar. Tus respuestas anteriores siguen guardadas; vuelve a intentarlo.'); }
    finally { setBusy(false); }
  }
  async function start() {
    let loaded: Content;
    try { loaded = await loadContent(year); }
    catch { loaded = readCachedContent(`mir:exam:${year}`) ?? readCachedContent(`mir:content:${year}`) ?? { ...content, questions: [] }; }
    if (loaded.source !== 'oficial') loaded = readCachedContent(`mir:exam:${year}`) ?? readCachedContent(`mir:content:${year}`) ?? loaded;
    if (loaded.source !== 'oficial' || !isCompleteExam(loaded.questions, year)) {
      setNotice(`No hay un examen oficial completo de 210 preguntas para ${year} disponible. Publica su contenido o elige otro año.`); return;
    }
    setExamContent(loaded);
    cacheContent(`mir:exam:${year}`, loaded);
    const id = crypto.randomUUID();
    await record({ type: 'simulacro_iniciado', year }, id);
    setSelectedId(id); setConfirmFinish(false);
  }

  const score = session && complete ? scoreSimulacro(questions, Object.fromEntries(Object.entries(session.answers).map(([id, a]) => [id, a.elegida]))) : undefined;
  const current = questions[session?.index ?? 0];
  return <>
    <div className="eyebrow">Entrena el día del examen</div><h1>Simulacro</h1>
    <p className="lead">210 preguntas · 4 horas y 30 minutos · +3 / −1 / 0.</p>
    {notice && <p role="alert" className="warning">{notice}</p>}
    {(!session || session.finished) && <section className="card stack"><h2>Elige un año oficial</h2>
      <label htmlFor="exam-year">Año del examen</label><select id="exam-year" required value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select>
      {sinImagen > 0 && <p className="warning" role="note">A este cuaderno le faltan {sinImagen} imágenes. Esas preguntas salen sin ella y puntúan igual, así que tu nota saldrá más baja de lo real. Para medirte, elige otro año.</p>}
      <button className="primary" disabled={busy || !years.includes(year)} onClick={() => void run(start)}>Iniciar simulacro</button>
      <p className="small muted">Requiere el cuaderno oficial completo del año elegido. El tiempo sigue al cerrar la app; pulsa Pausar para detenerlo.</p>
    </section>}
    {sessions.length > 0 && <label className="stack section">Sesiones guardadas<select aria-label="Sesiones guardadas" value={session?.id ?? ''} onChange={(e) => { setSelectedId(e.target.value); setConfirmFinish(false); }}>
      {sessions.map((s) => <option key={s.id} value={s.id}>{s.year} · {new Date(s.startedAt).toLocaleString('es-ES')} · {s.finished ? 'Terminado' : s.paused ? 'En pausa' : 'En curso'}</option>)}
    </select></label>}
    {session && <section className="card section"><h2>{session.year} · {session.finished ? 'Resultado' : session.paused ? 'En pausa' : 'En curso'}</h2>
      <p className="exam-clock" role="timer" aria-label="Tiempo restante">{clock(session.remaining)}</p><p>{Object.keys(session.answers).length} / 210 respuestas guardadas · {session.marked.size} marcadas</p>
      {!session.finished && <div className="stack"><button disabled={busy} onClick={() => void run(() => record({ type: session.paused ? 'resume' : 'pause' }))}>{session.paused ? 'Reanudar' : configured ? 'Pausar y sincronizar' : 'Pausar'}</button>
        <button disabled={busy} onClick={() => setConfirmFinish(true)}>Terminar simulacro</button>
        {confirmFinish && <div className="warning"><p>Las preguntas sin respuesta contarán como blancos. ¿Terminar ahora?</p><button disabled={busy} onClick={() => void run(async () => { await record({ type: 'finish' }); setConfirmFinish(false); })}>Sí, terminar</button><button onClick={() => setConfirmFinish(false)}>Continuar simulacro</button></div>}
      </div>}
      {!complete && <p role="status">Necesitas el contenido oficial de {session.year} en este teléfono para continuar. <button onClick={() => void run(async () => { setExamContent(await loadContent(session.year)); })}>Reintentar carga</button></p>}
    </section>}
    {session && complete && !session.finished && !session.paused && current && <>
      <div className="section-heading"><h2>Pregunta {current.num} / 210</h2><button disabled={busy} aria-pressed={session.marked.has(current.id)} onClick={() => void run(() => record({ type: 'mark', questionId: current.id, marked: !session.marked.has(current.id) }))}>{session.marked.has(current.id) ? 'Quitar marca' : 'Marcar para revisar'}</button></div>
      <Question key={`${session.id}:${current.id}:${session.answers[current.id]?.id ?? 'new'}`} question={current} source="oficial" mode="simulacro" simulacroId={session.id}
        initialAttempt={attempts.find((a) => a.id === session.answers[current.id]?.id)}
        onSaved={async () => { await record({ type: 'position', index: Math.min(209, session.index + 1) }); }} />
      <div className="section-heading"><button disabled={busy || session.index === 0} onClick={() => void run(() => record({ type: 'position', index: session.index - 1 }))}>← Anterior</button>
        <button disabled={busy || session.index === 209} onClick={() => void run(() => record({ type: 'position', index: session.index + 1 }))}>Siguiente →</button></div>
      <nav className="question-list section" aria-label="Preguntas del simulacro">{questions.map((q, i) => <button key={q.id} disabled={busy} aria-current={i === session.index ? 'step' : undefined}
        aria-label={`Pregunta ${q.num}${session.answers[q.id] ? ', contestada' : ''}${session.marked.has(q.id) ? ', marcada' : ''}`}
        className={session.answers[q.id] ? 'selected' : ''} onClick={() => void run(() => record({ type: 'position', index: i }))}>{q.num}{session.marked.has(q.id) ? ' ★' : ''}</button>)}</nav>
    </>}
    {session?.finished && score && <section className="section"><h2>Tu puntuación</h2><div className="stats-strip"><div><strong>{score.points}</strong><span>puntos</span></div><div><strong>{score.correct}/{score.scored}</strong><span>aciertos</span></div><div><strong>{score.net.toFixed(2)}</strong><span>netas</span></div></div>
      <p>{score.wrong} fallos · {score.blank} blancos · {score.annulled} anuladas · {score.replacements.length} reservas aplicadas.</p>
      <h2>Tiempo de respuesta por bloque</h2><p className="small muted">Suma del tiempo de las respuestas guardadas, incluidas revisiones. No incluye pausas ni navegación sin guardar.</p><ul>{session.blocks.map((ms, i) => <li key={i}>{i * 50 + 1}–{Math.min(210, (i + 1) * 50)}: {(ms / 60_000).toFixed(1)} min</li>)}</ul>
      <h2>Revisar soluciones</h2><div className="question-list">{questions.filter((q) => session.answers[q.id]).map((q) => <Link className="button secondary" key={q.id} to={`/solucion/${q.id}/${session.answers[q.id].id}`}>{q.num}</Link>)}</div>
      <p>Los fallos, blancos y dudas guardados ya forman parte de tu repaso.</p>
    </section>}
  </>;
}
