import type { Explanation, Question } from "./lib.ts";

export function assert(
  condition: unknown,
  message = "Assertion failed",
): asserts condition {
  if (!condition) throw new Error(message);
}

export const question: Question = {
  id: "2026-011",
  enunciado: "¿Cuál es la respuesta?",
  opciones: ["Uno", "Dos", "Tres", "Cuatro"],
  correcta: 2,
  bibliografia: "Bibliografía oficial, capítulo 2.",
};
export const explanation: Explanation = {
  id: question.id,
  clave: "Dos",
  por_que_correcta: "Razón de la respuesta oficial.",
  por_que_no: { "1": "Distractor" },
  perla: "Una perla MIR.",
  visual: { tipo: "ninguno", contenido: "" },
  que_mirar: [],
  posible_desactualizada: { marca: false, motivo: "" },
  confianza: "alta",
};
