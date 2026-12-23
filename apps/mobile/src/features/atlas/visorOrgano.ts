import { gsap } from 'gsap';
import * as T from 'three';
import { CICLO, fases, LATIDO_GLSL, mover, SALIDA, tanda, VIAJE, type Campo } from './latido';
import { cargarGLB, Visor } from './visor';
import type { Escena, Organo, Ruta, Tramo, Vec3 } from './types';

type Parte = {
  id: string; pivote: T.Group; malla: T.Mesh; material: T.MeshStandardMaterial;
  centro: T.Vector3; dir: T.Vector3; caja: T.Box3; ancla: T.Vector3; holgura: number; interior: boolean;
  /** Valores animados por GSAP. */
  s: { opacidad: number; fantasma: number; brillo: number; escala: number; suelta: number };
  uniforms: { uFantasma: { value: number }; uCorte: { value: number }; uSuelta: { value: number }; uFino: { value: number }; uMarco: { value: T.Vector4 } } & Compartidos;
  /** Solo profundidad: deja ver una única capa de fantasma. */
  previa: T.Mesh;
  /** Cara maciza del corte: dos pasadas que marcan dónde hay tejido y el plano que lo rellena. */
  tapa?: T.Mesh[];
  /** Caras que se dibujan cuando es opaca. */
  lado: T.Side;
};

type Compartidos = { uBase: { value: T.Vector3 }; uEje: { value: T.Vector4 }; uLatido: { value: T.Vector2 } };

export type Etiqueta = { id: string; x: number; y: number };

const ACENTO = new T.Color('#ffd27a');

/** Rugosidad (menos = más húmedo) y cuánto deja pasar la luz lo fino. Son ajustes de aspecto, no medidas. */
const TEJIDOS = {
  musculo: { rugosidad: 0.48, fino: 0 }, valvula: { rugosidad: 0.62, fino: 0.3 },
  arteria: { rugosidad: 0.34, fino: 0 }, vena: { rugosidad: 0.4, fino: 0.1 },
  viscera: { rugosidad: 0.42, fino: 0 }, nervioso: { rugosidad: 0.55, fino: 0 },
  conjuntivo: { rugosidad: 0.6, fino: 0.1 }, cartilago: { rugosidad: 0.45, fino: 0 }, lente: { rugosidad: 0.15, fino: 0.15 },
};

/** Mueve los vértices con el latido. Lo comparten el tejido y su pasada de profundidad: si no, no coincidirían. */
const conLatido = (vertex: string) => `#ifdef CON_LATIDO\n${LATIDO_GLSL}\n#endif\n${vertex}`.replace('#include <begin_vertex>', `
  #include <begin_vertex>
  #ifdef CON_LATIDO
    transformed += latir(transformed * uMarco.w + uMarco.xyz) / uMarco.w;
  #endif`);

