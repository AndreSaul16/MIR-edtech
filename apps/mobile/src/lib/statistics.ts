import type { Confidence, Intento, Pregunta } from '../types';

export function accuracyRows(attempts: readonly Intento[], questions: readonly Pregunta[]) {
  const keys = new Map(questions.map((q) => [q.id, q.correcta]));
  return (['segura', 'dudo', 'azar'] as Confidence[]).map((confidence) => {
    const eligible = attempts.filter((a) => a.seguridad === confidence && a.elegida !== null && keys.get(a.preguntaId) != null);
    const correct = eligible.filter((a) => a.elegida === keys.get(a.preguntaId)).length;
    const accuracy = eligible.length ? correct / eligible.length : 0;
    return { confidence, total: eligible.length, correct, accuracy,
      verdict: eligible.length < 30 ? undefined : accuracy > .25 ? 'te compensa contestar' : 'mejor en blanco' };
  });
}

export function subjectPriorities(attempts: readonly Intento[], questions: readonly Pregunta[]) {
  const ordinary = questions.filter((q) => !q.reserva && q.correcta !== null);
  return [...new Set(ordinary.map((q) => q.asignatura))].map((subject) => {
    const subjectQuestions = new Map(ordinary.filter((q) => q.asignatura === subject).map((q) => [q.id, q]));
    const relevant = attempts.filter((a) => subjectQuestions.has(a.preguntaId));
    const failures = relevant.filter((a) => subjectQuestions.get(a.preguntaId)!.correcta !== a.elegida).length;
    const weight = subjectQuestions.size / ordinary.length;
    const failureRate = relevant.length ? failures / relevant.length : 0;
    return { subject, weight, failureRate, count: relevant.length, priority: weight * failureRate };
  }).sort((a, b) => b.priority - a.priority || a.subject.localeCompare(b.subject));
}
