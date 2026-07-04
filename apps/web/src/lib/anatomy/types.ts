/**
 * Tipos del dominio de anatomía 3D (visor WebXR — TICKET-017, ADR-011).
 *
 * Los modelos reales se sirven como assets glTF comprimidos con Draco desde el
 * CDN (`AnatomyModel.url`). Cuando `url === null` el visor renderiza una
 * geometría procedural de respaldo (`primitives`) para poder desarrollar y
 * probar la experiencia sin binarios locales.
 */

export type Vec3 = readonly [number, number, number];

/** Estado de cámara serializable (posición + punto de mira). */
export interface CameraState {
  position: Vec3;
  target: Vec3;
}

/** Capa anatómica conmutable (p. ej. "cámaras", "grandes vasos"). */
export interface AnatomyLayer {
  id: string;
  label: string;
}

/**
 * Estructura anatómica seleccionable. Agrupa uno o más meshes del modelo
 * (glTF o procedural) identificados por su nombre (`meshIds`).
 */
export interface AnatomyStructure {
  id: string;
  name: string;
  description: string;
  /** Capa a la que pertenece la estructura (para el toggle de capas). */
  layerId: string;
  /** Nombres de los meshes del modelo que componen esta estructura. */
  meshIds: string[];
  /** Posición en el espacio 3D donde flota la etiqueta/tooltip. */
  labelPosition: Vec3;
}

/** Forma geométrica de un primitivo procedural (discriminada por `type`). */
export type PrimitiveShape =
  | { type: 'sphere'; radius: number }
  | { type: 'box'; size: Vec3 }
  | { type: 'cylinder'; radiusTop: number; radiusBottom: number; height: number }
  | { type: 'torus'; radius: number; tube: number }
  | { type: 'cone'; radius: number; height: number }
  | { type: 'capsule'; radius: number; length: number };

/**
 * Mesh procedural de respaldo. Cada primitivo se nombra con `meshId` para que
 * el raycaster pueda mapearlo a una `AnatomyStructure`, igual que un mesh glTF.
 */
export interface ProceduralPrimitive {
  meshId: string;
  layerId: string;
  shape: PrimitiveShape;
  position: Vec3;
  rotation?: Vec3;
  color: string;
}

export interface AnatomyModel {
  id: string;
  name: string;
  description: string;
  /**
   * URL del asset glTF (`.glb`) comprimido con Draco en el CDN (Cloudflare R2).
   * `null` => se usa la geometría procedural de `primitives` (modelo de ejemplo).
   */
  url: string | null;
  /** Versión low-poly opcional para dispositivos móviles (LOD). */
  lodUrl?: string | null;
  layers: AnatomyLayer[];
  structures: AnatomyStructure[];
  /** Geometría procedural de respaldo cuando `url === null`. */
  primitives: ProceduralPrimitive[];
  /** Estado de cámara inicial recomendado para el modelo. */
  initialCamera: CameraState;
}
