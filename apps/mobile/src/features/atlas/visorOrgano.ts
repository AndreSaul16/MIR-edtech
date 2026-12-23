import { gsap } from 'gsap';
import * as T from 'three';
import { cargarGLB, Visor } from './visor';
import type { Escena, Organo, Ruta, Tramo, Vec3 } from './types';

type Parte = {
  id: string; pivote: T.Group; malla: T.Mesh; material: T.MeshStandardMaterial;
  centro: T.Vector3; dir: T.Vector3; caja: T.Box3; ancla: T.Vector3; holgura: number;
  /** Valores animados por GSAP. */
  s: { opacidad: number; fantasma: number; brillo: number; escala: number };
  uniforms: { uFantasma: { value: number }; uCorte: { value: number } };
};

export type Etiqueta = { id: string; x: number; y: number };

const ACENTO = new T.Color('#ffd27a');
const CAMARAS = { auriculas: ['auricula_derecha', 'auricula_izquierda'], ventriculos: ['ventriculo_derecho', 'ventriculo_izquierdo', 'tabique_interventricular'] };

/** Tejido con borde luminoso: en modo fantasma solo queda la silueta, como en una radiografía. */
function tejido(color: string, uniforms: Parte['uniforms'], plano: T.Plane) {
  const m = new T.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0, side: T.DoubleSide, clippingPlanes: [plano], emissive: ACENTO, emissiveIntensity: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = `uniform float uFantasma;\nuniform float uCorte;\n${shader.fragmentShader}`.replace('#include <opaque_fragment>', `
      float borde = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
      outgoingLight += diffuse * borde * 0.35;
      // Al cortar, el interior se pinta plano: parece la cara de un corte y no una cáscara hueca.
      if (!gl_FrontFacing) outgoingLight = mix(outgoingLight, diffuse * 0.72 + totalEmissiveRadiance, uCorte);
      outgoingLight = mix(outgoingLight, mix(diffuse, vec3(0.75, 0.9, 0.85), 0.55) * (0.35 + borde), uFantasma);
      diffuseColor.a *= mix(1.0, 0.12 + borde * 1.5, uFantasma);
      #include <opaque_fragment>`);
  };
  return m;
}

/** Vértice de la propia malla donde apoyar la etiqueta, en coordenadas del pivote. */
function puntoDeAncla(malla: T.Mesh, hacia?: Vec3) {
  malla.updateMatrix(); const pos = malla.geometry.attributes.position; const v = new T.Vector3();
  const media = new T.Vector3(); const dir = hacia && new T.Vector3(...hacia).normalize();
  for (let i = 0; i < pos.count; i++) media.add(v.fromBufferAttribute(pos, i));
  media.divideScalar(pos.count).applyMatrix4(malla.matrix);
  let mejor = Infinity; const elegido = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(malla.matrix);
    const coste = dir ? -v.dot(dir) : v.distanceToSquared(media);
    if (coste < mejor) { mejor = coste; elegido.copy(v); }
  }
  return elegido;
}

export class VisorOrgano extends Visor {
  private readonly partes = new Map<string, Parte>();
  private readonly raiz = new T.Group();
  private readonly plano = new T.Plane(new T.Vector3(0, 0, -1), 10);
  private readonly uCorte = { value: 0 };
  private readonly est = { separar: 0, corte: 0 };
  private latido?: gsap.core.Timeline;
  private flujos: { malla: T.InstancedMesh; tween: gsap.core.Tween }[] = [];
  private escena: Escena = {};
  private etiquetadas: string[] = [];
  private readonly anclas = new Map<string, T.Vector3 | undefined>();

  constructor(host: HTMLElement, private readonly organo: Organo, onTap: (id: string | null, x: number, y: number) => void) {
    super(host, onTap);
    this.scene.add(this.raiz);
    this.plano.normal.set(...organo.corte.normal).normalize();
  }

