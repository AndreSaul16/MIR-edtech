import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { saveAtlasEvent } from '../../db';
import type { Toque } from './OrganoPantalla';
import { PUNTOS, sortear, TOTAL, veredicto } from './reto';
import type { Estructura, Organo } from './types';
import type { VisorOrgano } from './visorOrgano';

const ESCENA = { separar: 0.75 };

/** Una ronda de «tócala en el modelo». Cada estructura guarda cómo fue: de ahí sale el repaso en 3D. */
function useRonda({ organo, visor, alTocar, ronda, alAcertar }: { organo: Organo; visor?: VisorOrgano; alTocar: Toque; ronda: Estructura[]; alAcertar?: () => void }) {
  const [n, setN] = useState(0); const [fallos, setFallos] = useState(0); const [puntos, setPuntos] = useState(0);
  const [resuelta, setResuelta] = useState<'bien' | 'mal'>(); const [tocada, setTocada] = useState('');
  const [mezcla, setMezcla] = useState({ separar: ESCENA.separar, corte: 0 }); const [falladas, setFalladas] = useState<Estructura[]>([]);
  const objetivo = ronda.at(n);

  useEffect(() => { setMezcla({ separar: ESCENA.separar, corte: 0 }); visor?.aplicar(ESCENA); }, [visor, n, ronda]);
  useEffect(() => {
    alTocar.current = (id, x, y) => {
      if (!visor || !objetivo || resuelta || !id) return;
      const guardar = (cuantos: number, error?: string) => void saveAtlasEvent({ organo: organo.id, tipo: 'estructura', estructura: objetivo.id, fallos: cuantos, ...(error ? { tocada: error } : {}) }).catch(() => {});
      if (visor.cerca(x, y, objetivo.id)) {
        // Se ilumina donde está: la cámara no se mueve, para que quede la posición que has encontrado.
        visor.destello(objetivo.id, true); visor.aplicar({ ...mezcla, resaltar: [objetivo.id] }, { dur: 0.6, camara: false });
        setPuntos((p) => p + PUNTOS[fallos]); setResuelta('bien'); setTocada(''); guardar(fallos); if (fallos) setFalladas((f) => [...f, objetivo]);
        alAcertar?.(); return;
      }
      visor.destello(id, false); setTocada(organo.estructuras.find((e) => e.id === id)!.nombre);
      if (fallos + 1 < PUNTOS.length) { setFallos(fallos + 1); return; }
      setResuelta('mal'); guardar(PUNTOS.length, id); setFalladas((f) => [...f, objetivo]); visor.aplicar({ ...ESCENA, resaltar: [objetivo.id] });
    };
  });
  const mover = (cambio: Partial<typeof mezcla>) => { setMezcla((m) => ({ ...m, ...cambio })); visor?.ajustar(cambio); };
  const limpiar = () => { setFallos(0); setResuelta(undefined); setTocada(''); };
  return { n, objetivo, fallos, puntos, resuelta, tocada, mezcla, falladas, mover,
    siguiente: () => { setN(n + 1); limpiar(); }, reiniciar: () => { setN(0); setPuntos(0); setFalladas([]); limpiar(); } };
}

function Mandos({ mezcla, mover }: { mezcla: { separar: number; corte: number }; mover: (c: Partial<{ separar: number; corte: number }>) => void }) {
  return (
    <div className="atlas-sliders">
      <label>Separar<input type="range" min={0} max={1} step={0.01} value={mezcla.separar} onChange={(e) => mover({ separar: Number(e.target.value) })} /></label>
      <label>Cortar<input type="range" min={0} max={1} step={0.01} value={mezcla.corte} onChange={(e) => mover({ corte: Number(e.target.value) })} /></label>
    </div>
  );
}

function useEntrada(caja: React.RefObject<HTMLDivElement | null>, dependencies: unknown[]) {
  useGSAP(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.from('.entra', { y: 14, autoAlpha: 0, duration: 0.4, stagger: 0.06, ease: 'power3.out' });
  }, { dependencies, scope: caja, revertOnUpdate: true });
}

