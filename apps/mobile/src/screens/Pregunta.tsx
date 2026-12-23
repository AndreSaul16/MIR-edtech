import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useContent } from '../app/ContentProvider';
import { NotFound } from '../app/NotFound';
import { Question } from '../components/Question';
import { Solution } from '../components/Solution';
import { loadContent, type Content } from '../content';
import { readCachedContent } from '../contentCache';
import { db } from '../db';
import { practiceQuestions, replayReview, todayQueue } from '../lib/review';
import { deriveExam } from '../lib/simulacro';

export function QuestionRoute() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const { questions, source } = useContent();
  const question = questions.find((q) => q.id === id);
  const mode = search.get('modo') === 'repaso' ? 'repaso' : 'practica';
  if (question?.imagen_pendiente) return <><h1>Imagen no disponible</h1><p>Esta pregunta está excluida de práctica y repaso hasta disponer de su imagen.</p><Link to="/">Volver al inicio</Link></>;
  return question ? <Question key={`${source}:${question.id}:${mode}`} question={question} source={source} mode={mode} /> : <NotFound />;
}

export function SolutionRoute() {
  const { id, attemptId } = useParams();
  const [search] = useSearchParams();
  const content = useContent();
  const [examContent, setExamContent] = useState<Content>();
  const attempt = useLiveQuery(async () => attemptId ? (await db.intentos.get(attemptId)) ?? null : null, [attemptId]);
  const examAttempts = useLiveQuery(() => db.intentos.toArray(), [], []);
  useEffect(() => {
    if (!attempt?.simulacroId) return;
    let active = true;
    const year = Number(attempt.preguntaId.split('-')[0]);
    setExamContent(undefined);
    const cached = readCachedContent(`mir:exam:${year}`);
    if (cached) setExamContent(cached);
    void loadContent(year).then((loaded) => { if (active && loaded.source === 'oficial') setExamContent(loaded); }).catch(() => {});
    return () => { active = false; };
  }, [attempt?.simulacroId, attempt?.preguntaId]);
  const { questions, explanations, source } = attempt?.simulacroId ? examContent ?? { questions: [], explanations: {}, source: 'oficial' as const } : content;
  const questionIndex = questions.findIndex((q) => q.id === id);
  if (attempt === undefined) return <p role="status">Cargando tu respuesta…</p>;
  if (attempt?.simulacroId && !deriveExam(examAttempts, attempt.simulacroId, Date.now())?.finished) return <><h1>Simulacro en curso</h1><p>Las soluciones estarán disponibles al terminar.</p><Link to="/simulacro">Volver al simulacro</Link></>;
  if (attempt?.simulacroId && !examContent) return <><p role="status">Carga el contenido oficial de este año para ver la solución.</p><Link to="/simulacro">Volver al simulacro</Link></>;
  if (!attempt || questionIndex < 0 || attempt.preguntaId !== id || attempt.origen !== source) {
    return <><h1>Responde primero</h1><p>Registra tu respuesta y tu seguridad antes de consultar la solución.</p><Link className="button primary" to={questionIndex >= 0 ? `/pregunta/${id}` : '/'}>Ir a la pregunta</Link></>;
  }
  const question = questions[questionIndex];
  const subject = search.get('asignatura');
  const eligible = practiceQuestions(questions).filter((q) => !subject || q.asignatura === subject);
  const nextReview = attempt.modo === 'repaso' ? todayQueue(replayReview(questions, examAttempts.filter((a) => a.origen === source))).find((entry) => entry.question.id !== question.id)?.question.id : undefined;
  const nextId = eligible[(eligible.findIndex((q) => q.id === id) + 1) % eligible.length]?.id ?? '';
  return <Solution key={attempt.id} question={question} explanation={explanations[question.id]} attempt={attempt} nextId={nextId} demo={source === 'demo'} nextTarget={attempt.simulacroId ? '/simulacro' : attempt.modo === 'repaso' ? nextReview ? `/pregunta/${nextReview}?modo=repaso` : '/' : subject ? `/pregunta/${nextId}?asignatura=${encodeURIComponent(subject)}` : undefined} />;
}
