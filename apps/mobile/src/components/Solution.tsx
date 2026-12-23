import { Link } from 'react-router-dom';
import type { StoredAttempt } from '../db';
import type { Explicacion, Pregunta } from '../types';
import { ExplanationVisual } from './ExplanationVisual';
import { QuestionImage } from './QuestionImage';
import { SolutionActions } from './SolutionActions';
import { enlace3D } from '../features/atlas/preguntas';

export function Solution({ question, explanation, attempt, nextId, demo, nextTarget }: {
  question: Pregunta;
  explanation?: Explicacion;
  attempt: StoredAttempt;
  nextId: string;
  demo: boolean;
  nextTarget?: string;
}) {
  const annulled = question.correcta === null;
  const en3d = annulled ? undefined : enlace3D(question);
  const correct = !annulled && attempt.elegida === question.correcta;
  return (
    <article>
      <div className="eyebrow">Solución · {question.id}</div>
      <h1>{annulled ? 'Pregunta anulada' : correct ? 'Bien razonado' : attempt.elegida === null ? 'La dejaste en blanco' : 'Una oportunidad para aprender'}</h1>
      <p className="muted">{question.asignatura} · {question.tema}</p>
      <section className="card answer-summary" aria-label="Resultado">
        <strong>{demo ? 'Plantilla de demostración' : 'Plantilla oficial'}: {annulled ? 'anulada' : `opción ${question.correcta}`}</strong>
        <p>Tu respuesta: {attempt.elegida === null ? 'en blanco' : `opción ${attempt.elegida}`} · {attempt.seguridad}</p>
        <p className="small muted">Tiempo: {(attempt.ms / 1000).toFixed(1)} s · {annulled ? 'No puntúa' : attempt.elegida === null ? '0 puntos' : correct ? '+3 puntos' : '−1 punto'}</p>
      </section>
      <p className="stem">{question.enunciado}</p>
      {question.imagen_pendiente ? <p className="warning" role="status">Imagen no disponible</p> : question.imagen && <QuestionImage src={question.imagen} questionId={question.id} />}
      <ol className="solution-options">
        {question.opciones.map((option, index) => {
          const number = index + 1;
          const isKey = number === question.correcta;
          const isChosen = number === attempt.elegida;
          return (
            <li key={index} className={`card ${isKey ? 'key-option' : ''} ${isChosen && !isKey && !annulled ? 'wrong-option' : ''}`}>
              <strong>{number}. {option}</strong>
              <div className="option-tags">{isKey && <span className="tag">✓ Respuesta de la plantilla</span>}{isChosen && <span className="tag neutral">Tu respuesta</span>}</div>
              {explanation?.por_que_no[String(number)] && <p>{explanation.por_que_no[String(number)]}</p>}
            </li>
          );
        })}
      </ol>
      {explanation ? (
        <>
          {(explanation.confianza === 'baja' || explanation.posible_desactualizada.marca) && (
            <aside className="warning" role="note">
              <strong>Revisa esta explicación</strong>
              {explanation.confianza === 'baja' && <p>Confianza baja: contrasta el razonamiento con la bibliografía.</p>}
              {explanation.posible_desactualizada.marca && <p>Posible desactualización: {explanation.posible_desactualizada.motivo}</p>}
              <p>La respuesta válida siempre la determina la plantilla.</p>
            </aside>
          )}
          <section className="section"><h2>{annulled ? 'Sobre la anulación' : 'Por qué es correcta'}</h2><p>{explanation.por_que_correcta}</p></section>
          <ExplanationVisual visual={explanation.visual} />
          <aside className="pearl"><span className="eyebrow">Para llevarte</span><h2>La perla</h2><p>{explanation.perla}</p></aside>
          {explanation.que_mirar.length > 0 && <section className="section"><h2>Qué mirar</h2><ul>{explanation.que_mirar.map((item, i) => <li key={i}>{item}</li>)}</ul></section>}
        </>
      ) : <p className="muted">Explicación pendiente</p>}
      {question.bibliografia && <section className="section"><h2>{demo ? 'Referencia de la demo' : 'Bibliografía oficial'}</h2><p>{question.bibliografia}</p></section>}
      {en3d && <Link className="atlas-card" to={`/atlas/${en3d.organo.id}${en3d.estructura ? `?ver=${en3d.estructura.id}` : ''}`} style={{ backgroundImage: `url(/organos/${en3d.organo.id}.webp)` }}>
        <span className="eyebrow">{en3d.estructura ? 'Míralo en 3D' : 'Repásalo en 3D'}</span><strong>{(en3d.estructura ?? en3d.organo).nombre}</strong><span>{en3d.estructura ? en3d.organo.nombre : en3d.organo.gancho}</span>
      </Link>}
      <div className="stack">
        <SolutionActions questionId={question.id} source={demo ? 'demo' : 'oficial'} />
        <Link className="button primary" to={nextTarget ?? `/pregunta/${nextId}${attempt.modo === 'repaso' ? '?modo=repaso' : ''}`}>{attempt.simulacroId ? 'Volver al simulacro' : attempt.modo === 'repaso' ? nextTarget === '/' ? 'Volver al repaso' : 'Siguiente repaso →' : 'Siguiente pregunta →'}</Link>
        <Link className="button text-button" to="/">Volver al inicio</Link>
      </div>
    </article>
  );
}