export function Reto({ organo, visor, alTocar }: { organo: Organo; visor?: VisorOrgano; alTocar: Toque }) {
  const [ronda, setRonda] = useState(() => sortear(organo));
  const caja = useRef<HTMLDivElement>(null); const marcador = useRef<HTMLSpanElement>(null);
  const r = useRonda({ organo, visor, alTocar, ronda, alAcertar: () => { if (visor?.dur) gsap.fromTo(marcador.current, { scale: 1.6 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.45)' }); } });
  useEntrada(caja, [r.n, r.resuelta]);
  const { objetivo, resuelta, puntos } = r;
  const total = ronda.length * PUNTOS[0];
  const siguiente = () => {
    // Repetir solo las falladas entrena, pero no puntúa: la marca es la de una ronda completa.
    if (r.n + 1 >= ronda.length && total === TOTAL) void saveAtlasEvent({ organo: organo.id, tipo: 'reto', puntos, total: TOTAL }).catch(() => {});
    r.siguiente();
  };
  const otra = (con: Estructura[]) => { r.reiniciar(); setRonda(con); };

  return (
    <>
      <div className="atlas-texto" ref={caja} aria-live="polite">
        {!objetivo ? <><h2 className="entra">{puntos} de {total} puntos</h2>
          {r.falladas.length ? <><p className="entra">A repasar: {r.falladas.map((e) => e.nombre).join(', ')}.</p><p className="entra atlas-perla">Volverán en tu sesión de los próximos días.</p></> : <p className="entra">{veredicto(total === TOTAL ? puntos : TOTAL)}</p>}</>
          : resuelta ? <><h2 className={`entra ${resuelta}`}>{resuelta === 'bien' ? objetivo.nombre : `Era: ${objetivo.nombre}`}</h2><p className="entra">{objetivo.nota}</p></>
            : <><h2 className="entra">{objetivo.pista}</h2><p>{r.fallos ? <><span className="mal">Eso es {r.tocada}.</span> Busca: <strong>{objetivo.nombre}</strong>.</> : 'Tócala en el modelo. Puedes girarlo, separarlo o cortarlo. Tienes dos intentos.'}</p></>}
      </div>
      {objetivo && !resuelta && <Mandos mezcla={r.mezcla} mover={r.mover} />}
      <div className="atlas-pasos">
        {objetivo ? <><span className="atlas-puntos">{`${r.n + 1} de ${ronda.length}`} · <span ref={marcador}>{puntos}</span> puntos</span>
          {resuelta && <button className="atlas-cta" onClick={siguiente}>{r.n + 1 >= ronda.length ? 'Ver resultado' : 'Siguiente'}</button>}</>
          : <>{r.falladas.length > 0 && <button className="atlas-suave" onClick={() => otra(r.falladas)}>Repetir las falladas</button>}<button className="atlas-cta" onClick={() => otra(sortear(organo))}>Otra ronda</button></>}
      </div>
    </>
  );
}

/** Una sola estructura: la que toca repasar hoy o la respuesta de la pregunta que acabas de ver. */
export function Localizar({ organo, estructura, visor, alTocar, conocida, alSeguir, alExplorar }: {
  organo: Organo; estructura: Estructura; visor?: VisorOrgano; alTocar: Toque;
  /** La respuesta ya se ha visto: se pide por su nombre y no con la pista. */
  conocida: boolean; alSeguir: () => void; alExplorar: () => void;
}) {
  const [ronda] = useState([estructura]); const caja = useRef<HTMLDivElement>(null);
  const r = useRonda({ organo, visor, alTocar, ronda });
  useEntrada(caja, [r.resuelta]);
  const porNombre = conocida || !estructura.pista;
  return (
    <>
      <div className="atlas-texto" ref={caja} aria-live="polite">
        {r.resuelta ? <><h2 className={`entra ${r.resuelta}`}>{r.resuelta === 'bien' ? estructura.nombre : `Está aquí: ${estructura.nombre}`}</h2><p className="entra">{estructura.nota}</p></>
          : <><h2 className="entra">{porNombre ? `Encuentra: ${estructura.nombre}` : estructura.pista}</h2>
            <p>{r.fallos ? <><span className="mal">Eso es {r.tocada}.</span> {porNombre ? 'Prueba otra vez.' : <>Busca: <strong>{estructura.nombre}</strong>.</>}</> : 'Tócala en el modelo. Puedes girarlo, separarlo o cortarlo. Tienes dos intentos.'}</p></>}
      </div>
      {!r.resuelta && <Mandos mezcla={r.mezcla} mover={r.mover} />}
      <div className="atlas-pasos">{r.resuelta ? <><button className="atlas-suave" onClick={alExplorar}>Explorar</button><button className="atlas-cta" onClick={alSeguir}>Seguir</button></> : <button className="atlas-suave" onClick={alSeguir}>Ahora no</button>}</div>
    </>
  );
}
