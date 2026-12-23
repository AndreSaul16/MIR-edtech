import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAllAttempts, useAttempts, useContent, useExtras } from '../app/ContentProvider';
import { db, getState, setState } from '../db';
import { ORGANOS } from '../features/atlas/organos';
import { enlace3D } from '../features/atlas/preguntas';
import { repasoAtlas } from '../features/atlas/repaso3d';
import { racha as contarRacha } from '../features/progreso/logros';
import { diasParaExamen } from '../lib/examen';
import { preguntasUtiles, replayReview, resumeQuestion, siguienteEn, todayQueue, type ResumePoint } from '../lib/review';
import { pasoDeRepaso } from '../lib/parecidas';
import { crearSesion, minutosPrevistos, ordenDePractica, rutaDe, TAMANOS } from '../lib/sesion';
import { deriveExam, isExamMarker } from '../lib/simulacro';
import { useBarrasOscuras } from '../native/barras';
import { claveSesion, useSesion } from './Sesion';

export function Inicio() {
  useBarrasOscuras();
  const { questions: todas, explanations, source } = useContent();
  const { enlaces3d, parejas } = useExtras();
  const navigate = useNavigate();
  const attempts = useAttempts();
  const conSimulacros = useAllAttempts();
  const atlas = useLiveQuery(() => db.atlas.toArray(), [], []);
  const localResume = useLiveQuery(async () => (await getState<ResumePoint>(`resume:${source}`)) ?? (await getState<string>(`lastQuestion:${source}`)), [source]);
  const { cargando, sesion, quedan } = useSesion();
  const [tamano, setTamano] = useState<number>(TAMANOS[1]);
  const [subject, setSubject] = useState('');

  const orden = useMemo(() => ordenDePractica(todas, attempts), [todas, attempts]);
  const cola = useMemo(() => todayQueue(replayReview(todas, attempts)), [todas, attempts]);
  const en3d = useMemo(() => repasoAtlas(atlas, todas, attempts, enlaces3d), [atlas, todas, attempts, enlaces3d]);
  const resume = orden.find((q) => q.id === resumeQuestion(orden, attempts, localResume));
  const simulacro = [...new Set(conSimulacros.flatMap((a) => a.simulacroId ? [a.simulacroId] : []))].map((id) => deriveExam(conSimulacros, id, Date.now())).find((exam) => exam && !exam.finished);

  // El órgano donde más hay que repasar hoy; sin fallos, uno distinto cada día.
  const fallos = useMemo(() => {
    const n = new Map<string, number>();
    for (const e of cola) { const o = enlace3D(e.question, enlaces3d)?.organo.id; if (o) n.set(o, (n.get(o) ?? 0) + 1); }
    for (const e of en3d) n.set(e.organo.id, (n.get(e.organo.id) ?? 0) + 1);
    return n;
  }, [cola, en3d, enlaces3d]);
  const flojo = [...ORGANOS].sort((a, b) => (fallos.get(b.id) ?? 0) - (fallos.get(a.id) ?? 0))[0];
  const organo = fallos.get(flojo.id) ? flojo : ORGANOS[Math.floor(Date.now() / 86_400_000) % ORGANOS.length];
  const aqui = fallos.get(organo.id) ?? 0;

  const dias = diasParaExamen();
  const racha = contarRacha([...attempts.filter((a) => !isExamMarker(a)), ...atlas].map((e) => e.fecha));
  const hoy = attempts.filter((a) => !isExamMarker(a) && new Date(a.fecha).toDateString() === new Date().toDateString()).length;
  const datos = [dias > 1 ? `Faltan ${dias} días` : dias === 1 ? 'El MIR es mañana' : dias === 0 ? 'Hoy es el MIR' : '', racha.actual > 1 ? `${racha.actual} días seguidos` : '', hoy ? `${hoy} ${hoy === 1 ? 'respuesta' : 'respuestas'} hoy` : ''].filter(Boolean);

  const subjects = [...new Set(preguntasUtiles(todas).map((q) => q.asignatura))].sort((a, b) => a.localeCompare(b));
  const elegida = subjects.includes(subject) ? subject : subjects[0];
  const primera = siguienteEn(orden.filter((q) => q.asignatura === elegida), attempts);
  const hayPerlas = Object.values(explanations).some((e) => e.perla);
  const enMarcha = sesion && quedan && quedan.length > 0;

  async function empezar() {
    const nueva = crearSesion({ questions: todas, attempts, cola, estructuras: en3d.map((e) => ({ organo: e.organo.id, estructura: e.estructura.id })), tamano, parejas });
    if (!nueva.pasos.length) return;
    await setState(claveSesion(source), nueva);
    navigate(rutaDe(nueva.pasos[0]));
  }

  return (
    <>
      <h1 className="solo-lectores">Inicio</h1>
      <Link className="portada" to={`/atlas/${organo.id}`} style={{ backgroundImage: `url(/organos/${organo.id}.webp)` }}>
        <strong>{organo.nombre}</strong><span>{aqui ? `${aqui} ${aqui === 1 ? 'fallo pendiente' : 'fallos pendientes'} aquí` : organo.gancho}</span>
      </Link>
      <p className="datos">{datos.join(' · ')}</p>
      {simulacro && <Link className="card aviso-simulacro" to="/simulacro"><span><strong>Simulacro de {simulacro.year} {simulacro.paused ? 'en pausa' : 'en curso'}</strong><small>{Object.keys(simulacro.answers).length} de 210 respondidas</small></span><span aria-hidden="true">→</span></Link>}
      {!orden.length ? <p role="status">No hay preguntas disponibles para practicar.</p> : <>
        <section className="card sesion" aria-busy={cargando}>
          {enMarcha ? <>
            <h2>Sesión de hoy</h2>
            <p>{quedan.length === 1 ? 'Te queda 1 paso' : `Te quedan ${quedan.length} pasos`} de {sesion.pasos.length}.</p>
            <progress max={sesion.pasos.length} value={sesion.pasos.length - quedan.length} aria-label="Avance de la sesión" />
            <Link className="button primary full-width" to={rutaDe(quedan[0])}>Continuar la sesión</Link>
          </> : <>
            <h2>{sesion ? '¿Otra sesión?' : 'Tu sesión de hoy'}</h2>
            <p className="muted">{cola.length ? `${cola.length} ${cola.length === 1 ? 'pregunta' : 'preguntas'} para repasar${en3d.length ? ', algo en 3D' : ''} y preguntas nuevas.` : 'Preguntas nuevas de los exámenes oficiales. Lo que falles volverá otro día.'}</p>
            <div className="confidence" role="radiogroup" aria-label="Tamaño de la sesión">{TAMANOS.map((n) => <button key={n} type="button" role="radio" aria-checked={tamano === n} aria-label={`${n} preguntas`} className={tamano === n ? 'selected' : ''} onClick={() => setTamano(n)}><span><strong>{n}</strong><small>{minutosPrevistos(n, attempts)} min</small></span></button>)}</div>
            <button className="primary full-width" onClick={() => void empezar()}>Empezar la sesión</button>
          </>}
        </section>
        <section className="section stack">
          <h2>A tu aire</h2>
          {resume && <div className="fila"><span><strong>Donde lo dejaste</strong><small>MIR {resume.anio}, pregunta {resume.num}</small></span><Link className="button secondary" to={`/pregunta/${resume.id}`}>Seguir</Link></div>}
          <div className="fila"><span><strong>Repaso</strong><small>{cola.length ? `${cola.length} ${cola.length === 1 ? 'pendiente' : 'pendientes'} hoy` : 'Nada pendiente hoy'}</small></span>{cola.length > 0 && <Link className="button secondary" to={rutaDe(pasoDeRepaso(cola[0], { questions: todas, attempts, parejas }), false)}>Repasar</Link>}</div>
          <div className="fila asignatura"><label htmlFor="practice-subject"><strong>Por asignatura</strong></label>
            <select id="practice-subject" value={elegida} onChange={(e) => setSubject(e.target.value)}>{subjects.map((s) => <option key={s}>{s}</option>)}</select>
            {primera && <Link className="button secondary" aria-label={`Practicar ${elegida}`} to={`/pregunta/${primera.id}?asignatura=${encodeURIComponent(elegida)}`}>Practicar</Link>}</div>
          {hayPerlas && <Link className="button secondary full-width" to="/escucha">Modo escucha</Link>}
          <Link className="button secondary full-width" to="/buscar">Buscar entre {todas.filter((q) => !q.imagen_pendiente).length} preguntas</Link>
        </section>
      </>}
    </>
  );
}
