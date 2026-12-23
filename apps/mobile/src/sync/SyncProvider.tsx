import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { db } from '../db';
import { isExamMarker } from '../lib/simulacro';
import { supabase, SupabaseRemote } from './client';
import { SyncEngine } from './engine';

type SyncContextValue = { session: Session | null; status: string; sync: () => Promise<void>; configured: boolean };
const SyncContext = createContext<SyncContextValue>({ session: null, status: 'Modo local · sin servidor configurado', sync: async () => {}, configured: false });
export const useSync = () => useContext(SyncContext);

export function SyncProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase || !navigator.onLine);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update); window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  const [status, setStatus] = useState(supabase ? 'Preparando sincronización…' : 'Modo local · sin servidor configurado');
  const engine = useRef<SyncEngine | undefined>(undefined);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (active) { setSession(data.session); setReady(true); if (error) setStatus('No se pudo recuperar la sesión.'); }
    }).catch(() => { if (active) { setReady(true); setStatus('No se pudo recuperar la sesión.'); } });
    const { data } = supabase.auth.onAuthStateChange((_event, value) => { setSession(value); setReady(true); });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  const sync = useCallback(async () => {
    if (!engine.current) return;
    if (!navigator.onLine) { setStatus('Sin conexión · tus datos siguen guardados aquí'); return; }
    setStatus('Sincronizando…');
    try {
      await engine.current.sync();
      setStatus(`Sincronizado · ${new Date().toLocaleTimeString('es-ES')}`);
    } catch { setStatus('No se pudo sincronizar · se reintentará al reconectar'); }
  }, []);

  useEffect(() => {
    if (!session || !supabase) { engine.current = undefined; return; }
    let active = true;
    const client = supabase;
    void (async () => {
      // This PWA is single-user. Do not send an old account's local data to a new account.
      const owner = await db.estado.get('sync:owner');
      if (owner && owner.value !== session.user.id) {
        setStatus('Estos datos pertenecen a otra cuenta. Exporta y usa un perfil de navegador separado.');
        return;
      }
      if (!active) return;
      await db.estado.put({ key: 'sync:owner', value: session.user.id });
      if (!active) return;
      engine.current = new SyncEngine(db, new SupabaseRemote(client), session.user.id);
      await sync();
    })().catch(() => setStatus('No se puede acceder al almacenamiento para sincronizar.'));
    return () => { active = false; engine.current = undefined; };
  }, [session?.user.id, sync]);

  useEffect(() => {
    const onAnswer = () => {
      void db.intentos.where('pendiente').equals(1).toArray().then((rows) => {
        const official = rows.filter((a) => a.origen === 'oficial');
        if (official.filter((a) => !isExamMarker(a)).length >= 10 || official.some(isExamMarker)) void sync();
      }).catch(() => setStatus('No se pudo leer la cola de sincronización.'));
    };
    const onOnline = () => void sync();
    window.addEventListener('online', onOnline);
    window.addEventListener('mir:attempt', onAnswer);
    window.addEventListener('mir:report', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('mir:attempt', onAnswer);
      window.removeEventListener('mir:report', onOnline);
    };
  }, [sync]);
  return <SyncContext.Provider value={{ session, status, sync, configured: !!supabase }}>
    {!ready && online ? <main><p role="status">Abriendo tu cuaderno…</p></main> : supabase && !session && online ? <Login /> : children}
  </SyncContext.Provider>;
}

function Login() {
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update); window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  return <main><h1>Tu cuaderno MIR</h1><p>Recibe un enlace de acceso para sincronizar tus dos teléfonos.</p>
    <form className="stack card" onSubmit={(event) => {
      event.preventDefault();
      if (!supabase || busy) return;
      setBusy(true);
      void supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin + window.location.pathname } })
        .then(({ error }) => setNotice(error ? 'No se pudo enviar el enlace. Revisa tu correo y conexión.' : 'Revisa tu correo y abre el enlace en este teléfono.'))
        .catch(() => setNotice('No se pudo conectar. Inténtalo de nuevo.')).finally(() => setBusy(false));
    }}><label htmlFor="login-email">Correo electrónico</label><input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="primary" disabled={busy || !online}>{busy ? 'Enviando…' : 'Enviar enlace mágico'}</button>
      {!online && <p>Necesitas conexión para iniciar sesión por primera vez.</p>}
      {notice && <p role="status">{notice}</p>}
    </form></main>;
}
