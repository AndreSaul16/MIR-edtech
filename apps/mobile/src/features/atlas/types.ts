export type Vec3 = [number, number, number];

export type Estructura = {
  /** Coincide con el nodo del GLB (scripts/organs/sources.mjs). */
  id: string;
  nombre: string;
  nota: string;
  color: string;
  /** Pista clínica para el reto; sin ella se pregunta por el nombre. */
  pista?: string;
  /** Dirección en el despiece; por defecto, desde el centro del órgano. */
  dir?: Vec3;
  /** Hacia dónde buscar el punto de la etiqueta; por defecto, el más cercano al centro. Útil en anillos concéntricos. */
  ancla?: Vec3;
  /** Escala fija, para separar superficies que en el modelo coinciden y parpadean. */
  holgura?: number;
  /** Reconoce la estructura en una pregunta oficial. */
  busca?: RegExp;
};

export type Vista = {
  /** Grados: 0 = de frente, 90 = desde la izquierda del paciente. */
  az: number;
  el: number;
  /** Estructuras a encuadrar; por defecto, el órgano entero. */
  foco?: string[];
  zoom?: number;
};

/** Un tramo recorre por dentro una estructura alargada; un id suelto pasa solo por su centro. */
export type Tramo = { tramo: string; sentido: 'sube' | 'baja' };
export type Ruta = { color: string; puntos: (string | Vec3 | Tramo)[] };

export type Escena = {
  vista?: Vista;
  resaltar?: string[];
  /** Qué hacer con lo no resaltado. */
  resto?: 'normal' | 'fantasma' | 'oculto';
  ocultar?: string[];
  /** 0 = montado, 1 = despiece completo. */
  separar?: number;
  /** 0 = entero, 1 = corte hasta el final del recorrido. */
  corte?: number;
  rutas?: Ruta[];
  latido?: boolean;
};

export type Paso = Escena & { titulo: string; texto: string; perla?: string };

export type Organo = {
  id: string;
  nombre: string;
  sistema: string;
  gancho: string;
  vista: Vista;
  corte: { normal: Vec3; desde: number; hasta: number };
  /** Opacidad de lo atenuado; baja donde hay muchas capas superpuestas. */
  fantasma?: number;
  estructuras: Estructura[];
  leccion: Paso[];
  asignaturas: string[];
  busca: RegExp;
};
