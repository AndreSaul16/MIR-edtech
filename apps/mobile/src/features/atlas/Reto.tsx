import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { useGSAP } from '@gsap/react';
import { saveAtlasEvent } from '../../db';
import type { Toque } from './OrganoPantalla';
import { PUNTOS, sortear, TOTAL, veredicto } from './reto';
import type { Organo } from './types';
import type { VisorOrgano } from './visorOrgano';

const ESCENA = { separar: 0.75 };

export function Reto({ organo, visor, alTocar }: { organo: Organo; visor?: VisorOrgano; alTocar: Toque }) {
  const [ronda, setRonda] = useState(() => sortear(organo)); const [n, setN] = useState(0);
  const [fallos, setFallos] = useState(0); const [puntos, setPuntos] = useState(0);
  const [resuelta, setResuelta] = useState<'bien' | 'mal'>(); const [tocada, setTocada] = useState('');
  const [mezcla, setMezcla] = useState({ separar: ESCENA.separar, corte: 0 });
  const caja = useRef<HTMLDivElement>(null); const marcador = useRef<HTMLSpanElement>(null);
  const fin = n >= ronda.length; const objetivo = ronda[n];

  useEffect(() => { setMezcla({ separar: ESCENA.separar, corte: 0 }); visor?.aplicar(ESCENA); }, [visor, n]);
  useEffect(() => {
    alTocar.current = (id, x, y) => {
      if (!visor || fin || resuelta || !id) return;
      if (visor.cerca(x, y, objetivo.id)) {
        visor.destello(objetivo.id, true); setPuntos((p) => p + PUNTOS[fallos]); setResuelta('bien'); setTocada('');
        if (visor.dur) gsap.fromTo(marcador.current, { scale: 1.6 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.45)' });
        return;
      }
      visor.destello(id, false); setTocada(organo.estructuras.find((e) => e.id === id)!.nombre);
      if (fallos + 1 < PUNTOS.length) setFallos(fallos + 1);
      else { setResuelta('mal'); visor.aplicar({ ...ESCENA, resaltar: [objetivo.id] }); }
    };
  });
  useGSAP(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.from('.entra', { y: 14, autoAlpha: 0, duration: 0.4, stagger: 0.06, ease: 'power3.out' });
  }, { dependencies: [n, resuelta], scope: caja, revertOnUpdate: true });

  const mover = (cambio: Partial<typeof mezcla>) => { setMezcla((m) => ({ ...m, ...cambio })); visor?.ajustar(cambio); };
  const siguiente = () => {
    if (n + 1 >= ronda.length) void saveAtlasEvent({ organo: organo.id, tipo: 'reto', puntos, total: TOTAL }).catch(() => {});
    setN(n + 1); setFallos(0); setResuelta(undefined); setTocada('');
  };
  const otra = () => { setRonda(sortear(organo)); setN(0); setPuntos(0); setFallos(0); setResuelta(undefined); setTocada(''); };

  return (
    <>
      <div className="atlas-texto" ref={caja} aria-live="polite">
        {fin ? <><h2 className="entra">{puntos} de {TOTAL} puntos</h2><p className="entra">{veredicto(puntos)}</p></>
          : resuelta ? <><h2 className={`entra ${resuelta}`}>{resuelta === 'bien' ? objetivo.nombre : `Era: ${objetivo.nombre}`}</h2><p className="entra">{objetivo.nota}</p></>
            : <><h2 className="entra">{objetivo.pista}</h2><p>{fallos ? <><span className="mal">Eso es {tocada}.</span> Busca: <strong>{objetivo.nombre}</strong>.</> : 'Tócala en el modelo. Puedes girarlo, separarlo o cortarlo. Tienes dos intentos.'}</p></>}
      </div>
      {!fin && !resuelta && <div className="atlas-sliders">
        <label>Separar<input type="range" min={0} max={1} step={0.01} value={mezcla.separar} onChange={(e) => mover({ separar: Number(e.target.value) })} /></label>
        <label>Cortar<input type="range" min={0} max={1} step={0.01} value={mezcla.corte} onChange={(e) => mover({ corte: Number(e.target.value) })} /></label>
      </div>}
      <div className="atlas-pasos">
        <span className="atlas-puntos">{fin ? 'Reto terminado' : `${n + 1} de ${ronda.length}`} · <span ref={marcador}>{puntos}</span> puntos</span>
        {fin ? <button className="atlas-cta" onClick={otra}>Otra ronda</button> : resuelta && <button className="atlas-cta" onClick={siguiente}>{n + 1 >= ronda.length ? 'Ver resultado' : 'Siguiente'}</button>}
      </div>
    </>
  );
}
