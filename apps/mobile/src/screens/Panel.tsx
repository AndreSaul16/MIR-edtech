import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useAttempts, useContent } from '../app/ContentProvider';
import { db } from '../db';
import { Progreso } from '../features/progreso/Progreso';
import { accuracyRows, subjectPriorities } from '../lib/statistics';

export function Panel() {
  const { questions, source } = useContent();
  const attempts = useAttempts();
  const atlas = useLiveQuery(() => db.atlas.toArray(), [], []);
  const rows = accuracyRows(attempts, questions);
  const subjects = subjectPriorities(attempts, questions).filter((s) => s.count > 0 && s.priority > 0);
  const [todas, setTodas] = useState(false);
  return (
    <>
      <div className="eyebrow">Conócete al responder</div><h1>Tu panel</h1><p className="lead">No solo importa acertar. También saber cuándo confiar en tu respuesta.</p>
      <Progreso intentos={attempts} atlas={atlas} questions={questions} />
      <section className="section"><h2>Acierto por seguridad</h2><p className="muted">Solo respuestas contestadas y válidas; se excluyen blancos y anuladas.</p>
        <div className="stack">{rows.map((row) => <div className="card" key={row.confidence}><div className="section-heading"><h3 className="capitalize">{row.confidence}</h3><strong>{row.total ? `${Math.round(row.accuracy * 100)} %` : 'Sin datos'}</strong></div>
          <progress max={1} value={row.accuracy} aria-label={`Acierto con seguridad ${row.confidence}`} />
          <p className="small muted">{row.correct} aciertos / {row.total} respuestas</p>
          <p>{row.verdict ?? `Faltan ${30 - row.total} respuestas para valorar si contestar compensa.`}</p>
        </div>)}</div>
      </section>
      <section className="section"><h2>Dónde concentrar tu esfuerzo</h2><p className="muted">Prioridad = peso de la asignatura × tasa de fallos, contando blancos. El peso es lo que ha caído de cada una {source === 'demo' ? 'en esta demo' : `en los ${new Set(questions.map((q) => q.anio)).size} exámenes de la app`}.</p>
        {subjects.length === 0 && <div className="empty-state"><strong>Aún no hay fallos que ordenar</strong><p>Responde preguntas y aquí verás qué asignatura te da más puntos por hora.</p></div>}
        <div className="stack">{(todas ? subjects : subjects.slice(0, 5)).map((s) => <div className="card" key={s.subject}><div className="section-heading"><strong>{s.subject}</strong><span>{(s.priority * 100).toFixed(1)} %</span></div><p className="small muted">Peso {(s.weight * 100).toFixed(1)} % · Fallos {(s.failureRate * 100).toFixed(0)} % · {s.count} intentos</p></div>)}</div>
        {subjects.length > 5 && <button className="secondary full-width" onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : `Ver las ${subjects.length}`}</button>}
      </section>
    </>
  );
}
