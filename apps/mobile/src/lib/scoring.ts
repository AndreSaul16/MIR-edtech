import type { Answer, Pregunta } from '../types';

export type Answers = Readonly<Record<string, Answer | null | undefined>>;
export type ExamScore = {
  correct: number;
  wrong: number;
  blank: number;
  scored: number;
  points: number;
  net: number;
  annulled: number;
  questionIds: string[];
  replacements: { annulledId: string; reserveId: string }[];
};

/** Canonical order is the exam number, never input order. Missing answers are blank.
 * A reserve replaces only an annulled ordinary question, not a missing question.
 * Repeated question IDs cannot score twice. Neither input is mutated.
 */
export function scoreSimulacro(questions: readonly Pregunta[], answers: Answers): ExamScore {
  const seen = new Set<string>();
  const ordered = [...questions].sort((a, b) => a.num - b.num).filter((q) => {
    if (seen.has(q.id)) return false;
    seen.add(q.id);
    return true;
  });
  const main = ordered.filter((q) => !q.reserva && q.num >= 1 && q.num <= 200).slice(0, 200);
  const reserves = ordered.filter((q) => q.reserva && q.num >= 201 && q.num <= 210 && q.correcta !== null);
  const result: ExamScore = {
    correct: 0, wrong: 0, blank: 0, scored: 0, points: 0, net: 0,
    annulled: 0, questionIds: [], replacements: [],
  };
  let reserveIndex = 0;
  for (const question of main) {
    let scoredQuestion = question;
    if (question.correcta === null) {
      result.annulled++;
      const reserve = reserves[reserveIndex++];
      if (!reserve) continue;
      scoredQuestion = reserve;
      result.replacements.push({ annulledId: question.id, reserveId: reserve.id });
    }
    result.questionIds.push(scoredQuestion.id);
    const answer = answers[scoredQuestion.id];
    if (answer == null) result.blank++;
    else if (answer === scoredQuestion.correcta) result.correct++;
    else result.wrong++;
  }
  result.scored = result.questionIds.length;
  result.points = 3 * result.correct - result.wrong;
  result.net = result.correct - result.wrong / 3;
  return result;
}

/** Expected points for answering; leaving blank always has expected value zero. */
export function expectedValue(probabilityCorrect: number): number {
  if (!Number.isFinite(probabilityCorrect) || probabilityCorrect < 0 || probabilityCorrect > 1) {
    throw new RangeError('La probabilidad debe estar entre 0 y 1.');
  }
  return 4 * probabilityCorrect - 1;
}

export function shouldAnswer(probabilityCorrect: number): boolean {
  return expectedValue(probabilityCorrect) > 0;
}
