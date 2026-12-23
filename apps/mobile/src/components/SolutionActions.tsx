import { useState } from 'react';
import { saveReport, type ContentSource } from '../db';
import { supabase } from '../sync/client';

export type TutorMessage = { role: 'user' | 'assistant'; content: string };
export async function askTutor(preguntaId: string, mensajes: TutorMessage[]) {
  if (!supabase) throw new Error('El tutor estará disponible cuando configures tu cuenta. Puedes seguir practicando sin conexión.');
  if (!navigator.onLine) throw new Error('Estás sin conexión. Conservamos tu conversación; vuelve a enviar cuando tengas red.');
  const { data, error } = await supabase.functions.invoke('tutor', { body: { preguntaId, mensajes } });
  if (error) throw new Error('El tutor no está disponible o has alcanzado el límite diario. Inténtalo más tarde.');
  if (typeof data?.respuesta !== 'string') throw new Error('El tutor no ha devuelto una respuesta. Inténtalo de nuevo.');
  return data as { respuesta: string; restantes?: number };
}

export function SolutionActions({ questionId, source }: { questionId: string; source: ContentSource }) {
  const [reportOpen, setReportOpen] = useState(false);
  const [text, setText] = useState('');
  const [reportNotice, setReportNotice] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [chatError, setChatError] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [remaining, setRemaining] = useState<number>();
  return <>
    <button type="button" className="secondary" aria-expanded={reportOpen} onClick={() => setReportOpen(!reportOpen)}>Esto no cuadra</button>
    {reportOpen && <form className="card stack" onSubmit={(event) => {
      event.preventDefault();
      if (reportBusy) return;
      setReportBusy(true);
      void saveReport(questionId, text, source).then(() => {
        setReportNotice(source === 'demo' ? 'Reporte guardado localmente. Los reportes de demostración no se envían.' : 'Reporte guardado. Se enviará cuando haya conexión y sesión.');
        setReportOpen(false); setText('');
      }).catch(() => setReportNotice('No se pudo guardar. Inténtalo de nuevo.')).finally(() => setReportBusy(false));
    }}><label htmlFor="report-text">¿Qué no cuadra? (opcional)</label><textarea id="report-text" maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} />
      <button className="primary" disabled={reportBusy}>Guardar reporte</button></form>}
    {reportNotice && <p role="status">{reportNotice}</p>}
    <button type="button" className="secondary" aria-expanded={chatOpen} onClick={() => setChatOpen(!chatOpen)}>Preguntar al tutor</button>
    {chatOpen && <section className="card"><h2>Tutor</h2><p className="small muted">La plantilla oficial decide la respuesta. El tutor te ayuda a entenderla.</p>
      {source === 'demo' ? <p role="status">El tutor requiere una pregunta oficial. Esta es una demostración.</p>
        : !supabase ? <p role="status">El tutor estará disponible cuando configures tu cuenta. Puedes seguir practicando sin conexión.</p>
        : <><div role="log" aria-label="Conversación con el tutor" aria-live="polite">{messages.map((m, i) => <p key={i}><strong>{m.role === 'user' ? 'Tú' : 'Tutor'}:</strong> {m.content}</p>)}</div>
          {remaining !== undefined && <p role="status">Te quedan {remaining} mensajes hoy.</p>}
          <form className="stack" onSubmit={(event) => {
            event.preventDefault();
            if (chatBusy || !draft.trim() || remaining === 0) return;
            const next: TutorMessage[] = [...messages, { role: 'user', content: draft.trim() }];
            setChatBusy(true); setChatError('');
            void askTutor(questionId, next).then((result) => {
              setMessages([...next, { role: 'assistant', content: result.respuesta }]);
              setRemaining(result.restantes); setDraft('');
            }).catch((error: Error) => setChatError(error.message)).finally(() => setChatBusy(false));
          }}><label htmlFor="tutor-message">Tu duda</label><textarea id="tutor-message" value={draft} maxLength={4000} onChange={(e) => setDraft(e.target.value)} />
            <button className="primary" disabled={chatBusy || !draft.trim() || remaining === 0}>{chatBusy ? 'Consultando…' : 'Enviar al tutor'}</button></form>
          {chatError && <p role="alert">{chatError}</p>}
        </>}
    </section>}
  </>;
}
