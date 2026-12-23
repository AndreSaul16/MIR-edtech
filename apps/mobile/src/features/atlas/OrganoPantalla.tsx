import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { useContent, useExtras } from '../../app/ContentProvider';
import { useImagenGrande } from '../../components/QuestionImage';
import { Icono } from '../../app/Iconos';
import { NotFound } from '../../app/NotFound';
import { practiceQuestions } from '../../lib/review';
import { saveAtlasEvent } from '../../db';
import { useBarrasOscuras } from '../../native/barras';
import './atlas.css';
import { organoPorId } from './organos';
import { preguntasDeOrgano } from './preguntas';
import { Localizar, Reto } from './Reto';
import { colocarEtiquetas } from './etiquetas';
import type { Escena, Organo } from './types';
import { VisorOrgano } from './visorOrgano';

gsap.registerPlugin(useGSAP);
type Modo = 'explorar' | 'leccion' | 'reto' | 'localizar';
/** Solo rutas de la propia app: el parámetro viene en la URL. */
const VUELTAS = ['/sesion'];
const MODOS: [Modo, string][] = [['explorar', 'Explorar'], ['leccion', 'Lección'], ['reto', 'Reto']];

export default function OrganoPantalla() {
  const { organo: id } = useParams();
  const organo = organoPorId(id);
  return organo ? <Pantalla key={organo.id} organo={organo} /> : <main><NotFound /></main>;
}

function Pantalla({ organo }: { organo: Organo }) {
  const [params] = useSearchParams(); const navigate = useNavigate();
  useBarrasOscuras();
  const pedida = organo.estructuras.find((e) => e.id === params.get('ver'))?.id;
  const host = useRef<HTMLDivElement>(null); const etiqueta = useRef<HTMLDivElement>(null);
  const [visor, setVisor] = useState<VisorOrgano>(); const [error, setError] = useState('');
  const buscada = organo.estructuras.find((e) => e.id === params.get('localiza'));
  const [modo, setModo] = useState<Modo>(buscada ? 'localizar' : pedida ? 'explorar' : 'leccion');
  const alTocar = useRef<(id: string | null, x: number, y: number) => void>(() => {});
  const { questions } = useContent(); const { enlaces3d } = useExtras();
  const relacionadas = preguntasDeOrgano(practiceQuestions(questions), organo, enlaces3d).length;
  const origen = questions.find((q) => q.id === params.get('pregunta'));
  const imagen = useImagenGrande(origen?.id ?? '', origen?.imagen ?? '');
  const vuelta = VUELTAS.find((v) => v === params.get('volver'));
  const salir = () => { if (vuelta) navigate(vuelta, { replace: true }); else if (window.history.state?.idx > 0) navigate(-1); else navigate('/atlas', { replace: true }); };

  useEffect(() => {
    let v: VisorOrgano | undefined; let vivo = true;
    try { v = new VisorOrgano(host.current!, organo, (...a) => alTocar.current(...a)); } catch { setError('Este teléfono no puede mostrar gráficos 3D.'); return; }
    v.onFrame = () => colocarEtiquetas(etiqueta.current, v!.etiquetas(), organo);
    v.cargar().then(() => { if (vivo) setVisor(v); }).catch((e: unknown) => { console.error(e); if (vivo) setError('No se ha podido cargar el modelo. Vuelve atrás e inténtalo otra vez.'); });
    return () => { vivo = false; v?.destruir(); setVisor(undefined); };
  }, [organo]);

  return (
    <div className="atlas">
      <header className="atlas-top">
        <button className="atlas-icon" aria-label="Volver" onClick={() => { if (window.history.state?.idx > 0) navigate(-1); else navigate(vuelta ? '/' : '/atlas', { replace: true }); }}><Icono de="atras" /></button>
        <h1>{organo.nombre}</h1>
        {modo === 'localizar' ? origen?.imagen && <button className="atlas-enlace" onClick={() => imagen.abrir('recorte')}>Ver la imagen</button> : relacionadas > 0 && <Link to={`/buscar?organo=${organo.id}`}>{relacionadas} preguntas</Link>}
      </header>
      <div className="atlas-stage" ref={host} role="img" aria-label={`Modelo 3D: ${organo.nombre}. Arrastra para girar, pellizca para acercar.`}>
        <div className="atlas-labels" ref={etiqueta} aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i} hidden><i /><b /><span /></div>)}</div>
        {!visor && !error && <p className="atlas-carga" role="status">Preparando el modelo…</p>}
        {error && <p className="atlas-carga" role="alert">{error}</p>}
      </div>
      {origen?.imagen && imagen.dialogo}
      <section className="atlas-panel">
        {modo !== 'localizar' && <div className="atlas-modos" role="tablist" aria-label="Modo">
          {MODOS.map(([m, nombre]) => <button key={m} role="tab" aria-selected={modo === m} onClick={() => setModo(m)}>{nombre}</button>)}
        </div>}
        {modo === 'localizar' && buscada ? <Localizar organo={organo} estructura={buscada} visor={visor} alTocar={alTocar} conocida={!!origen} alSeguir={salir} alExplorar={() => setModo('explorar')} />
          : modo === 'explorar' ? <Explorar organo={organo} visor={visor} inicial={pedida} alTocar={alTocar} />
          : modo === 'leccion' ? <Leccion organo={organo} visor={visor} alTocar={alTocar} alReto={() => setModo('reto')} />
            : <Reto organo={organo} visor={visor} alTocar={alTocar} />}
      </section>
    </div>
  );
}

