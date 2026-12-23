import { Link, Navigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useContent } from '../app/ContentProvider';
import { db, getState } from '../db';
import { organoPorId } from '../features/atlas/organos';
import { esDeHoy, pendientes, rutaDe, type Sesion } from '../lib/sesion';

export const claveSesion = (source: string) => `sesion:${source}`;

/** `cargando` distingue «todavía no lo sé» de «hoy no hay sesión». */
export function useSesion() {
  const { source } = useContent();
  const datos = useLiveQuery(async () => {
    const guardada = await getState<Sesion>(claveSesion(source));
    const sesion = guardada && esDeHoy(guardada) ? guardada : undefined;
    if (!sesion) return { sesion };
    const attempts = await db.intentos.where('origen').equals(source).toArray();
    const desde = Date.parse(sesion.creada);
    return { sesion, quedan: pendientes(sesion, attempts, await db.atlas.toArray()), hechas: attempts.filter((a) => !a.simulacroId && Date.parse(a.fecha) >= desde) };
  }, [source]);
  return { cargando: !datos, sesion: datos?.sesion, quedan: datos?.quedan, hechas: datos?.hechas ?? [] };
}

/** Lleva al siguiente paso; cuando no queda ninguno, cierra la sesión con lo que ha dado de sí. */
export function SesionRoute() {
  const { questions } = useContent();
  const { cargando, sesion, quedan, hechas } = useSesion();
  if (cargando) return <p role="status">Preparando tu sesión…</p>;
  if (!sesion || !quedan) return <Navigate to="/" replace />;
  if (quedan.length) return <Navigate to={rutaDe(quedan[0])} replace />;
  const clave = new Map(questions.map((q) => [q.id, q.correcta]));
  const suyas = new Set(sesion.pasos.flatMap((p) => p.tipo === 'pregunta' ? [p.id] : []));
  const primeras = [...new Map([...hechas].sort((a, b) => b.fecha.localeCompare(a.fecha)).filter((a) => suyas.has(a.preguntaId)).map((a) => [a.preguntaId, a])).values()];
  const bien = primeras.filter((a) => a.elegida === clave.get(a.preguntaId)).length;
  const estructuras = sesion.pasos.flatMap((p) => { const e = p.tipo === 'estructura' && organoPorId(p.organo)?.estructuras.find((x) => x.id === p.estructura); return e ? [e.nombre] : []; });
  const minutos = Math.max(1, Math.round(primeras.reduce((t, a) => t + a.ms, 0) / 60_000));
  return (
    <>
      <div className="eyebrow">Sesión de hoy</div><h1>Hecho por hoy.</h1>
      <p className="lead">{bien} de {primeras.length} aciertos en {minutos} {minutos === 1 ? 'minuto' : 'minutos'} de preguntas.</p>
      {bien < primeras.length && <p>{primeras.length - bien === 1 ? 'La que has fallado vuelve' : `Las ${primeras.length - bien} que has fallado vuelven`} a tu repaso desde mañana.</p>}
      {estructuras.length > 0 && <p className="muted">En 3D: {estructuras.join(' y ')}.</p>}
      <div className="stack section"><Link className="button primary" to="/">Volver al inicio</Link><Link className="button secondary" to="/panel">Ver tu panel</Link></div>
    </>
  );
}
