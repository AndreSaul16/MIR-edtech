import { gsap } from 'gsap';
import * as T from 'three';
import { cargarGLB, Visor } from './visor';

export const CAPAS = [
  { id: 'huesos', nombre: 'Huesos', color: '#e8dcc0', rugosidad: 0.6 },
  { id: 'musculos', nombre: 'Músculos', color: '#b04a3e', rugosidad: 0.48 },
  { id: 'visceras', nombre: 'Vísceras', color: '#c98a6b', rugosidad: 0.42 },
  { id: 'arterias', nombre: 'Arterias', color: '#e2412f', rugosidad: 0.34 },
  { id: 'venas', nombre: 'Venas', color: '#4b7bc4', rugosidad: 0.4 },
  { id: 'nervioso', nombre: 'Nervioso', color: '#e9c46a', rugosidad: 0.55 },
] as const;
export type Capa = (typeof CAPAS)[number]['id'];

type Pieza = { id: string; nombre: string; capa: Capa; caja: T.Box3; lote: T.BatchedMesh; instancia: number; base: T.Matrix4; color: T.Color };

/** Oscurece los huecos con la sombra de su propia capa; con la pieza aislada se apaga, porque sus vecinas no están. */
function tejido(roughness: number, uSombra: { value: number }) {
  const m = new T.MeshStandardMaterial({ color: '#ffffff', roughness, side: T.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSombra = uSombra;
    shader.vertexShader = `attribute float _sombra;\nvarying float vSombra;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSombra = _sombra;');
    shader.fragmentShader = `uniform float uSombra;\nvarying float vSombra;\n${shader.fragmentShader}`.replace('#include <opaque_fragment>', `
      outgoingLight *= mix(vec3(1.0), 0.3 + 0.4 * diffuseColor.rgb, (1.0 - vSombra) * uSombra);
      #include <opaque_fragment>`);
  };
  return m;
}

/** Cuerpo completo: cada capa es un BatchedMesh, así cientos de piezas cuestan pocas llamadas de dibujo. */
export class VisorCuerpo extends Visor {
  readonly piezas = new Map<string, Pieza>();
  private readonly lotes = new Map<Capa, T.BatchedMesh>();
  private capas = new Set<Capa>(['huesos']);
  private elegida?: Pieza;
  private aislada = false;
  private readonly uSombra = { value: 1 };

  async cargar(url = '/organos/cuerpo.glb') {
    const { scene } = await cargarGLB(url);
    scene.updateMatrixWorld(true);
    const porCapa = new Map<Capa, T.Mesh[]>();
    scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const datos = (o.userData.capa ? o.userData : o.parent?.userData) as { capa: Capa; nombre: string };
      o.userData = datos; porCapa.set(datos.capa, [...porCapa.get(datos.capa) ?? [], o]);
    });
    const azar = (n: string) => [...n].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 1000 / 1000;
    for (const { id: capa, color, rugosidad } of CAPAS) {
      const mallas = porCapa.get(capa) ?? [];
      const vertices = mallas.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
      const indices = mallas.reduce((n, m) => n + m.geometry.index!.count, 0);
      const lote = new T.BatchedMesh(mallas.length, vertices, indices, tejido(rugosidad, this.uSombra));
      lote.sortObjects = false; lote.visible = this.capas.has(capa); lote.name = capa;
      for (const m of mallas) {
        const instancia = lote.addInstance(lote.addGeometry(m.geometry));
        lote.setMatrixAt(instancia, m.matrixWorld);
        // Un matiz distinto por pieza: sin él, los músculos vecinos se funden en una mancha.
        const tono = new T.Color(color).offsetHSL((azar(m.userData.nombre) - 0.5) * 0.02, 0, (azar(`${m.userData.nombre}l`) - 0.5) * 0.13);
        lote.setColorAt(instancia, tono);
        const pieza: Pieza = { id: `${capa}:${instancia}`, nombre: m.userData.nombre, capa, caja: new T.Box3().setFromObject(m), lote, instancia, base: m.matrixWorld.clone(), color: tono };
        this.piezas.set(pieza.id, pieza); m.geometry.dispose();
      }
      this.lotes.set(capa, lote); this.scene.add(lote);
    }
    this.camera.position.set(-3, 1.4, 5); this.controls.target.set(0, 0.85, 0);
    this.verTodo();
  }

  verTodo(az = 18) {
    this.encuadrarCajas([...this.piezas.values()].filter((p) => p.capa === 'huesos').map((p) => p.caja), { az, el: 4 });
  }

  mostrarCapas(capas: Capa[]) {
    this.capas = new Set(capas); this.refrescar();
  }

  private refrescar() {
    this.uSombra.value = this.aislada ? 0 : 1;
    for (const [capa, lote] of this.lotes) lote.visible = this.aislada ? this.elegida?.capa === capa : this.capas.has(capa) || this.elegida?.capa === capa;
    for (const p of this.piezas.values()) p.lote.setVisibleAt(p.instancia, this.aislada ? p === this.elegida : this.capas.has(p.capa) || p === this.elegida);
    this.invalidar();
  }

  elegir(id: string | null, { volar = false, aislar = false } = {}) {
    if (this.elegida) this.elegida.lote.setColorAt(this.elegida.instancia, this.elegida.color);
    const p = id ? this.piezas.get(id) : undefined;
    this.elegida = p; this.aislada = !!p && aislar; this.refrescar();
    if (!p) return;
    const brillo = { k: this.dur ? 0 : 1 }; const c = new T.Color(); const acento = new T.Color('#6fe3b4');
    gsap.to(brillo, { k: 1, duration: 0.35 * this.dur, ease: 'power2.out', onUpdate: () => { if (this.elegida === p) { p.lote.setColorAt(p.instancia, c.copy(p.color).lerp(acento, brillo.k)); this.invalidar(); } } });
    if (!this.dur) p.lote.setColorAt(p.instancia, acento);
    if (volar || aislar) {
      const centro = p.caja.getCenter(new T.Vector3());
      const atras = centro.z < -0.03 ? 180 : 0;
      this.encuadrarCajas([p.caja], { az: atras + Math.sign(centro.x || 1) * (atras ? -24 : 24), el: 6, zoom: aislar ? 0.9 : 0.45 });
    }
  }

  protected pieza(x: number, y: number) {
    const rayo = this.rayo(x, y);
    const visibles = [...this.lotes.values()].filter((l) => l.visible);
    const toque = rayo.intersectObjects(visibles, false)[0];
    return toque ? `${toque.object.name}:${toque.batchId}` : null;
  }
}