  async cargar(url = `/organos/${this.organo.id}.glb`) {
    const { scene } = await cargarGLB(url);
    scene.updateMatrixWorld(true);
    for (const e of this.organo.estructuras) {
      const malla = scene.getObjectByName(e.id);
      if (!(malla instanceof T.Mesh)) throw new Error(`Falta la estructura ${e.id}`);
      const caja = new T.Box3().setFromObject(malla); const centro = caja.getCenter(new T.Vector3());
      const uniforms = { uFantasma: { value: 0 }, uCorte: this.uCorte };
      const material = tejido(e.color, uniforms, this.plano);
      (malla.material as T.Material).dispose(); malla.material = material;
      const pivote = new T.Group(); pivote.position.copy(centro); pivote.userData.centro = centro; this.raiz.add(pivote); pivote.attach(malla);
      this.partes.set(e.id, {
        id: e.id, pivote, malla, material, centro, caja, ancla: puntoDeAncla(malla, e.ancla), holgura: e.holgura ?? 1,
        dir: e.dir ? new T.Vector3(...e.dir) : centro.clone().multiplyScalar(1.1), uniforms,
        s: { opacidad: 1, fantasma: 0, brillo: 0, escala: 1 },
      });
    }
    this.colocar();
    const { az, el } = this.organo.vista;
    this.camera.position.setFromSphericalCoords(9, T.MathUtils.degToRad(90 - el), T.MathUtils.degToRad(az - 70));
    this.aplicar({});
  }

  private colocar = () => {
    const { desde, hasta } = this.organo.corte;
    this.uCorte.value = Math.min(1, this.est.corte * 8);
    this.plano.constant = this.est.corte < 0.001 ? 10 : T.MathUtils.lerp(desde, hasta, this.est.corte);
    for (const p of this.partes.values()) {
      p.pivote.position.copy(p.centro).addScaledVector(p.dir, this.est.separar);
      p.pivote.scale.setScalar(p.s.escala * p.holgura);
    }
    this.invalidar();
  };

  private pintar = (p: Parte) => {
    const { opacidad, fantasma, brillo } = p.s;
    const transparente = opacidad < 0.995 || fantasma > 0.005;
    if (p.material.transparent !== transparente) { p.material.transparent = transparente; p.material.depthWrite = !transparente; p.material.side = transparente ? T.FrontSide : T.DoubleSide; p.material.needsUpdate = true; }
    p.material.opacity = opacidad; p.uniforms.uFantasma.value = fantasma; p.material.emissiveIntensity = brillo;
    p.pivote.visible = opacidad > 0.01;
    p.malla.renderOrder = fantasma > 0.5 ? 2 : 0;
    this.invalidar();
  };

  /** Lleva la escena a un estado. Interrumpible: siempre parte de lo que se ve ahora. */
  aplicar(e: Escena, { dur = 1, camara = true } = {}) {
    this.escena = e;
    const resaltar = new Set(e.resaltar); const ocultar = new Set(e.ocultar); const d = dur * this.dur;
    for (const p of this.partes.values()) {
      const suyo = resaltar.has(p.id); const resto = resaltar.size && !suyo ? e.resto ?? 'fantasma' : 'normal';
      const destino = ocultar.has(p.id) && !suyo ? { opacidad: 0, fantasma: 1 } : resto === 'oculto' ? { opacidad: 0, fantasma: 1 } : resto === 'fantasma' ? { opacidad: this.organo.fantasma ?? 0.45, fantasma: 1 } : { opacidad: 1, fantasma: 0 };
      gsap.to(p.s, { ...destino, duration: 0.7 * d, ease: 'power2.out', overwrite: 'auto', onUpdate: this.pintar, onUpdateParams: [p] });
      gsap.killTweensOf(p.s, 'brillo');
      if (suyo && e.resto !== 'normal') gsap.fromTo(p.s, { brillo: d ? 0.55 : 0.08 }, { brillo: 0.08, duration: 1.4 * d, ease: 'power2.out', onUpdate: this.pintar, onUpdateParams: [p] });
      else gsap.to(p.s, { brillo: 0, duration: 0.3 * d, onUpdate: this.pintar, onUpdateParams: [p] });
    }
    gsap.to(this.est, { separar: e.separar ?? 0, corte: e.corte ?? 0, duration: 1.2 * d, ease: 'power3.inOut', overwrite: true, onUpdate: this.colocar });
    this.etiquetadas = e.resto === 'normal' ? [] : e.resaltar ?? [];
    if (camara) this.encuadrar(e);
    this.latir(!!e.latido);
    this.fluir(e.rutas ?? []);
  }

