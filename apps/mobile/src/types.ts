export type Answer = 1 | 2 | 3 | 4;
export type Confidence = 'segura' | 'dudo' | 'azar';
export type Mode = 'practica' | 'repaso' | 'simulacro';

export type Pregunta = {
  id: string;
  anio: number;
  num: number;
  enunciado: string;
  opciones: [string, string, string, string];
  correcta: Answer | null;
  reserva: boolean;
  imagen?: string;
  imagen_pendiente?: boolean;
  asignatura: string;
  tema: string;
  bibliografia?: string;
};

export type Intento = {
  id: string;
  preguntaId: string;
  fecha: string;
  elegida: Answer | null;
  seguridad: Confidence;
  ms: number;
  modo: Mode;
  simulacroId?: string;
  /** Se contestó en lugar de esta otra, que era la que tocaba repasar. Local: no se sincroniza. */
  repasaA?: string;
};

export type Explicacion = {
  id: string;
  clave: string;
  por_que_correcta: string;
  por_que_no: Record<string, string>;
  perla: string;
  visual: { tipo: 'mermaid' | 'tabla' | 'ninguno'; contenido: string };
  que_mirar: string[];
  posible_desactualizada: { marca: boolean; motivo: string };
  confianza: 'alta' | 'media' | 'baja';
};
