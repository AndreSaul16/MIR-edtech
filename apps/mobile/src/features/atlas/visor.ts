import { gsap } from 'gsap';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const TAP_PX = 10;
const rad = T.MathUtils.degToRad;

export function cargarGLB(url: string) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader.loadAsync(url);
}

/** Lienzo, luces, cámara orbital animada con GSAP y toques. Solo dibuja cuando algo cambia. */
export abstract class Visor {
  readonly scene = new T.Scene();
  readonly camera = new T.PerspectiveCamera(32, 1, 0.02, 60);
  readonly controls: OrbitControls;
  protected readonly renderer: T.WebGLRenderer;
  protected readonly raycaster = new T.Raycaster();
  /** Segundos por defecto; 0 si la persona pide menos movimiento. */
  readonly dur: number;
  onFrame?: () => void;
  private readonly orbita = { az: 0, el: 10, dist: 6, x: 0, y: 0, z: 0 };
  private camTween?: gsap.core.Tween;
  /** Repite el último encuadre al cambiar de tamaño, salvo que la persona ya haya movido la cámara. */
  protected ultimo?: () => void;
  private dirty = true;
  /** Resolución mientras algo se mueve. */
  private ratio = Math.min(devicePixelRatio, 2);
  private movido = 0;
  private afinado = false;
  private afinar = true;
  private lentos = 0;
  private readonly observer: ResizeObserver;
  private down?: { x: number; y: number; t: number };
  private readonly env: T.WebGLRenderTarget;

  constructor(protected readonly host: HTMLElement, protected readonly onTap: (id: string | null, x: number, y: number) => void) {
    this.dur = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.ratio);
    // ACES lava los colores: una válvula azul acababa casi gris y ya no coincidía con su botón.
    this.renderer.toneMapping = T.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.localClippingEnabled = true;
    const canvas = this.renderer.domElement;
    host.append(canvas);

    const pmrem = new T.PMREMGenerator(this.renderer); const room = new RoomEnvironment();
    this.env = pmrem.fromScene(room, 0.04);
    this.scene.environment = this.env.texture; this.scene.environmentIntensity = 0.35;
    room.dispose(); pmrem.dispose();
    // Las luces viajan con la cámara: la cara que miras siempre está iluminada.
    const clave = new T.DirectionalLight('#fff1e2', 2.4); clave.position.set(-1.5, 2, 2);
    const contra = new T.DirectionalLight('#8fc9ff', 1.6); contra.position.set(2, 1, -2.5);
    const relleno = new T.DirectionalLight('#ffd9cf', 0.7); relleno.position.set(2, -1.5, 1.5);
    this.camera.add(clave, contra, relleno, clave.target, contra.target, relleno.target);
    for (const luz of [clave, contra, relleno]) luz.target.position.set(0, 0, -1);
    this.scene.add(this.camera);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false; this.controls.enableDamping = false; this.controls.rotateSpeed = 0.8;
    this.controls.addEventListener('start', () => { this.camTween?.kill(); this.ultimo = undefined; });
    this.controls.addEventListener('change', () => this.invalidar());

