import { useMemo, useState } from 'react';
import type { AtlasEvent } from '../../db';
import type { Intento, Pregunta } from '../../types';
import { ORGANOS } from '../atlas/organos';
import { INSIGNIAS } from './insignias';
import { dominio, MINIMO, resumen } from './logros';

function Insignia({ id }: { id: string }) {
  return <svg viewBox="0 0 100 100" width="56" height="56" aria-hidden="true">{INSIGNIAS[id]?.map(([tinta, d], i) => <path key={i} className={tinta} d={d} />)}</svg>;
}

export function Progreso({ intentos, atlas, questions }: { intentos: readonly Intento[]; atlas: readonly AtlasEvent[]; questions: readonly Pregunta[] }) {
  const r = useMemo(() => resumen(intentos, atlas, questions, ORGANOS.length), [intentos, atlas, questions]);
  const mapa = useMemo(() => dominio(intentos, questions).filter((d) => d.n > 0), [intentos, questions]);
  const [todas, setTodas] = useState(false);
  const conseguidos = r.logros.filter((l) => l.progreso >= l.meta).length;
  return (
    <>
      <section className="card nivel">
        <div><span className="nivel-n">{r.nivel}</span><span className="small muted">nivel</span></div>
        <div><progress max={1} value={r.avance} aria-label={`Avance hacia el nivel ${r.nivel + 1}`} /><p className="small muted">{r.xp} puntos. Te faltan {r.faltan} para el nivel {r.nivel + 1}.</p></div>
        <p className="small">Racha: <strong>{r.racha.actual} {r.racha.actual === 1 ? 'día' : 'días'}</strong> · mejor marca, {r.racha.mejor}{r.racha.actual > 0 && !r.racha.hoy ? '. Hoy aún no has estudiado.' : ''}</p>
      </section>
      <section className="section"><div className="section-heading"><h2>Logros</h2><span className="tag neutral">{conseguidos} de {r.logros.length}</span></div>
        <ul className="logros">{r.logros.map((l) => { const si = l.progreso >= l.meta; return <li key={l.id} className={si ? 'conseguido' : l.progreso ? 'en-marcha' : ''}><Insignia id={l.id} /><strong>{l.nombre}</strong><span>{l.detalle}</span><small>{si ? 'Conseguido' : `${l.progreso} de ${l.meta}`}</small></li>; })}</ul>
      </section>
      <section className="section"><h2>Mapa de conocimiento</h2>
        {mapa.length === 0 ? <div className="empty-state"><strong>Todavía sin mapa</strong><p>Responde preguntas y verás aquí qué asignaturas dominas.</p></div>
          : <><p className="muted small">Probabilidad estimada de que domines cada asignatura. Las más flojas van primero.</p>
            <ul className="mapa">{(todas ? mapa : mapa.slice(0, 8)).map((d) => <li key={d.asignatura}><span>{d.asignatura}</span>{d.n < MINIMO ? <small className="muted">{MINIMO - d.n === 1 ? 'falta 1 pregunta distinta' : `faltan ${MINIMO - d.n} preguntas distintas`}</small> : <><meter min={0} max={1} low={0.4} high={0.7} optimum={1} value={d.p} aria-label={`Dominio de ${d.asignatura}`} /><small>{Math.round(d.p * 100)} %</small></>}</li>)}</ul>
            {mapa.length > 8 && <button className="secondary full-width" onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : `Ver las ${mapa.length}`}</button>}</>}
      </section>
    </>
  );
}