  private encuadrar(e: Escena, dur?: number) {
    const v = e.vista ?? this.organo.vista; const sep = e.separar ?? 0; const ocultas = new Set(e.ocultar);
    const cajas = [...this.partes.values()].filter((p) => v.foco ? v.foco.includes(p.id) : !ocultas.has(p.id))
      .map((p) => p.caja.clone().translate(p.dir.clone().multiplyScalar(sep)));
    this.encuadrarCajas(cajas, { ...v, dur });
  }

  /** Despiece y corte en directo desde los controles deslizantes. */
  ajustar(cambio: { separar?: number; corte?: number }) {
    gsap.to(this.est, { ...cambio, duration: 0.25 * this.dur, ease: 'power2.out', overwrite: 'auto', onUpdate: this.colocar });
    // Se reencuadra al separar, salvo que la persona ya haya movido la cámara.
    if (cambio.separar !== undefined && this.ultimo) { this.escena = { ...this.escena, separar: cambio.separar }; this.encuadrar(this.escena, 0.3); }
  }

  /** Respuesta visual del reto. */
  destello(id: string, bien: boolean) {
    const p = this.partes.get(id); if (!p) return;
    p.material.emissive.set(bien ? '#5dffa9' : '#ff5a4d');
    gsap.fromTo(p.s, { brillo: 0.9 }, { brillo: 0, duration: 0.9, ease: 'power2.out', onUpdate: this.pintar, onUpdateParams: [p], onComplete: () => { p.material.emissive.copy(ACENTO); } });
    if (this.dur) gsap.fromTo(p.s, { escala: 1.12 }, { escala: 1, duration: 0.7, ease: 'elastic.out(1, 0.5)', onUpdate: this.colocar });
  }

