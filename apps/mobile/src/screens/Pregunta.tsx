import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAttempts, useContent, useExtras } from '../app/ContentProvider';
import { NotFound } from '../app/NotFound';
import { Question } from '../components/Question';
import { Solution } from '../components/Solution';
import { loadContent, type Content } from '../content';
import { readCachedContent } from '../contentCache';
import { db } from '../db';
import { replayReview, siguienteEn, todayQueue } from '../lib/review';
import { contexto, serieDe } from '../lib/serie';
import { useSesion } from './Sesion';
import { deriveExam } from '../lib/simulacro';

export function QuestionRoute() {
  const { id } = useParams();
  const [search] = useSearchParams();
  const { questions, source } = useContent();
  const question = questions.find((q) => q.id === id);
  const mode = search.get('modo') === 'repaso' ? 'repaso' : 'practica';
  const { sesion, quedan } = useSesion();
  const avance = search.get('sesion') && sesion && quedan?.length ? `Sesión de hoy · ${sesion.pasos.length - quedan.length + 1} de ${sesion.pasos.length}` : undefined;
  if (question?.imagen_pendiente) return <><h1>Imagen no disponible</h1><p>Esta pregunta está excluida de práctica y repaso hasta disponer de su imagen.</p><Link to="/">Volver al inicio</Link></>;
  return question ? <Question key={`${source}:${question.id}:${mode}`} question={question} source={source} mode={mode} avance={avance} /> : <NotFound />;
}

export function SolutionRoute() {
  const { id, attemptId } = useParams();
  const [search] = useSearchParams();
  const content = useContent();
  const { enlaces3d } = useExtras();
  const practicados = useAttempts();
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
  const repaso = replayReview(questions, practicados);
  const vence = repaso.find((entry) => entry.question.id === question.id)?.card.due;
  const vuelve = vence && Math.round((new Date(vence).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
  const nextReview = attempt.modo === 'repaso' ? todayQueue(repaso).find((entry) => entry.question.id !== question.id)?.question.id : undefined;
  const proxima = siguienteEn(serieDe(questions, practicados, search, enlaces3d), practicados, id);
  const siguiente = attempt.simulacroId ? { a: '/simulacro', texto: 'Volver al simulacro' }
    : search.get('sesion') ? { a: '/sesion', texto: 'Seguir con la sesión' }
      : attempt.modo === 'repaso' ? nextReview ? { a: `/pregunta/${nextReview}?modo=repaso`, texto: 'Siguiente repaso' } : { a: '/', texto: 'Repaso terminado' }
        : proxima ? { a: `/pregunta/${proxima.id}${contexto(search)}`, texto: 'Siguiente pregunta' } : { a: '/', texto: 'Volver al inicio' };
  return <Solution key={attempt.id} question={question} explanation={explanations[question.id]} attempt={attempt} demo={source === 'demo'} siguiente={siguiente} vuelve={vuelve} />;
}
