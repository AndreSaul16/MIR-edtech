import * as T from 'three';

/**
 * Ciclo cardíaco de 0,80 s (75 lpm): sístole auricular 0,10 s, ventricular 0,27 s y diástole 0,43 s
 * (OpenStax, Anatomy and Physiology 2e, 19.3). La contracción isovolumétrica dura unos 0,05 s
 * (Feher, 2012, citado en Wikipedia); la relajación isovolumétrica es una aproximación.
 */
export const CICLO = 0.8;
const S = { auricular: 0.1, abreSemilunar: 0.15, cierraSemilunar: 0.37, abreAV: 0.45 };

const suave = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

/** Cuánto están contraídas aurículas y ventrículos (0-1) y qué válvulas dejan pasar, en el segundo `s` del ciclo. */
export function fases(s: number) {
  return {
    auricular: s < S.auricular ? suave(s / S.auricular) : 1 - suave((s - S.auricular) / 0.12),
    ventricular: s < S.cierraSemilunar ? suave((s - S.abreSemilunar) / (S.cierraSemilunar - S.abreSemilunar)) : 1 - suave((s - S.abreAV) / 0.3),
    av: s < S.auricular || s >= S.abreAV,
    semilunar: s >= S.abreSemilunar && s < S.cierraSemilunar,
  };
}

/** Cada tanda de sangre tarda dos ciclos en ir de la vena a la arteria. */
export const VIAJE = 2 * CICLO;

/**
 * Tramo de la ruta (0-1) que ocupa una tanda a los `s` segundos de salir, con las válvulas en `av` y `semilunar`.
 * Sale cuando empieza la eyección: llena la aurícula con la válvula AV cerrada, pasa al ventrículo
 * cuando se abre y espera allí a que se abra la semilunar.
 */
export function tanda(s: number, av: number, semilunar: number): [number, number] {
  const claves: [number, number, number][] = [
    [0, 0, 0], [S.abreAV, 0, av], [CICLO, av * 0.6, (av + semilunar) / 2], [CICLO + S.auricular, av, semilunar],
    [CICLO + S.abreSemilunar, av, semilunar], [CICLO + S.cierraSemilunar, semilunar, semilunar + (1 - semilunar) * 0.7], [VIAJE + S.abreSemilunar, 1, 1],
  ].map(([t, a, b], i) => [i ? t - S.abreSemilunar : 0, a, b]);
  const i = Math.max(1, claves.findIndex(([t]) => s <= t)); const [t0, a0, b0] = claves[i - 1]; const [t1, a1, b1] = claves[i];
  const k = Math.min(1, (s - t0) / (t1 - t0));
  return [a0 + (a1 - a0) * k, b0 + (b1 - b0) * k];
}
/** Desfase entre el reloj del ciclo y el viaje de una tanda. */
export const SALIDA = S.abreSemilunar;

/**
 * La base baja 14 mm hacia la punta, que casi no se mueve: es la excursión media del anillo aórtico y del
 * mitral anterior en 209 adultos sanos (Ochs et al., 2017). El modelo mide 190 mm en 2 unidades.
 * Lo que se estrecha a lo ancho es un ajuste de aspecto, no una medida.
 */
const BAJA = 14 / 95; const ESTRECHA = 0.05; const AURICULA = 0.04;

export type Campo = { base: T.Vector3; eje: T.Vector3; largo: number };

/**
 * Un solo movimiento para todo el corazón, que depende del lugar y no de la pieza: por eso las coronarias,
 * las venas y los papilares van pegados al músculo. La misma cuenta está en GLSL y en `mover`.
 */
export const LATIDO_GLSL = `
  uniform vec4 uMarco; uniform vec3 uBase; uniform vec4 uEje; uniform vec2 uLatido;
  vec3 latir(vec3 x) {
    vec3 r = x - uBase; float a = dot(r, uEje.xyz); float h = a / uEje.w; vec3 ancho = r - uEje.xyz * a;
    float baja = smoothstep(-0.7, 0.0, h) * (1.0 - smoothstep(0.0, 1.0, h));
    float ventriculo = smoothstep(-0.1, 0.25, h);
    float auricula = smoothstep(-0.9, -0.5, h) * (1.0 - smoothstep(-0.15, 0.05, h));
    return uEje.xyz * (uLatido.x * baja * ${BAJA.toFixed(4)}) - ancho * (uLatido.x * ventriculo * ${ESTRECHA.toFixed(3)} + uLatido.y * auricula * ${AURICULA.toFixed(3)});
  }`;

export function mover(p: T.Vector3, { base, eje, largo }: Campo, ventricular: number, auricular: number) {
  const r = p.clone().sub(base); const a = r.dot(eje); const h = a / largo; r.addScaledVector(eje, -a);
  const paso = T.MathUtils.smoothstep;
  const baja = paso(h, -0.7, 0) * (1 - paso(h, 0, 1));
  return p.addScaledVector(eje, ventricular * baja * BAJA)
    .addScaledVector(r, -(ventricular * paso(h, -0.1, 0.25) * ESTRECHA + auricular * paso(h, -0.9, -0.5) * (1 - paso(h, -0.15, 0.05)) * AURICULA));
}
