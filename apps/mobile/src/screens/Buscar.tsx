import { useDeferredValue, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useContent, useExtras } from '../app/ContentProvider';
import { organoPorId } from '../features/atlas/organos';
import { preguntasDeOrgano } from '../features/atlas/preguntas';
import { buscarPreguntas } from '../lib/buscar';
import { practiceQuestions } from '../lib/review';
import { contexto } from '../lib/serie';

const TANDA = 40;

export function Buscar() {
  const { questions: all } = useContent();
  const { enlaces3d } = useExtras();
  // Los filtros viven en la URL: al volver de una pregunta la búsqueda sigue ahí.
  const [params, setParams] = useSearchParams();
  const texto = params.get('q') ?? ''; const anio = Number(params.get('anio')) || undefined; const asignatura = params.get('asignatura') ?? undefined;
  const organo = organoPorId(params.get('organo') ?? undefined);
  const buscado = useDeferredValue(texto);
  const base = useMemo(() => { const q = practiceQuestions(all); return organo ? preguntasDeOrgano(q, organo, enlaces3d) : q; }, [all, organo, enlaces3d]);
  const resultados = useMemo(() => buscarPreguntas(base, buscado, { anio, asignatura }), [base, buscado, anio, asignatura]);
  // Cuántas se ven también va en la URL, para volver al mismo punto de la lista.
  const tope = Math.max(TANDA, Number(params.get('ver')) || 0);
  const poner = (clave: string, valor: string) => setParams((p) => { const n = new URLSearchParams(p); if (valor) n.set(clave, valor); else n.delete(clave); if (clave !== 'ver') n.delete('ver'); return n; }, { replace: true });
  const anios = [...new Set(all.map((q) => q.anio))].sort((a, b) => b - a);
  const asignaturas = [...new Set(base.map((q) => q.asignatura))].sort((a, b) => a.localeCompare(b));
  return (
    <>
      <h1>{organo ? `Preguntas de ${organo.nombre.toLowerCase()}` : 'Buscar'}</h1>
      <div className="stack">
        <label htmlFor="q">Palabras del enunciado, tema o código</label>
        <input id="q" type="search" enterKeyHint="search" autoComplete="off" value={texto} placeholder="estenosis mitral" onChange={(e) => poner('q', e.target.value)} />
        <div className="filtros">
          <select aria-label="Año" value={anio ?? ''} onChange={(e) => poner('anio', e.target.value)}><option value="">Año</option>{anios.map((a) => <option key={a}>{a}</option>)}</select>
          <select aria-label="Asignatura" value={asignatura ?? ''} onChange={(e) => poner('asignatura', e.target.value)}><option value="">Asignatura</option>{asignaturas.map((a) => <option key={a}>{a}</option>)}</select>
        </div>
      </div>
      <p className="muted small" role="status">{resultados.length === 0 ? 'Nada coincide. Prueba con menos palabras.' : `${resultados.length} ${resultados.length === 1 ? 'pregunta' : 'preguntas'}${resultados.length > tope ? `, se muestran ${tope}` : ''}`}</p>
      <ul className="resultados">{resultados.slice(0, tope).map((q) => <li key={q.id}><Link className="card" to={`/pregunta/${q.id}${contexto(params)}`}><small>{q.id} · {q.asignatura}{q.reserva ? ' · Reserva' : ''}{q.correcta === null ? ' · Anulada' : ''}</small><span>{q.enunciado}</span></Link></li>)}</ul>
      {resultados.length > tope && <button className="secondary full-width" onClick={() => poner('ver', String(tope + TANDA))}>Mostrar más</button>}
      {organo && <Link className="button secondary full-width" to={`/atlas/${organo.id}`}>Volver al {organo.nombre.toLowerCase()} en 3D</Link>}
    </>
  );
}