export type Toque = React.RefObject<(id: string | null, x: number, y: number) => void>;

function Explorar({ organo, visor, inicial, alTocar }: { organo: Organo; visor?: VisorOrgano; inicial?: string; alTocar: Toque }) {
  const [elegida, setElegida] = useState<string | undefined>(inicial);
  const [mezcla, setMezcla] = useState({ separar: 0, corte: 0 });
  const lista = useRef<HTMLDivElement>(null);
  const e = organo.estructuras.find((x) => x.id === elegida);

  // Al elegir una pieza la cámara no se mueve: la persona ya la ha puesto donde quiere.
  const mostrar = useCallback((id?: string, camara = false) => {
    setElegida(id);
    const escena: Escena = id ? { ...mezcla, resaltar: [id] } : { ...mezcla };
    visor?.aplicar(escena, { dur: 0.8, camara });
    lista.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [mezcla, visor]);
  useEffect(() => { alTocar.current = (id) => mostrar(id ?? undefined); }, [alTocar, mostrar]);
  // Solo al entrar en el modo: después manda la persona.
  useEffect(() => { mostrar(inicial, true); }, [visor]); // eslint-disable-line react-hooks/exhaustive-deps

  const mover = (cambio: Partial<typeof mezcla>) => { setMezcla((m) => ({ ...m, ...cambio })); visor?.ajustar(cambio); };
  return (
    <>
      <div className="atlas-texto" aria-live="polite">
        {e ? <><h2>{e.nombre}</h2><p>{e.nota}</p></> : <><h2>Toca una estructura</h2><p>Arrastra para girar y pellizca para acercarte. Sepáralo o córtalo para ver el interior.</p></>}
      </div>
      <div className="atlas-sliders">
        <label>Separar<input type="range" min={0} max={1} step={0.01} value={mezcla.separar} onChange={(ev) => mover({ separar: Number(ev.target.value) })} /></label>
        <label>Cortar<input type="range" min={0} max={1} step={0.01} value={mezcla.corte} onChange={(ev) => mover({ corte: Number(ev.target.value) })} /></label>
      </div>
      <div className="atlas-chips" ref={lista}>
        {e && <button onClick={() => mostrar(undefined, true)}>Ver todo</button>}
        {organo.estructuras.map((x) => <button key={x.id} data-id={x.id} aria-pressed={x.id === elegida} onClick={() => mostrar(x.id)}><i style={{ background: x.color }} />{x.nombre}</button>)}
      </div>
    </>
  );
}

function Leccion({ organo, visor, alTocar, alReto }: { organo: Organo; visor?: VisorOrgano; alTocar: Toque; alReto: () => void }) {
  const [n, setN] = useState(0); const [fin, setFin] = useState(false);
  const caja = useRef<HTMLDivElement>(null); const guardada = useRef(false);
  const paso = organo.leccion[n]; const ultimo = n === organo.leccion.length - 1;
  useEffect(() => { alTocar.current = () => {}; }, [alTocar]);
  useEffect(() => { visor?.aplicar(fin ? { separar: 0.6 } : paso); }, [visor, paso, fin]);
  useGSAP(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.from('.entra', { y: 14, autoAlpha: 0, duration: 0.45, stagger: 0.07, ease: 'power3.out' });
  }, { dependencies: [n, fin], scope: caja, revertOnUpdate: true });

  const seguir = () => {
    if (!ultimo) { setN(n + 1); return; }
    setFin(true);
    if (!guardada.current) { guardada.current = true; void saveAtlasEvent({ organo: organo.id, tipo: 'leccion' }).catch(() => { guardada.current = false; }); }
  };
  return (
    <>
      <div className="atlas-texto" ref={caja} aria-live="polite">
        {fin ? <><h2 className="entra">Lección terminada</h2><p className="entra">Ahora sin ayuda: te damos una pista clínica y tú tocas la estructura.</p></>
          : <><h2 className="entra">{paso.titulo}</h2><p className="entra">{paso.texto}</p>{paso.perla && <p className="atlas-perla entra">{paso.perla}</p>}</>}
      </div>
      <div className="atlas-pasos">
        <button className="atlas-icon" aria-label="Paso anterior" disabled={n === 0 && !fin} onClick={() => { if (fin) setFin(false); else setN(n - 1); }}><Icono de="atras" /></button>
        <span role="progressbar" aria-valuemin={0} aria-valuemax={organo.leccion.length} aria-valuenow={fin ? organo.leccion.length : n + 1} aria-label="Avance de la lección">{organo.leccion.map((p, i) => <i key={p.titulo} className={fin || i <= n ? 'hecho' : ''} />)}</span>
        {fin ? <button className="atlas-cta" onClick={alReto}>Ir al reto</button> : <button className="atlas-cta" onClick={seguir}>{ultimo ? 'Terminar' : 'Siguiente'}</button>}
      </div>
    </>
  );
}
