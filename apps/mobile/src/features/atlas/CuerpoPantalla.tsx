import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icono } from '../../app/Iconos';
import { normalizar } from '../../lib/buscar';
import { useBarrasOscuras } from '../../native/barras';
import './atlas.css';
import { CAPAS, VisorCuerpo, type Capa } from './visorCuerpo';

export default function CuerpoPantalla() {
  const navigate = useNavigate(); const host = useRef<HTMLDivElement>(null);
  useBarrasOscuras();
  const [visor, setVisor] = useState<VisorCuerpo>(); const [error, setError] = useState('');
  const [capas, setCapas] = useState<Capa[]>(['huesos']); const [elegida, setElegida] = useState<string | null>(null);
  const [aislada, setAislada] = useState(false); const [texto, setTexto] = useState('');

  useEffect(() => {
    let v: VisorCuerpo | undefined; let vivo = true;
    try { v = new VisorCuerpo(host.current!, (id) => { v!.elegir(id); setElegida(id); setAislada(false); }); } catch { setError('Este teléfono no puede mostrar gráficos 3D.'); return; }
    v.cargar().then(() => { if (vivo) setVisor(v); }).catch((e: unknown) => { console.error(e); if (vivo) setError('No se ha podido cargar el modelo. Vuelve atrás e inténtalo otra vez.'); });
    return () => { vivo = false; v?.destruir(); };
  }, []);

  const pieza = elegida ? visor?.piezas.get(elegida) : undefined;
  const alternar = (c: Capa) => { const n = capas.includes(c) ? capas.filter((x) => x !== c) : [...capas, c]; setCapas(n); visor?.mostrarCapas(n); };
  const elegir = (id: string | null, aislar = false) => { visor?.elegir(id, { volar: !!id, aislar }); setElegida(id); setAislada(aislar); setTexto(''); };
  const buscado = normalizar(texto.trim());
  const hallazgos = visor && buscado.length > 1 ? [...visor.piezas.values()].filter((p) => normalizar(p.nombre).includes(buscado)).sort((a, b) => a.nombre.length - b.nombre.length).slice(0, 12) : [];
  return (
    <div className="atlas">
      <header className="atlas-top">
        <button className="atlas-icon" aria-label="Volver" onClick={() => { if (window.history.state?.idx > 0) navigate(-1); else navigate('/atlas', { replace: true }); }}><Icono de="atras" /></button>
        <h1>Cuerpo completo</h1>
      </header>
      <div className="atlas-stage" ref={host} role="img" aria-label="Modelo 3D del cuerpo humano. Arrastra para girar, pellizca para acercar.">
        {!visor && !error && <p className="atlas-carga" role="status">Preparando el modelo…</p>}
        {error && <p className="atlas-carga" role="alert">{error}</p>}
      </div>
      <section className="atlas-panel">
        <div className="atlas-chips capas">{CAPAS.map((c) => <button key={c.id} aria-pressed={capas.includes(c.id)} onClick={() => alternar(c.id)}><i style={{ background: c.color }} />{c.nombre}</button>)}</div>
        <div className="atlas-texto" aria-live="polite">
          {pieza ? <><h2>{pieza.nombre}</h2><p>{CAPAS.find((c) => c.id === pieza.capa)!.nombre}</p></> : <><h2>Toca cualquier pieza</h2><p>Enciende capas o busca por nombre. El modelo no incluye todos los músculos: faltan, por ejemplo, el recto del abdomen y el dorsal ancho.</p></>}
        </div>
        {pieza ? <div className="atlas-pasos"><button className="atlas-suave" onClick={() => { elegir(null); visor?.verTodo(); }}>Ver todo</button><button className="atlas-cta" onClick={() => elegir(elegida, !aislada)}>{aislada ? 'Ver alrededor' : 'Aislar'}</button></div>
          : <div className="atlas-busca"><input type="search" aria-label="Buscar una estructura" placeholder="Buscar: fémur, sartorio, bazo" autoComplete="off" value={texto} onChange={(e) => setTexto(e.target.value)} />
            {buscado.length > 1 && <ul>{hallazgos.map((p) => <li key={p.id}><button onClick={() => elegir(p.id)}>{p.nombre}</button></li>)}{hallazgos.length === 0 && <li>No está en este modelo.</li>}</ul>}</div>}
      </section>
    </div>
  );
}
