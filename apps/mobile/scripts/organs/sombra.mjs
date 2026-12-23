/**
 * Sombra de contacto por vértice (oclusión ambiental), calculada sobre la propia malla.
 * Desde cada vértice se lanzan rayos hacia fuera: cuantos más chocan cerca, más oscuro.
 * Dos valores: con el órgano montado y con la pieza sola, para que al separar o atenuar
 * las vecinas no quede la sombra de algo que ya no está.
 */
const HOJA = 4;

/** Árbol de cajas sobre los triángulos: sin él, son millones de rayos contra todos los triángulos. */
function arbol(partes) {
  const total = partes.reduce((n, p) => n + p.indices.length / 3, 0);
  const tri = new Float32Array(total * 9); const parte = new Uint16Array(total); let t = 0;
  partes.forEach(({ positions, indices }, k) => {
    for (let i = 0; i < indices.length; i += 3, t++) {
      parte[t] = k;
      for (let j = 0; j < 3; j++) for (let e = 0; e < 3; e++) tri[t * 9 + j * 3 + e] = positions[indices[i + j] * 3 + e];
    }
  });
  const orden = Uint32Array.from({ length: total }, (_, i) => i);
  const centro = (i, e) => tri[i * 9 + e] + tri[i * 9 + 3 + e] + tri[i * 9 + 6 + e];
  const cajas = []; const nodos = [];
  const crear = (desde, hasta) => {
    const id = nodos.length / 2; const caja = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = desde; i < hasta; i++) for (let v = 0; v < 9; v++) {
      const x = tri[orden[i] * 9 + v]; const e = v % 3;
      if (x < caja[e]) caja[e] = x; if (x > caja[e + 3]) caja[e + 3] = x;
    }
    cajas.push(...caja); nodos.push(0, 0);
    if (hasta - desde <= HOJA) { nodos[id * 2] = desde; nodos[id * 2 + 1] = hasta - desde; return id; }
    const lados = [0, 1, 2].map((e) => caja[e + 3] - caja[e]); const eje = lados.indexOf(Math.max(...lados));
    orden.subarray(desde, hasta).sort((a, b) => centro(a, eje) - centro(b, eje));
    const medio = (desde + hasta) >> 1;
    crear(desde, medio);
    nodos[id * 2] = crear(medio, hasta); // el hijo izquierdo es siempre el nodo siguiente
    return id;
  };
  crear(0, total);
  return { tri, parte, orden, cajas: Float32Array.from(cajas), nodos: Uint32Array.from(nodos) };
}

/** Distancia al primer choque con cualquier pieza y con la propia. */
function lanzar({ tri, parte, orden, cajas, nodos }, o, d, propia, radio, pila, salida) {
  let cualquiera = radio; let suya = radio; let n = 1; pila[0] = 0;
  while (n) {
    const id = pila[--n]; let cerca = 0; let lejos = suya;
    for (let e = 0; e < 3; e++) {
      const inv = 1 / (d[e] || 1e-12); const a = (cajas[id * 6 + e] - o[e]) * inv; const b = (cajas[id * 6 + 3 + e] - o[e]) * inv;
      cerca = Math.max(cerca, Math.min(a, b)); lejos = Math.min(lejos, Math.max(a, b));
    }
    if (cerca > lejos) continue;
    const cuantos = nodos[id * 2 + 1];
    if (!cuantos) { pila[n++] = id + 1; pila[n++] = nodos[id * 2]; continue; }
    for (let i = nodos[id * 2]; i < nodos[id * 2] + cuantos; i++) {
      const k = orden[i]; const p = k * 9;
      const ax = tri[p]; const ay = tri[p + 1]; const az = tri[p + 2];
      const ux = tri[p + 3] - ax; const uy = tri[p + 4] - ay; const uz = tri[p + 5] - az;
      const vx = tri[p + 6] - ax; const vy = tri[p + 7] - ay; const vz = tri[p + 8] - az;
      const hx = d[1] * vz - d[2] * vy; const hy = d[2] * vx - d[0] * vz; const hz = d[0] * vy - d[1] * vx;
      const det = ux * hx + uy * hy + uz * hz; if (Math.abs(det) < 1e-14) continue;
      const sx = o[0] - ax; const sy = o[1] - ay; const sz = o[2] - az;
      const u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue;
      const qx = sy * uz - sz * uy; const qy = sz * ux - sx * uz; const qz = sx * uy - sy * ux;
      const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < 0 || u + v > 1) continue;
      const t = (vx * qx + vy * qy + vz * qz) / det; if (t <= 0) continue;
      if (t < cualquiera) cualquiera = t;
      if (parte[k] === propia && t < suya) suya = t;
    }
  }
  salida[0] = cualquiera; salida[1] = suya;
}

/** Direcciones de la semiesfera repartidas por igual (Hammersley), más densas hacia la normal. */
function semiesfera(n) {
  return Array.from({ length: n }, (_, i) => {
    let bits = i; let inverso = 0; let base = 0.5;
    while (bits) { if (bits & 1) inverso += base; bits >>= 1; base /= 2; }
    const giro = 2 * Math.PI * inverso; const r = Math.sqrt((i + 0.5) / n);
    return [r * Math.cos(giro), r * Math.sin(giro), Math.sqrt(1 - r * r)];
  });
}

/**
 * Bytes [montado, sola] por vértice; 255 = despejado. `partes`: posiciones con el órgano a radio 1
 * (si no, ajusta `radio` y `salto`), normales e índices. El radio acota la búsqueda: sin él, el interior de una cavidad saldría negro.
 */
export function sombras(partes, { radio = 0.3, rayos = 64, salto = 0.003 } = {}) {
  const a = arbol(partes); const dirs = semiesfera(rayos); const pila = new Uint32Array(256); const choque = [0, 0];
  return partes.map(({ positions, normals, indices }, propia) => {
    const n = positions.length / 3; const luz = new Float32Array(n * 2); const o = [0, 0, 0]; const d = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const [x, y, z] = normals.subarray(i * 3, i * 3 + 3);
      // Base ortonormal alrededor de la normal (Duff et al., 2017).
      const s = z >= 0 ? 1 : -1; const k = -1 / (s + z); const b = x * y * k;
      const u = [1 + s * x * x * k, s * b, -s * x]; const v = [b, s + y * y * k, -y];
      for (let e = 0; e < 3; e++) o[e] = positions[i * 3 + e] + normals[i * 3 + e] * salto;
      for (const [p, q, w] of dirs) {
        d[0] = u[0] * p + v[0] * q + x * w; d[1] = u[1] * p + v[1] * q + y * w; d[2] = u[2] * p + v[2] * q + z * w;
        lanzar(a, o, d, propia, radio, pila, choque);
        luz[i * 2] += choque[0] / radio / rayos; luz[i * 2 + 1] += choque[1] / radio / rayos;
      }
    }
    // Una pasada de suavizado con los vecinos: quita el grano de los rayos.
    const suma = new Float32Array(n * 2); const vecinos = new Uint16Array(n);
    for (let i = 0; i < indices.length; i++) {
      const p = indices[i]; const q = indices[i % 3 === 2 ? i - 2 : i + 1];
      for (const c of [0, 1]) { suma[p * 2 + c] += luz[q * 2 + c]; suma[q * 2 + c] += luz[p * 2 + c]; }
      vecinos[p]++; vecinos[q]++;
    }
    return Uint8Array.from(luz, (l, i) => Math.round(255 * Math.min(1, vecinos[i >> 1] ? (l + suma[i] / vecinos[i >> 1]) / 2 : l)));
  });
}