  /** Sístole auricular y después ventricular, a unos 65 lpm. */
  private latir(si: boolean) {
    const mover = (ids: string[], escala: number) => ids.flatMap((id) => { const p = this.partes.get(id); return p ? [p.s] : []; }).map((s) => [s, escala] as const);
    if (!si || !this.dur) {
      if (this.latido) { this.latido.kill(); this.latido = undefined; for (const p of this.partes.values()) p.s.escala = 1; this.colocar(); }
      return;
    }
    if (this.latido) return;
    const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.32, onUpdate: this.colocar });
    for (const [s, k] of mover(CAMARAS.auriculas, 0.93)) tl.to(s, { escala: k, duration: 0.12, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0);
    for (const [s, k] of mover(CAMARAS.ventriculos, 0.93)) tl.to(s, { escala: k, duration: 0.17, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0.17);
    this.latido = tl;
  }

  private puntosDe(p: string | Vec3 | Tramo): T.Vector3[] {
    if (typeof p === 'string') return [this.partes.get(p)!.centro.clone()];
    if (Array.isArray(p)) return [new T.Vector3(...p)];
    // Línea central: media de los vértices por rodajas de altura.
    const { malla, caja, pivote } = this.partes.get(p.tramo)!; const N = 7;
    const suma = Array.from({ length: N }, () => ({ v: new T.Vector3(), n: 0 })); const v = new T.Vector3();
    malla.updateMatrix(); const pos = malla.geometry.attributes.position; const alto = caja.max.y - caja.min.y;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(malla.matrix).add(pivote.userData.centro as T.Vector3);
      const r = suma[Math.min(N - 1, Math.max(0, Math.floor((v.y - caja.min.y) / alto * N)))]; r.v.add(v); r.n++;
    }
    const linea = suma.filter((r) => r.n).map((r) => r.v.divideScalar(r.n));
    return p.sentido === 'sube' ? linea : linea.reverse();
  }

  private fluir(rutas: Ruta[]) {
    for (const f of this.flujos) { f.tween.kill(); this.raiz.remove(f.malla); f.malla.geometry.dispose(); (f.malla.material as T.Material).dispose(); f.malla.dispose(); }
    this.flujos = rutas.map(({ color, puntos }) => {
      const curva = new T.CatmullRomCurve3(puntos.flatMap((p) => this.puntosDe(p)), false, 'centripetal');
      const n = Math.round(Math.max(14, curva.getLength() * 16));
      const malla = new T.InstancedMesh(new T.SphereGeometry(0.026, 10, 8), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false }), n);
      malla.renderOrder = 5; malla.frustumCulled = false; this.raiz.add(malla);
      const m = new T.Matrix4(); const p = new T.Vector3(); const fase = { t: 0 };
      const dibujar = () => {
        for (let i = 0; i < n; i++) {
          const u = (i / n + fase.t) % 1; curva.getPointAt(u, p);
          const k = Math.min(1, Math.sin(Math.PI * u) * 4) * (0.75 + 0.35 * Math.sin(i * 2.4));
          malla.setMatrixAt(i, m.makeScale(k, k, k).setPosition(p));
        }
        malla.instanceMatrix.needsUpdate = true; this.invalidar();
      };
      dibujar();
      const tween = gsap.to(fase, { t: 1, duration: this.dur ? curva.getLength() * 2.4 : 0.001, ease: 'none', repeat: this.dur ? -1 : 0, onUpdate: dibujar });
      return { malla, tween };
    });
  }

  /** Dónde poner las etiquetas de lo resaltado, en píxeles. */
  etiquetas(): Etiqueta[] {
    return this.etiquetadas.flatMap((id) => {
      const p = this.partes.get(id); if (!p) return [];
      let punto: T.Vector3 | undefined = p.pivote.localToWorld(p.ancla.clone());
      if (this.plano.distanceToPoint(punto) < 0) punto = gsap.isTweening(this.est) ? undefined : this.anclaTrasElCorte(p, punto);
      return punto ? [{ id, ...this.proyectar(punto) }] : [];
    });
  }

  /** Si el corte se lleva el punto de la etiqueta, el vértice más cercano que queda a la vista. */
  private anclaTrasElCorte(p: Parte, desde: T.Vector3) {
    const clave = `${p.id}|${this.plano.constant.toFixed(3)}|${this.est.separar.toFixed(2)}`;
    if (this.anclas.has(clave)) return this.anclas.get(clave);
    const pos = p.malla.geometry.attributes.position; const v = new T.Vector3(); let mejor = Infinity; let elegido: T.Vector3 | undefined;
    for (let i = 0; i < pos.count; i++) {
      p.malla.localToWorld(v.fromBufferAttribute(pos, i));
      const d = v.distanceToSquared(desde);
      if (d < mejor && this.plano.distanceToPoint(v) > 0) { mejor = d; elegido = v.clone(); }
    }
    this.anclas.set(clave, elegido); return elegido;
  }

  /** Con el dedo no se acierta a una arteria de 2 mm: se prueba también alrededor del toque. */
  protected pieza(x: number, y: number) {
    const solidas = [...this.partes.values()].filter((p) => p.pivote.visible && p.s.fantasma < 0.5);
    const mallas = (solidas.length ? solidas : [...this.partes.values()].filter((p) => p.pivote.visible)).map((p) => p.malla);
    const primera = (dx: number, dy: number) => this.rayo(x + dx, y + dy).intersectObjects(mallas, false).find((h) => this.plano.distanceToPoint(h.point) >= 0)?.object.name;
    const centro = primera(0, 0);
    if (centro) return centro;
    for (const [dx, dy] of [[12, 0], [-12, 0], [0, 12], [0, -12]]) { const id = primera(dx, dy); if (id) return id; }
    return null;
  }

  /** Lo que hay bajo el dedo y cerca, para aceptar en el reto una estructura pequeña. */
  cerca(x: number, y: number, id: string) {
    return [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14], [10, 10], [-10, 10], [10, -10], [-10, -10]].some(([dx, dy]) => this.pieza(x + dx, y + dy) === id);
  }

  override destruir() {
    this.latido?.kill(); this.fluir([]);
    gsap.killTweensOf(this.est); for (const p of this.partes.values()) gsap.killTweensOf(p.s);
    super.destruir();
  }
}
