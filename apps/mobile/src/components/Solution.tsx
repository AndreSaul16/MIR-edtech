import { Link } from 'react-router-dom';
import { useExtras } from '../app/ContentProvider';
import type { StoredAttempt } from '../db';
import { enlace3D } from '../features/atlas/preguntas';
import type { Explicacion, Pregunta } from '../types';
import { ExplanationVisual } from './ExplanationVisual';
import { Gemela } from './Gemela';
import { QuestionImage } from './QuestionImage';
import { SolutionActions } from './SolutionActions';

function Opcion({ numero, texto, estado, motivo }: { numero: number; texto: string; estado?: 'bien' | 'mal' | 'tuya'; motivo?: string }) {
  return (
    <li className={estado}>
      <span className="n" aria-hidden="true">{estado === 'bien' ? '✓' : numero}</span>
      <div>
        {estado && <small>{estado === 'bien' ? 'Respuesta de la plantilla' : 'La que marcaste'}</small>}
        <p>{numero}. {texto}</p>{motivo && <p className="muted">{motivo}</p>}
      </div>
    </li>
  );
}

const cuando = (dias: number) => dias <= 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`;

export function Solution({ question, explanation, attempt, demo, siguiente, vuelve, tocaba }: {
  question: Pregunta;
  explanation?: Explicacion;
  attempt: StoredAttempt;
  demo: boolean;
  siguiente: { a: string; texto: string };
  /** Días hasta que el repaso la vuelva a sacar; sin valor, no está en el repaso. */
  vuelve?: number;
  /** Se ha contestado en lugar de esta otra, que era la que tocaba repasar. */
  tocaba?: { question: Pregunta; vuelve?: number };
}) {
  const { enlaces3d } = useExtras();
  const annulled = question.correcta === null;
  const en3d = annulled ? undefined : enlace3D(question, enlaces3d);
  const correct = !annulled && attempt.elegida === question.correcta;
  const localizar = en3d?.localizar && en3d.estructura;
  const puntos = annulled ? 'No puntúa' : attempt.elegida === null ? '0 puntos' : correct ? '+3 puntos' : '−1 punto';
  const numeros = question.opciones.map((_, i) => i + 1);
  const destacadas = numeros.filter((n) => n === question.correcta || n === attempt.elegida).sort((a, b) => Number(b === question.correcta) - Number(a === question.correcta));
  const resto = numeros.filter((n) => !destacadas.includes(n));
  const opcion = (n: number) => <Opcion key={n} numero={n} texto={question.opciones[n - 1]} motivo={explanation?.por_que_no[String(n)]}
    estado={n === question.correcta ? 'bien' : n !== attempt.elegida ? undefined : annulled ? 'tuya' : 'mal'} />;
  return (
    <article className="solucion">
      <div className="eyebrow">{question.asignatura} · {question.tema}</div>
      <section className={`veredicto ${correct ? 'bien' : annulled || attempt.elegida === null ? '' : 'mal'}`} aria-label="Resultado">
        <h1>{annulled ? 'Pregunta anulada' : correct ? `Bien, era la ${question.correcta}.` : `Era la ${question.correcta}.`}</h1>
        <p>{attempt.elegida === null ? 'La dejaste en blanco' : `Marcaste la ${attempt.elegida}`}{attempt.seguridad === 'segura' ? ', con seguridad' : attempt.seguridad === 'dudo' ? ', dudando' : ', al azar'}. {puntos}.</p>
        {vuelve !== undefined && <p className="muted small">{!correct && attempt.elegida !== null && attempt.seguridad === 'segura' ? 'Lo tenías claro y no era: saldrá de las primeras. ' : ''}Vuelve a tu repaso {cuando(vuelve)}.</p>}
        {tocaba && <p className="muted small">Ha salido en lugar de la {tocaba.question.num} del MIR {tocaba.question.anio}, que tocaba repasar: es del mismo tema y se le parece.{tocaba.vuelve !== undefined && ` Esa vuelve ${cuando(tocaba.vuelve)}.`}</p>}
      </section>
      {en3d && <Link className="atlas-card grande" to={`/atlas/${en3d.organo.id}${localizar ? `?localiza=${localizar.id}&pregunta=${question.id}` : en3d.estructura ? `?ver=${en3d.estructura.id}` : ''}`} style={{ backgroundImage: `url(/organos/${en3d.organo.id}.webp)` }}>
        <span className="eyebrow">{localizar ? question.imagen ? 'De la imagen al órgano' : 'Ahora, en el órgano' : en3d.estructura ? 'Míralo en 3D' : 'Repásalo en 3D'}</span>
        <strong>{localizar ? 'Ahora localízalo tú' : (en3d.estructura ?? en3d.organo).nombre}</strong>
        <span>{localizar ? `${localizar.nombre}: encuéntralo en el modelo 3D` : en3d.estructura ? en3d.organo.nombre : en3d.organo.gancho}</span>
      </Link>}
      <ol className="respuestas">{(annulled ? numeros : destacadas).map(opcion)}</ol>
      {explanation && (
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
      )}
      <Gemela question={question} />
      <div className="plegables">
        <details><summary>{annulled || !resto.length ? 'Enunciado' : 'Enunciado y las otras opciones'}</summary>
          <p className="stem">{question.enunciado}</p>
          {question.imagen_pendiente ? <p className="warning" role="status">Imagen no disponible</p> : question.imagen && <QuestionImage src={question.imagen} questionId={question.id} />}
          {!annulled && <ol className="respuestas">{resto.map(opcion)}</ol>}
        </details>
        {question.bibliografia && <details><summary>{demo ? 'Referencia de la demo' : 'Bibliografía oficial'}</summary><p>{question.bibliografia}</p></details>}
      </div>
      <p className="small muted">{demo ? 'Plantilla de demostración' : 'Plantilla oficial'} · {question.id} · {Math.round(attempt.ms / 1000)} s</p>
      <div className="stack"><SolutionActions questionId={question.id} source={demo ? 'demo' : 'oficial'} /></div>
      <div className="question-action"><Link className="button primary full-width" to={siguiente.a}>{siguiente.texto}</Link></div>
    </article>
  );
}
