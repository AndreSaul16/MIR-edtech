import { Link, useSearchParams } from 'react-router-dom';
import { useAttempts, useContent, useExtras } from '../app/ContentProvider';
import { contexto } from '../lib/serie';
import type { Pregunta } from '../types';

/** Dos preguntas oficiales casi iguales: lo que cambia entre ellas es lo que hay que saber. */
export function Gemela({ question }: { question: Pregunta }) {
  const { questions } = useContent();
  const { parejas } = useExtras();
  const attempts = useAttempts();
  const [search] = useSearchParams();
  const suyas = parejas.filter((p) => p.ids.includes(question.id)).flatMap((pareja) => {
    const otra = questions.find((q) => q.id === pareja.ids.find((id) => id !== question.id));
    return otra && !otra.imagen_pendiente ? [{ pareja, otra }] : [];
  });
  return suyas.map(({ pareja, otra }) => {
    const hecha = attempts.some((a) => a.preguntaId === otra.id);
    const donde = `MIR ${otra.anio}, pregunta ${otra.num}`;
    return (
      <aside className="card gemela" key={otra.id}>
        <span className="eyebrow">{pareja.repetida ? 'Ha caído dos veces' : 'Pregunta gemela'}</span>
        {pareja.repetida ? <p>Esta pregunta, casi palabra por palabra, también está en el {donde}.</p> : <>
          <h2>{pareja.cambia}</h2>
          {hecha ? <p>{pareja.fijate}</p> : <p>En el {donde} preguntaron casi lo mismo. ¿Cambia la respuesta?</p>}
          <Link className="button secondary full-width" to={`/pregunta/${otra.id}${contexto(search)}`}>{hecha ? 'Repetir la gemela' : 'Responder la gemela'}</Link>
        </>}
      </aside>
    );
  });
}
