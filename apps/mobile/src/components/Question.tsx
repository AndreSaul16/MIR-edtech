import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { draftKey, getState, saveAttempt, setState, type ContentSource, type StoredAttempt, type QuestionDraft } from '../db';
import { contexto } from '../lib/serie';
import type { Answer, Confidence, Mode, Pregunta } from '../types';
import { QuestionImage } from './QuestionImage';

export function Question({ question, source, mode = 'practica', simulacroId, initialAttempt, onSaved, avance, repasaA }: { question: Pregunta; source: ContentSource; mode?: Mode; simulacroId?: string; initialAttempt?: StoredAttempt; onSaved?: () => Promise<void>; avance?: string; repasaA?: string }) {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const [answer, setAnswer] = useState<Answer | null | undefined>();
  const [confidence, setConfidence] = useState<Confidence>();
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const startedAt = useRef<number | undefined>(undefined);
  const accumulatedMs = useRef(0);
  // Solo cuenta el tiempo con la pregunta delante: ni otra app ni la pantalla apagada.
  const transcurrido = () => accumulatedMs.current + (startedAt.current === undefined ? 0 : performance.now() - startedAt.current);
  const completed = useRef(false);
  const submitting = useRef(false);
  const latestDraft = useRef<QuestionDraft | undefined>(undefined);
  const savedAttempt = useRef<StoredAttempt | undefined>(undefined);
  const key = draftKey(source, question.id, mode, simulacroId);
  const fingerprint = JSON.stringify([question.enunciado, question.opciones, question.correcta]);

  useEffect(() => {
    let active = true;
    getState<QuestionDraft>(key).then((draft) => {
      if (!active) return;
      if (draft?.fingerprint === fingerprint) {
        setAnswer(draft.elegida);
        setConfidence(draft.seguridad);
        accumulatedMs.current = draft.elapsedMs;
      }
      else if (initialAttempt) { setAnswer(initialAttempt.elegida); setConfidence(initialAttempt.seguridad); }
      startedAt.current = document.hidden ? undefined : performance.now();
      setReady(true);
    }).catch(() => {
      if (active) setError('No se puede abrir el almacenamiento local. Actívalo para guardar tus respuestas.');
    });
    // Abrir una del simulacro o del repaso no mueve el punto donde se dejó la práctica.
    if (mode === 'practica') void setState(`resume:${source}`, { id: question.id, at: new Date().toISOString() }).catch(() => {});
    return () => { active = false; };
  }, [key, fingerprint, mode, question.id, source]);

  // Antes de pintar: si la app se oculta justo al activarse los botones, el reloj ya se entera.
  useLayoutEffect(() => {
    if (!ready) return;
    const persist = () => {
      if (!completed.current && latestDraft.current) {
        void setState(key, {
          ...latestDraft.current,
          elapsedMs: transcurrido(),
        }).catch(() => setError('No se ha podido guardar el borrador. Comprueba el almacenamiento disponible.'));
      }
    };
    const interval = window.setInterval(persist, 5000);
    const alternar = () => {
      if (document.hidden) { accumulatedMs.current = transcurrido(); startedAt.current = undefined; persist(); }
      else startedAt.current ??= performance.now();
    };
    window.addEventListener('pagehide', persist);
    document.addEventListener('visibilitychange', alternar);
    return () => {
      persist();
      window.clearInterval(interval);
      window.removeEventListener('pagehide', persist);
      document.removeEventListener('visibilitychange', alternar);
    };
  }, [key, ready]);

  useEffect(() => {
    if (!ready || completed.current) return;
    const draft: QuestionDraft = {
      fingerprint, elegida: answer, seguridad: confidence,
      elapsedMs: transcurrido(),
    };
    latestDraft.current = draft;
    void setState(key, draft).catch(() => setError('No se ha podido guardar el borrador.'));
  }, [answer, confidence, fingerprint, key, ready]);

  async function submit() {
    if (!ready || answer === undefined || !confidence || submitting.current) return;
    submitting.current = true;
    completed.current = true;
    setSaving(true);
    setError('');
    try {
      const attempt = savedAttempt.current ?? await saveAttempt({
        preguntaId: question.id, elegida: answer, seguridad: confidence,
        ms: transcurrido(), modo: mode,
        ...(simulacroId ? { simulacroId } : {}), ...(repasaA ? { repasaA } : {}),
      }, source);
      savedAttempt.current = attempt;
      if (onSaved) { await onSaved(); return; }
      navigate(`/solucion/${question.id}/${attempt.id}${contexto(search)}`, { replace: true });
    } catch {
      completed.current = !!savedAttempt.current;
      submitting.current = false;
      setSaving(false);
      setError(savedAttempt.current ? 'Tu respuesta está guardada. Pulsa de nuevo para continuar.' : 'No se ha guardado la respuesta. Vuelve a intentarlo; la solución seguirá oculta hasta guardarla.');
    }
  }

  return (
    <article className="question-page">
      {/* La asignatura y el tema orientan la respuesta: en el examen no aparecen, así que aquí salen en la solución. */}
      {mode !== 'simulacro' && <><div className="eyebrow">{avance ?? (mode === 'repaso' ? 'Repaso' : 'Práctica')}</div>
        <h1 className="pregunta-n">Pregunta {question.num} <span>MIR {question.anio}{question.reserva ? ' · Reserva' : ''}</span></h1></>}
      <p className="stem">{question.enunciado}</p>
      {question.imagen_pendiente ? <p className="warning" role="status">Imagen no disponible</p> : question.imagen && <QuestionImage src={question.imagen} questionId={question.id} />}
      <fieldset disabled={!ready || saving || !!savedAttempt.current}>
        <legend>Elige tu respuesta</legend>
        <div className="options" role="radiogroup" aria-label="Respuesta">
          {question.opciones.map((option, index) => (
            <button key={index} type="button" role="radio" aria-checked={answer === index + 1} aria-label={`${index + 1}. ${option}`}
              className={`option ${answer === index + 1 ? 'selected' : ''}`} onClick={() => setAnswer((index + 1) as Answer)}>
              <span className="option-number">{index + 1}</span><span>{option}</span>
            </button>
          ))}
          <button type="button" role="radio" aria-checked={answer === null} aria-label="En blanco"
            className={`option blank ${answer === null ? 'selected' : ''}`} onClick={() => setAnswer(null)}>
            <span className="option-number">—</span><span>En blanco</span>
          </button>
        </div>
      </fieldset>
      <fieldset disabled={!ready || saving || !!savedAttempt.current}>
        <legend>¿Con qué seguridad? <span className="muted">Obligatorio</span></legend>
        <div className="confidence" role="radiogroup" aria-label="Seguridad">
          {([['segura', 'Segura'], ['dudo', 'Dudo'], ['azar', 'Azar']] as const).map(([value, label]) => (
            <button type="button" key={value} role="radio" aria-checked={confidence === value}
              className={confidence === value ? 'selected' : ''} onClick={() => setConfidence(value)}>{label}</button>
          ))}
        </div>
      </fieldset>
      <p className="muted small">{onSaved ? 'Guarda tu respuesta y seguridad. Verás el resultado al terminar el simulacro.' : 'Marca una respuesta o déjala en blanco y registra tu seguridad para ver la solución.'}</p>
      {error && <p role="alert" className="warning">{error}</p>}
      <div className="question-action">
        <button type="button" className="primary full-width" disabled={!ready || answer === undefined || !confidence || saving} onClick={() => void submit()}>
          {saving ? 'Guardando…' : onSaved ? 'Guardar y seguir →' : 'Ver solución →'}
        </button>
      </div>
    </article>
  );
}
