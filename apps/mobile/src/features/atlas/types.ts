export type Vec3 = [number, number, number];

export type Estructura = {
  /** Coincide con el nodo del GLB (scripts/organs/sources.mjs). */
  id: string;
  nombre: string;
  nota: string;
  color: string;
  /** Cómo responde a la luz (ver TEJIDOS en visorOrgano.ts). */
  tejido: 'musculo' | 'valvula' | 'arteria' | 'vena' | 'viscera' | 'nervioso' | 'conjuntivo' | 'cartilago' | 'lente';
  /** Va por dentro de otras: atenuada, se sigue viendo bajo la silueta de fuera. */
  interior?: boolean;
  /** Pista clínica para el reto; sin ella se pregunta por el nombre. */
  pista?: string;
  /** Dirección en el despiece; por defecto, desde el centro del órgano. */
  dir?: Vec3;
  /** Hacia dónde buscar el punto de la etiqueta; por defecto, el más cercano al centro. Útil en anillos concéntricos. */
  ancla?: Vec3;
  /** Escala fija, para separar superficies que en el modelo coinciden y parpadean. */
  holgura?: number;
  /** Gel transparente: al cortarla no se dibuja por dentro y deja ver lo que hay detrás. */
  gel?: boolean;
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
  /** Qué siluetas acompañan a lo resaltado; el resto se oculta. Sin ella, todas. */
  contexto?: string[];
  /** 0 = montado, 1 = despiece completo. */
  separar?: number;
  /** 0 = entero, 1 = corte hasta el final del recorrido. */
  corte?: number;
  rutas?: Ruta[];
  /** «lento»: a cámara lenta, para seguir la sangre válvula a válvula. */
  latido?: boolean | 'lento';
};

export type Paso = Escena & { titulo: string; texto: string; perla?: string };

export type Organo = {
  id: string;
  nombre: string;
  sistema: string;
  gancho: string;
  vista: Vista;
  corte: { normal: Vec3; desde: number; hasta: number };
  estructuras: Estructura[];
  leccion: Paso[];
  asignaturas: string[];
  busca: RegExp;
};