function profundidad(uniforms: Parte['uniforms'], planos: T.Plane[], defines: Record<string, string>) {
  const m = new T.MeshBasicMaterial({ colorWrite: false, transparent: true, clippingPlanes: planos, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  m.defines = { ...defines };
  m.onBeforeCompile = (shader) => { Object.assign(shader.uniforms, uniforms); shader.vertexShader = conLatido(shader.vertexShader); };
  return m;
}

/** Marca en la plantilla los píxeles donde el plano atraviesa tejido: suma las caras de salida y resta las de entrada. */
function marca(side: T.Side, op: T.StencilOp, uniforms: Parte['uniforms'], planos: T.Plane[], defines: Record<string, string>) {
  const m = profundidad(uniforms, planos, defines);
  m.setValues({
    side, transparent: false, polygonOffset: false, depthWrite: false, depthTest: false,
    stencilWrite: true, stencilFunc: T.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op,
  });
  return m;
}

/** Tejido con borde luminoso: en modo fantasma solo queda la silueta, como en una radiografía. */
function tejido(color: string, rugosidad: number, uniforms: Parte['uniforms'], planos: T.Plane[], defines: Record<string, string>) {
  const m = new T.MeshStandardMaterial({ color, roughness: rugosidad, metalness: 0, side: T.DoubleSide, clippingPlanes: planos, emissive: ACENTO, emissiveIntensity: 0 });
  Object.assign(m.defines!, defines);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `attribute vec2 _sombra;\nvarying vec2 vSombra;\n${conLatido(shader.vertexShader)}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSombra = _sombra;');
    shader.fragmentShader = `uniform float uFantasma;\nuniform float uCorte;\nuniform float uSuelta;\nuniform float uFino;\nvarying vec2 vSombra;\n${shader.fragmentShader}`.replace('#include <opaque_fragment>', `
      float borde = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
      outgoingLight += diffuse * borde * 0.35;
      outgoingLight = mix(outgoingLight, diffuse + totalEmissiveRadiance, uFino);
      // Se oscurece hacia el propio color, no hacia el gris, y nunca del todo: hay que leer el fondo de los surcos.
      outgoingLight *= mix(0.3 + 0.4 * diffuse, vec3(1.0), max(mix(vSombra.x, vSombra.y, uSuelta), uFantasma));
      // Al cortar, el interior se pinta plano: parece la cara de un corte y no una cáscara hueca.
      if (!gl_FrontFacing) outgoingLight = mix(outgoingLight, diffuse * 0.72 + totalEmissiveRadiance, uCorte);
      outgoingLight = mix(outgoingLight, mix(diffuse, vec3(0.75, 0.9, 0.85), 0.55) * (0.35 + borde), uFantasma);
      diffuseColor.a *= mix(1.0, 0.3 + borde * 1.5, uFantasma);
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
  private readonly planos = [this.plano];
  /** Empieza activo para que el primer dibujo compile también el programa del corte. */
  private cortado = true;
  private readonly caja = new T.Box3();
  private readonly paso = new T.Vector3();
  /** Un solo giro y lugar para todas las tapas: así las que coinciden no parpadean. */
  private readonly caraCorte = new T.PlaneGeometry(6, 6);
  private readonly latente: Compartidos = { uBase: { value: new T.Vector3() }, uEje: { value: new T.Vector4(0, -1, 0, 1) }, uLatido: { value: new T.Vector2() } };
  private campo?: Campo;
  /** Segundos dentro del viaje de una tanda de sangre (dos ciclos). */
  private readonly reloj = { s: 0 };
  private latido?: gsap.core.Tween;
  private flujos: { malla: T.InstancedMesh; tween?: gsap.core.Tween; dibujar?: () => void }[] = [];
  private escena: Escena = {};
  private etiquetadas: string[] = [];
  private readonly anclas = new Map<string, T.Vector3 | undefined>();

  constructor(host: HTMLElement, private readonly organo: Organo, onTap: (id: string | null, x: number, y: number) => void) {
    super(host, onTap);
    this.scene.add(this.raiz);
    this.plano.normal.set(...organo.corte.normal).normalize();
    this.caraCorte.lookAt(this.plano.normal);
  }

  async cargar(url = `/organos/${this.organo.id}.glb`) {
    const { scene } = await cargarGLB(url);
    scene.updateMatrixWorld(true);
    const defines: Record<string, string> = this.organo.leccion.some((p) => p.latido) ? { CON_LATIDO: '' } : {};
    for (const e of this.organo.estructuras) {
      const malla = scene.getObjectByName(e.id);
      if (!(malla instanceof T.Mesh)) throw new Error(`Falta la estructura ${e.id}`);
      const caja = new T.Box3().setFromObject(malla); const centro = caja.getCenter(new T.Vector3());
      const aspecto = TEJIDOS[e.tejido];
      const uniforms = { uFantasma: { value: 0 }, uCorte: this.uCorte, uSuelta: { value: 0 }, uFino: { value: aspecto.fino }, uMarco: { value: new T.Vector4() }, ...this.latente };
      const material = tejido(e.color, aspecto.rugosidad, uniforms, this.planos, defines);
      const lado = e.gel ? T.FrontSide : T.DoubleSide; material.side = lado;
      (malla.material as T.Material).dispose(); malla.material = material;
      const pivote = new T.Group(); pivote.position.copy(centro); pivote.userData.centro = centro; this.raiz.add(pivote); pivote.attach(malla);
      const { x, y, z } = malla.position.clone().add(centro); uniforms.uMarco.value.set(x, y, z, malla.scale.x);
      const copia = (m: T.Material, orden: number) => { const c = new T.Mesh(malla.geometry, m); c.applyMatrix4(malla.matrix); c.renderOrder = orden; pivote.add(c); return c; };
      const previa = copia(profundidad(uniforms, this.planos, defines), e.interior ? 0.4 : 1);
      let tapa: T.Mesh[] | undefined;
      const turno = malla.userData.maciza as number | undefined;
      if (turno !== undefined) {
        const cara = new T.Mesh(this.caraCorte, new T.MeshBasicMaterial({
          color: new T.Color(e.color).multiplyScalar(0.72), side: T.DoubleSide,
          stencilWrite: true, stencilRef: 0, stencilFunc: T.NotEqualStencilFunc, stencilFail: T.ReplaceStencilOp, stencilZFail: T.ReplaceStencilOp, stencilZPass: T.ReplaceStencilOp,
        }));
        // Pieza a pieza: se marca, se rellena y se borra la marca antes de la siguiente.
        cara.renderOrder = 4 + turno * 2; cara.frustumCulled = false; this.raiz.add(cara);
        tapa = [...([[T.BackSide, T.IncrementWrapStencilOp], [T.FrontSide, T.DecrementWrapStencilOp]] as const).map(([lado, op]) => copia(marca(lado, op, uniforms, this.planos, defines), 3 + turno * 2)), cara];
      }
      this.partes.set(e.id, {
        id: e.id, pivote, malla, previa, tapa, lado, interior: !!e.interior, material, centro, caja, ancla: puntoDeAncla(malla, e.ancla), holgura: e.holgura ?? 1,
        dir: e.dir ? new T.Vector3(...e.dir) : centro.clone().multiplyScalar(1.1), uniforms,
        s: { opacidad: 1, fantasma: 0, brillo: 0, escala: 1, suelta: 0 },
      });
    }
    if (defines.CON_LATIDO !== undefined) this.prepararLatido();
    const { az, el } = this.organo.vista;
    this.camera.position.setFromSphericalCoords(9, T.MathUtils.degToRad(90 - el), T.MathUtils.degToRad(az - 70));
    this.camera.lookAt(0, 0, 0);
    // Un dibujo con todo a la vista compila ya los programas del corte y de las siluetas: si no, el primer uso daría un tirón.
    this.renderer.render(this.scene, this.camera);
    for (const p of this.partes.values()) p.previa.visible = false;
    this.colocar();
    this.aplicar({});
  }

  private colocar = () => {
    const { desde, hasta } = this.organo.corte;
    this.uCorte.value = Math.min(1, this.est.corte * 8);
    this.plano.constant = this.est.corte < 0.001 ? 10 : T.MathUtils.lerp(desde, hasta, this.est.corte);
    // Un plano activo obliga a la GPU a decidir píxel a píxel aunque no corte nada: se quita si no hace falta.
    const cortado = this.est.corte >= 0.001;
    if (cortado !== this.cortado) {
      this.cortado = cortado;
      for (const p of this.partes.values()) for (const m of [p.material, p.previa.material as T.Material]) m.clippingPlanes = cortado ? this.planos : null;
    }
    for (const p of this.partes.values()) {
      p.uniforms.uSuelta.value = this.suelta(p);
      p.pivote.position.copy(p.centro).addScaledVector(p.dir, this.est.separar);
      p.pivote.scale.setScalar(p.s.escala * p.holgura);
      this.taparCorte(p);
    }
    this.invalidar();
  };

  /** Solo se rellena lo que se ve entero y toca el plano: cada tapa son tres dibujos más. */
  private taparCorte(p: Parte) {
    if (!p.tapa) return;
    const toca = this.cortado && p.s.opacidad > 0.995 && p.s.fantasma < 0.005 && this.plano.intersectsBox(this.caja.copy(p.caja).expandByScalar(this.latido ? 0.15 : 0).translate(this.paso.copy(p.dir).multiplyScalar(this.est.separar)));
    for (const t of p.tapa) t.visible = toca;
    if (toca) p.tapa[2].position.copy(this.plano.normal).multiplyScalar(-this.plano.constant);
  }

  /** 0 = con la sombra de las vecinas; 1 = solo la suya, porque están lejos, cortadas o atenuadas. */
  private suelta(p: Parte) { return Math.min(1, Math.max(p.s.suelta, this.est.separar * 4, this.est.corte * 4)); }

  private pintar = (p: Parte) => {
    const { opacidad, fantasma, brillo } = p.s;
    const transparente = opacidad < 0.995 || fantasma > 0.005;
    if (p.material.transparent !== transparente) { p.material.transparent = transparente; p.material.depthWrite = !transparente; p.material.side = transparente ? T.FrontSide : p.lado; p.material.needsUpdate = true; }
    p.material.opacity = opacidad; p.uniforms.uFantasma.value = fantasma; p.material.emissiveIntensity = brillo; p.uniforms.uSuelta.value = this.suelta(p);
    p.pivote.visible = opacidad > 0.01;
    p.malla.renderOrder = !transparente ? 0 : p.interior ? 0.5 : 2;
    // Lo que casi ha desaparecido ya no debe tapar lo de detrás.
    p.previa.visible = transparente && opacidad > 0.1;
    this.taparCorte(p);
    this.invalidar();
  };

  /** Lleva la escena a un estado. Interrumpible: siempre parte de lo que se ve ahora. */
  aplicar(e: Escena, { dur = 1, camara = true } = {}) {
    this.escena = e;
    const resaltar = new Set(e.resaltar); const ocultar = new Set(e.ocultar); const d = dur * this.dur;
    const contexto = e.contexto && new Set(e.contexto); const suelta = resaltar.size && e.resto !== 'normal' ? 1 : 0; const fijo = 0.02;
    for (const p of this.partes.values()) {
      const suyo = resaltar.has(p.id); const resto = resaltar.size && !suyo ? e.resto ?? 'fantasma' : 'normal';
      const destino = (ocultar.has(p.id) || (contexto && !contexto.has(p.id))) && !suyo ? { opacidad: 0, fantasma: 1 } : resto === 'oculto' ? { opacidad: 0, fantasma: 1 } : resto === 'fantasma' ? { opacidad: 0.45, fantasma: 1 } : { opacidad: 1, fantasma: 0 };
      gsap.to(p.s, { ...destino, suelta, duration: 0.7 * d, ease: 'power2.out', overwrite: 'auto', onUpdate: this.pintar, onUpdateParams: [p] });
      gsap.killTweensOf(p.s, 'brillo');
      if (suyo && e.resto !== 'normal') gsap.fromTo(p.s, { brillo: d ? 0.55 : fijo }, { brillo: fijo, duration: 1.4 * d, ease: 'power2.out', onUpdate: this.pintar, onUpdateParams: [p] });
      else gsap.to(p.s, { brillo: 0, duration: 0.3 * d, onUpdate: this.pintar, onUpdateParams: [p] });
    }
    gsap.to(this.est, { separar: e.separar ?? 0, corte: e.corte ?? 0, duration: 1.2 * d, ease: 'power3.inOut', overwrite: true, onUpdate: this.colocar });
    this.etiquetadas = e.resto === 'normal' ? [] : e.resaltar ?? [];
    if (camara) this.encuadrar(e);
    this.latir(e.latido);
    this.fluir(e.rutas ?? [], !!e.latido);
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

  /** Eje del corazón: del centro de las válvulas AV a la punta del ventrículo izquierdo. */
  private prepararLatido() {
    const base = this.partes.get('valvula_mitral')!.centro.clone().add(this.partes.get('valvula_tricuspide')!.centro).multiplyScalar(0.5);
    const { malla, centro } = this.partes.get('ventriculo_izquierdo')!; const pos = malla.geometry.attributes.position; const v = new T.Vector3(); const punta = base.clone();
    malla.updateMatrix();
    for (let i = 0; i < pos.count; i++) if (v.fromBufferAttribute(pos, i).applyMatrix4(malla.matrix).add(centro).distanceToSquared(base) > punta.distanceToSquared(base)) punta.copy(v);
    const largo = punta.distanceTo(base); const eje = punta.sub(base).normalize();
    this.campo = { base, eje, largo };
    this.latente.uBase.value.copy(base); this.latente.uEje.value.set(eje.x, eje.y, eje.z, largo);
  }

  private latir(como: Escena['latido']) {
    if (!como || !this.dur) {
      if (this.latido) { this.latido.kill(); this.latido = undefined; gsap.to(this.latente.uLatido.value, { x: 0, y: 0, duration: 0.3, onUpdate: this.invalidar }); }
      return;
    }
    gsap.killTweensOf(this.latente.uLatido.value);
    this.latido ??= gsap.fromTo(this.reloj, { s: 0 }, { s: VIAJE, duration: VIAJE, ease: 'none', repeat: -1, onUpdate: () => {
      const { ventricular, auricular } = fases(this.reloj.s % CICLO);
      this.latente.uLatido.value.set(ventricular, auricular);
      for (const f of this.flujos) f.dibujar?.();
      this.invalidar();
    } });
    this.latido.timeScale(como === 'lento' ? 0.4 : 1);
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

  private fluir(rutas: Ruta[], conLatido = false) {
    for (const f of this.flujos) { f.tween?.kill(); this.raiz.remove(f.malla); f.malla.geometry.dispose(); (f.malla.material as T.Material).dispose(); f.malla.dispose(); }
    this.flujos = rutas.map(({ color, puntos }) => {
      const curva = new T.CatmullRomCurve3(puntos.flatMap((p) => this.puntosDe(p)), false, 'centripetal');
      const n = Math.round(Math.max(14, curva.getLength() * 16));
      const malla = new T.InstancedMesh(new T.SphereGeometry(0.026, 10, 8), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false }), n);
      malla.renderOrder = 5; malla.frustumCulled = false; this.raiz.add(malla);
      const m = new T.Matrix4(); const p = new T.Vector3(); const fase = { t: 0 };
      const valvulas = conLatido && this.latido ? puntos.filter((x): x is string => typeof x === 'string' && x.startsWith('valvula_')).map((id) => this.lugarEn(curva, this.partes.get(id)!.centro)) : [];
      const dibujar = () => {
        for (let i = 0; i < n; i++) {
          let u = (i / n + fase.t) % 1;
          if (valvulas.length === 2) {
            // Dos tandas a la vez, separadas un ciclo: una llena mientras la otra sale.
            const [a, b] = tanda((this.reloj.s - SALIDA + (i % 2 ? CICLO : 0) + VIAJE) % VIAJE, valvulas[0], valvulas[1]);
            u = a + (b - a) * (Math.floor(i / 2) + 0.5) / Math.ceil(n / 2);
          }
          curva.getPointAt(Math.min(1, u), p);
          if (this.campo) mover(p, this.campo, this.latente.uLatido.value.x, this.latente.uLatido.value.y);
          const k = Math.min(1, Math.sin(Math.PI * u) * 4) * (0.75 + 0.35 * Math.sin(i * 2.4));
          malla.setMatrixAt(i, m.makeScale(k, k, k).setPosition(p));
        }
        malla.instanceMatrix.needsUpdate = true; this.invalidar();
      };
      dibujar();
      if (valvulas.length === 2) return { malla, dibujar };
      const tween = gsap.to(fase, { t: 1, duration: this.dur ? curva.getLength() * 2.4 : 0.001, ease: 'none', repeat: this.dur ? -1 : 0, onUpdate: dibujar });
      return { malla, tween };
    });
  }

  /** En qué fracción de la ruta queda un punto. */
  private lugarEn(curva: T.Curve<T.Vector3>, punto: T.Vector3) {
    const pasos = curva.getSpacedPoints(200); let mejor = 0;
    for (let i = 1; i < pasos.length; i++) if (pasos[i].distanceToSquared(punto) < pasos[mejor].distanceToSquared(punto)) mejor = i;
    return mejor / 200;
  }

  /** Dónde poner las etiquetas de lo resaltado, en píxeles. */
  etiquetas(): Etiqueta[] {
    return this.etiquetadas.flatMap((id) => {
      const p = this.partes.get(id); if (!p) return [];
      const ancla = p.ancla.clone();
      if (this.campo) mover(ancla.add(p.centro), this.campo, this.latente.uLatido.value.x, this.latente.uLatido.value.y).sub(p.centro);
      let punto: T.Vector3 | undefined = p.pivote.localToWorld(ancla);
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
    this.latido?.kill(); gsap.killTweensOf(this.latente.uLatido.value); this.fluir([]);
    gsap.killTweensOf(this.est); for (const p of this.partes.values()) gsap.killTweensOf(p.s);
    super.destruir();
  }
}
