import { z } from 'zod';

/** Modo de examen: tutor (feedback inmediato) o simulacro (feedback al final). */
export const examModeSchema = z.enum(['tutor', 'simulacro']);
export type ExamMode = z.infer<typeof examModeSchema>;

/** Opción MCQ. */
export const examOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
});
export type ExamOption = z.infer<typeof examOptionSchema>;

/** Pregunta MCQ. */
export const examQuestionSchema = z.object({
  id: z.uuid(),
  stem: z.string().min(1),
  options: z.array(examOptionSchema).min(2).max(5),
  specialty: z.string().optional(),
  /** Solo presentes en modo tutor / al revelar resultados. */
  correct_option_id: z.string().optional(),
  explanation: z.string().optional(),
});
export type ExamQuestion = z.infer<typeof examQuestionSchema>;

/** Sesión de examen. */
export const examSessionSchema = z.object({
  session_id: z.uuid(),
  mode: examModeSchema,
  questions: z.array(examQuestionSchema).min(1),
});
export type ExamSession = z.infer<typeof examSessionSchema>;

/** Respuesta enviada a una pregunta (encolable offline). */
export const answerMutationSchema = z.object({
  idempotency_key: z.uuid(),
  session_id: z.uuid(),
  question_id: z.uuid(),
  selected_option_id: z.string().min(1),
  elapsed_ms: z.number().int().nonnegative(),
  client_ts: z.iso.datetime(),
});
export type AnswerMutation = z.infer<typeof answerMutationSchema>;

/** Feedback devuelto en modo tutor. */
export const answerFeedbackSchema = z.object({
  question_id: z.uuid(),
  correct: z.boolean(),
  correct_option_id: z.string(),
  explanation: z.string().optional(),
});
export type AnswerFeedback = z.infer<typeof answerFeedbackSchema>;
