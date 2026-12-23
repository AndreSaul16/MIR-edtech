/**
 * Contornos abiertos de una malla. Para pintar maciza la cara de un corte, la pieza tiene que
 * encerrar un volumen: con un hueco, la GPU no sabe qué es dentro y qué es fuera.
 */
export function contornos({ positions, indices }) {
  const unico = new Map(); const primero = new Uint32Array(positions.length / 3);
  for (let i = 0; i < primero.length; i++) {
    const clave = [0, 1, 2].map((e) => Math.round(positions[i * 3 + e] * 2e6)).join();
    if (!unico.has(clave)) unico.set(clave, i);
    primero[i] = unico.get(clave);
  }
  const lados = new Map();
  for (let i = 0; i < indices.length; i += 3) for (let k = 0; k < 3; k++) {
    const p = primero[indices[i + k]]; const q = primero[indices[i + (k + 1) % 3]]; const clave = p < q ? `${p},${q}` : `${q},${p}`;
    // Dos caras vecinas bien orientadas recorren su lado en sentidos opuestos y se anulan.
    const lado = lados.get(clave) ?? { p, q, saldo: 0 }; lado.saldo += p === lado.p ? 1 : -1; lados.set(clave, lado);
  }
  const siguiente = new Map();
  for (const { p, q, saldo } of lados.values()) if (saldo) siguiente.set(...(saldo > 0 ? [q, p] : [p, q]));
  const lista = [];
  while (siguiente.size) {
    const contorno = []; let i = siguiente.keys().next().value;
    while (siguiente.has(i)) { contorno.push(i); const j = siguiente.get(i); siguiente.delete(i); i = j; }
    lista.push(contorno);
  }
  return lista;
}

/** Volumen que encierra una malla sin huecos. */
export function volumen({ positions: p, indices }) {
  let v = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    v += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
  }
  return v;
}

/** Cierra cada contorno con un abanico. Vértices propios: así el borde no cambia de normal. */
export function tapar(malla) {
  const positions = [...malla.positions]; const indices = [...malla.indices];
  for (const contorno of contornos(malla)) {
    const base = positions.length / 3; const centro = [0, 0, 0];
    for (const i of contorno) for (let e = 0; e < 3; e++) { positions.push(malla.positions[i * 3 + e]); centro[e] += malla.positions[i * 3 + e] / contorno.length; }
    positions.push(...centro);
    contorno.forEach((_, i) => indices.push(base + i, base + (i + 1) % contorno.length, base + contorno.length));
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}
