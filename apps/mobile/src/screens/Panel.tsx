import { useLiveQuery } from 'dexie-react-hooks';
import { useAttempts, useContent } from '../app/ContentProvider';
import { db } from '../db';
import { Progreso } from '../features/progreso/Progreso';
import { accuracyRows, subjectPriorities } from '../lib/statistics';

export function Panel() {
  const { questions, source } = useContent();
  const attempts = useAttempts();
  const atlas = useLiveQuery(() => db.atlas.toArray(), [], []);
  const rows = accuracyRows(attempts, questions);
  const subjects = subjectPriorities(attempts, questions);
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
      <section className="section"><h2>Dónde concentrar tu esfuerzo</h2><p className="muted">Prioridad = peso de la asignatura × tasa de fallos, contando blancos. El peso se estima con las preguntas ordinarias válidas {source === 'demo' ? 'de esta demo' : 'del año cargado'}.</p>
        <div className="stack">{subjects.map((s) => <div className="card" key={s.subject}><div className="section-heading"><strong>{s.subject}</strong><span>{s.count ? `${(s.priority * 100).toFixed(1)} %` : 'Sin datos'}</span></div><p className="small muted">Peso {(s.weight * 100).toFixed(1)} % · Fallos {(s.failureRate * 100).toFixed(0)} % · {s.count} intentos</p></div>)}</div>
      </section>
    </>
  );
}
