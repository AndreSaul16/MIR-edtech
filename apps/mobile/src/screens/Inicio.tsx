import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAttempts, useContent } from '../app/ContentProvider';
import { db, getState } from '../db';
import { ORGANOS } from '../features/atlas/organos';
import { resumen } from '../features/progreso/logros';
import { practiceQuestions, replayReview, resumeQuestion, todayQueue, type ResumePoint } from '../lib/review';
import { deriveExam } from '../lib/simulacro';

export function Inicio() {
  const { questions: allQuestions, source } = useContent();
  const questions = practiceQuestions(allQuestions);
  const attempts = useAttempts();
  const localResume = useLiveQuery(async () => (await getState<ResumePoint>(`resume:${source}`)) ?? (await getState<string>(`lastQuestion:${source}`)), [source]);
  const resume = questions.find((q) => q.id === resumeQuestion(questions, attempts, localResume)) ?? questions[0];
  const activeExam = [...new Set(attempts.map((a) => a.simulacroId).filter((id): id is string => !!id))]
    .map((id) => deriveExam(attempts, id, Date.now())).find((exam) => exam && !exam.finished);
  const review = todayQueue(replayReview(questions, attempts));
  const [subject, setSubject] = useState(questions[0]?.asignatura ?? '');
  const subjects = [...new Set(questions.map((q) => q.asignatura))].sort();
  const todayCount = attempts.filter((a) => questions.some((q) => q.id === a.preguntaId) && new Date(a.fecha).toDateString() === new Date().toDateString()).length;
  const atlas = useLiveQuery(() => db.atlas.toArray(), [], []);
  const { racha } = resumen(attempts, atlas, allQuestions, ORGANOS.length);
  const hoy = ORGANOS[Math.floor(Date.now() / 86_400_000) % ORGANOS.length];
  const days = Math.max(0, Math.ceil((new Date('2027-01-23T00:00:00+01:00').getTime() - Date.now()) / 86_400_000));
  return (
    <>
      <div className="eyebrow">Tu camino al MIR · 23 enero 2027</div>
      <h1>Un poco cada día.<br /><span className="accent">Mucho más cerca.</span></h1>
      <p className="lead">Practica con calma. Entiende tus fallos. Vuelve a lo que importa.</p>
      <div className="stats-strip"><div><strong>{todayCount}</strong><span>respuestas hoy</span></div><div><strong>{racha.actual}</strong><span>{racha.actual === 1 ? 'día seguido' : 'días seguidos'}</span></div><div><strong>{days}</strong><span>días hasta el MIR</span></div></div>
      {!resume ? <p role="status">No hay preguntas disponibles para practicar.</p> : <>
      <section className="card continue-card">
        <div className="eyebrow">Retoma tu práctica</div>
        <h2>{resume.asignatura}</h2>
        <p>{resume.id} · {resume.tema}</p>
        <Link className="button primary full-width" to={activeExam ? '/simulacro' : `/pregunta/${resume.id}`}>Seguir →</Link>
        <p className="small muted">La última respuesta se recupera también al sincronizar tus teléfonos. Los borradores se guardan en este dispositivo.</p>
      </section>
      <section className="section">
        <div className="section-heading"><h2>Tu repaso de hoy</h2><span className="tag neutral">{review.length} pendientes</span></div>
        <p className="muted">Fallos, blancos y dudas programados con repetición espaciada. Incluye lo que vence hoy.</p>
        {review.length ? <div className="stack">{review.map(({ question: q }) => <Link className="card review-link" key={q.id} to={`/pregunta/${q.id}?modo=repaso`}><span><strong>{q.asignatura}</strong><small>{q.id} · {q.tema}</small></span><span aria-hidden="true">→</span></Link>)}</div>
          : <div className="empty-state"><strong>Empieza con una pregunta</strong><p>Tus fallos aparecerán aquí para que puedas repasarlos.</p></div>}
      </section>
      <Link className="atlas-card" to={`/atlas/${hoy.id}`} style={{ backgroundImage: `url(/organos/${hoy.id}.webp)` }}>
        <span className="eyebrow">Atlas 3D · órgano de hoy</span><strong>{hoy.nombre}</strong><span>{hoy.gancho}</span>
      </Link>
      <Link className="button secondary full-width" to="/escucha">Modo escucha</Link>
      <section className="card section stack"><h2>Practicar por asignatura</h2><label htmlFor="practice-subject">Asignatura</label>
        <select id="practice-subject" value={subjects.includes(subject) ? subject : subjects[0]} onChange={(e) => setSubject(e.target.value)}>{subjects.map((s) => <option key={s}>{s}</option>)}</select>
        <Link className="button primary" to={`/pregunta/${questions.find((q) => q.asignatura === (subjects.includes(subject) ? subject : subjects[0]))!.id}?asignatura=${encodeURIComponent(subjects.includes(subject) ? subject : subjects[0])}`}>Empezar práctica</Link>
      </section>
      <Link className="button secondary full-width" to="/buscar">Buscar entre {questions.length} preguntas</Link>
      </>}
    </>
  );
}
