import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db';
import { ORGANOS } from './organos';

export default function AtlasInicio() {
  const eventos = useLiveQuery(() => db.atlas.toArray(), [], []);
  const estado = (id: string) => {
    const suyos = eventos.filter((e) => e.organo === id);
    const retos = suyos.filter((e) => e.tipo === 'reto');
    const mejor = retos.length ? Math.max(...retos.map((e) => e.puntos ?? 0)) : undefined;
    if (mejor !== undefined) return `Mejor reto: ${mejor} de ${retos[0].total}`;
    return suyos.some((e) => e.tipo === 'leccion') ? 'Lección hecha. Te falta el reto' : undefined;
  };
  return (
    <>
      <h1>Atlas 3D</h1>
      <p className="lead">Gira, corta y desmonta. Cada órgano trae una lección guiada, un reto y sus preguntas del MIR.</p>
      <div className="atlas-grid">
        {ORGANOS.map((o) => <Link key={o.id} className="atlas-card" to={`/atlas/${o.id}`} style={{ backgroundImage: `url(/organos/${o.id}.webp)` }}>
          <strong>{o.nombre}</strong><span>{o.gancho}</span>{estado(o.id) && <em>{estado(o.id)}</em>}
        </Link>)}
        <Link className="atlas-card ancha" to="/atlas/cuerpo" style={{ backgroundImage: 'url(/organos/cuerpo.webp)' }}>
          <strong>Cuerpo completo</strong><span>Huesos, músculos, vasos y nervios por capas</span>
        </Link>
      </div>
    </>
  );
}
