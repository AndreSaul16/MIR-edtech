import type { Organo } from './types';
import type { Etiqueta } from './visorOrgano';

const GUIA = 30; const GUIA_MIN = 8; const ALTO = 28; const MARGEN = 8;

/** Reparte hasta cuatro etiquetas a los lados sin que se pisen ni se salgan. Corre en cada fotograma: sin React. */
export function colocarEtiquetas(caja: HTMLElement | null, etiquetas: Etiqueta[], organo: Organo) {
  if (!caja) return;
  const nodos = [...caja.children] as HTMLElement[]; const ancho = caja.clientWidth; const alto = caja.clientHeight;
  // Con más de cuatro a la vez taparían el modelo: el texto del paso ya las nombra.
  const visibles = etiquetas.length > nodos.length ? [] : etiquetas;
  const medio = visibles.reduce((s, e) => s + e.x, 0) / (visibles.length || 1);
  const puestas = visibles.map((e, i) => {
    const [punto, linea, texto] = nodos[i].children as unknown as HTMLElement[];
    nodos[i].hidden = false;
    const nombre = organo.estructuras.find((x) => x.id === e.id)!.nombre;
    if (texto.textContent !== nombre) texto.textContent = nombre;
    const w = texto.offsetWidth; const cabeDer = e.x + GUIA_MIN + w + MARGEN < ancho; const cabeIzq = e.x - GUIA_MIN - w - MARGEN > 0;
    const prefiere = visibles.length > 1 ? e.x >= medio : e.x < ancho / 2;
    // Con varias, cada una se queda en su lado aunque no quepa (sube encima del punto): cruzar
    // izquierda y derecha en anatomía es un error.
    const der = visibles.length > 1 ? prefiere : cabeDer && (prefiere || !cabeIzq);
    const encima = !(der ? cabeDer : cabeIzq);
    const x = Math.min(ancho - w - MARGEN, Math.max(MARGEN, der ? e.x + GUIA : e.x - GUIA - w));
    const y = encima ? e.y - ALTO : e.y;
    return { ...e, punto, linea, texto, der, encima, w, lx: x, ly: Math.min(alto - ALTO, Math.max(ALTO, y)) };
  });
  puestas.sort((a, b) => a.ly - b.ly);
  for (let i = 1; i < puestas.length; i++) for (let j = 0; j < i; j++) {
    const [a, b] = [puestas[j], puestas[i]];
    if (a.lx < b.lx + b.w && b.lx < a.lx + a.w && b.ly - a.ly < ALTO) b.ly = a.ly + ALTO;
  }
  for (const p of puestas) {
    const hasta = p.encima ? p.x : p.der ? p.lx : p.lx + p.w; const dx = hasta - p.x; const dy = p.ly - p.y;
    p.punto.style.transform = `translate(${p.x}px, ${p.y}px)`;
    p.linea.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${Math.atan2(dy, dx)}rad) scaleX(${Math.hypot(dx, dy)})`;
    p.texto.style.transform = `translate(${p.lx}px, ${p.ly - ALTO / 2 + 1}px)`;
  }
  for (let i = visibles.length; i < nodos.length; i++) nodos[i].hidden = true;
}