    canvas.addEventListener('pointerdown', (e) => { this.down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : undefined; });
    canvas.addEventListener('pointerup', (e) => {
      const d = this.down; this.down = undefined;
      if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < TAP_PX && e.timeStamp - d.t < 600) this.onTap(this.pieza(e.clientX, e.clientY), e.clientX, e.clientY);
    });
    this.observer = new ResizeObserver(() => { this.medir(); this.ultimo?.(); });
    this.observer.observe(host);
    this.medir();
    gsap.ticker.add(this.tick);
  }

  invalidar = () => { this.dirty = true; };

  private medir() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.invalidar();
  }

  private tick = (tiempo: number, delta: number) => {
    // En reposo sobra tiempo: un último fotograma a más resolución, y se vuelve a la normal al mover.
    const reposo = !this.dirty;
    if (reposo && (!this.afinar || this.afinado || tiempo - this.movido < 0.15)) return;
    if (!reposo) this.movido = tiempo;
    this.dirty = false; this.afinado = reposo;
    this.renderer.setPixelRatio(reposo ? Math.max(this.ratio, Math.min(devicePixelRatio, 3)) : this.ratio);
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.();
    if (reposo) return;
    // Si el móvil no llega (~25 fps sostenidos), se baja resolución antes que fluidez.
    this.lentos = delta > 38 ? this.lentos + 1 : Math.max(0, this.lentos - 1);
    if (this.lentos > 24 && this.ratio > 1) {
      this.lentos = 0; this.afinar = false;
      this.ratio = Math.max(1, this.ratio - 0.5);
      this.invalidar();
    }
  };

  /** Encuadra unas cajas vistas desde un ángulo, ajustando a lo que ocupan en pantalla, por el giro más corto. */
  protected encuadrarCajas(cajas: T.Box3[], { az, el, zoom = 1, dur = 1.4 }: { az: number; el: number; zoom?: number; dur?: number }) {
    this.ultimo = () => this.encuadrarCajas(cajas, { az, el, zoom, dur: 0.3 });
    const dir = new T.Vector3().setFromSphericalCoords(1, rad(90 - el), rad(az));
    const der = new T.Vector3(0, 1, 0).cross(dir).normalize(); const arr = dir.clone().cross(der);
    const pts = cajas.flatMap((c) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new T.Vector3(i & 1 ? c.max.x : c.min.x, i & 2 ? c.max.y : c.min.y, i & 4 ? c.max.z : c.min.z)))
      .map((v) => new T.Vector3(v.dot(der), v.dot(arr), v.dot(dir)));
    const caja = new T.Box3().setFromPoints(pts); const m = caja.getCenter(new T.Vector3());
    const tv = Math.tan(rad(this.camera.fov / 2)); const th = tv * this.camera.aspect;
    const dist = Math.max(0.25, ...pts.map((v) => Math.max(Math.abs(v.x - m.x) / th, Math.abs(v.y - m.y) / tv) + v.z - m.z)) * 1.1 / zoom;
    const centro = der.multiplyScalar(m.x).addScaledVector(arr, m.y).addScaledVector(dir, m.z);

    const o = this.orbita; const offset = this.camera.position.clone().sub(this.controls.target);
    const esf = new T.Spherical().setFromVector3(offset.lengthSq() ? offset : new T.Vector3(0, 0, 1));
    const { x, y, z } = this.controls.target;
    Object.assign(o, { az: T.MathUtils.radToDeg(esf.theta), el: 90 - T.MathUtils.radToDeg(esf.phi), dist: esf.radius, x, y, z });
    const giro = ((az - o.az + 540) % 360) - 180;
    this.controls.minDistance = 0.1; this.controls.maxDistance = Math.max(12, dist * 1.8);
    this.camTween?.kill();
    this.camTween = gsap.to(o, {
      az: o.az + giro, el, dist, x: centro.x, y: centro.y, z: centro.z, duration: dur * this.dur, ease: 'power3.inOut',
      onUpdate: () => {
        this.controls.target.set(o.x, o.y, o.z);
        this.camera.position.setFromSphericalCoords(o.dist, rad(90 - o.el), rad(o.az)).add(this.controls.target);
        this.controls.update(); this.invalidar();
      },
    });
    if (!this.dur) this.camTween.progress(1);
  }

  /** Posición en píxeles dentro del lienzo, para las etiquetas HTML. */
  proyectar(p: T.Vector3) {
    const v = p.clone().project(this.camera);
    return { x: (v.x + 1) / 2 * this.host.clientWidth, y: (1 - v.y) / 2 * this.host.clientHeight };
  }

  protected rayo(clientX: number, clientY: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(new T.Vector2((clientX - r.left) / r.width * 2 - 1, 1 - (clientY - r.top) / r.height * 2), this.camera);
    return this.raycaster;
  }

  protected abstract pieza(clientX: number, clientY: number): string | null;

  destruir() {
    gsap.ticker.remove(this.tick);
    this.camTween?.kill(); this.observer.disconnect(); this.controls.dispose(); this.env.dispose();
    this.scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
    });
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove();
  }
}
