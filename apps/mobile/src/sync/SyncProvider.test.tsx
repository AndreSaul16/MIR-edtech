import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, saveAttempt } from '../db';
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(), onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
  signInWithOtp: vi.fn(), sync: vi.fn(),
}));
vi.mock('./client', () => ({ supabase: { auth: { getSession: mocks.getSession, onAuthStateChange: mocks.onAuthStateChange, signInWithOtp: mocks.signInWithOtp } }, SupabaseRemote: class {} }));
vi.mock('./engine', () => ({ SyncEngine: class { sync = mocks.sync; } }));
import { SyncProvider, useSync } from './SyncProvider';
function Child() { const { status } = useSync(); return <><h1>Cuaderno local</h1><p>{status}</p></>; }
beforeEach(async () => {
  await db.intentos.clear(); await db.estado.clear(); mocks.sync.mockReset().mockResolvedValue(undefined);
  mocks.getSession.mockReset().mockResolvedValue({ data: { session: { user: { id: 'student' } } } });
});
afterEach(() => vi.unstubAllGlobals());

describe('authentication and sync triggers', () => {
  it('shows magic link login when configured and no session is available', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });
    mocks.signInWithOtp.mockResolvedValue({ error: null });
    render(<SyncProvider><Child /></SyncProvider>);
    const user = userEvent.setup(); await user.type(await screen.findByLabelText('Correo electrónico'), 'student@example.invalid');
    await user.click(screen.getByRole('button', { name: 'Enviar enlace mágico' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Revisa tu correo');
    expect(mocks.signInWithOtp).toHaveBeenCalledWith(expect.objectContaining({ email: 'student@example.invalid' }));
    expect(screen.queryByRole('heading', { name: 'Cuaderno local' })).not.toBeInTheDocument();
  });
  it('syncs on open, after ten new official answers, and on reconnect', async () => {
    render(<SyncProvider><Child /></SyncProvider>);
    expect(await screen.findByRole('heading', { name: 'Cuaderno local' })).toBeInTheDocument();
    await waitFor(() => expect(mocks.sync).toHaveBeenCalledTimes(1));
    await act(async () => {
      for (let i = 0; i < 9; i++) await saveAttempt({ preguntaId: `2026-${String(i + 1).padStart(3, '0')}`, elegida: 1, seguridad: 'segura', ms: 1, modo: 'practica' }, 'oficial');
    });
    expect(mocks.sync).toHaveBeenCalledTimes(1);
    await act(async () => { await saveAttempt({ preguntaId: '2026-010', elegida: 1, seguridad: 'segura', ms: 1, modo: 'practica' }, 'oficial'); });
    await waitFor(() => expect(mocks.sync).toHaveBeenCalledTimes(2));
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(mocks.sync).toHaveBeenCalledTimes(3);
  });
});

it('keeps local practice available offline even while an expired session cannot refresh', async () => {
  vi.stubGlobal('navigator', { onLine: false });
  mocks.getSession.mockReturnValue(new Promise(() => {}));
  render(<SyncProvider><Child /></SyncProvider>);
  expect(await screen.findByRole('heading', { name: 'Cuaderno local' })).toBeInTheDocument();
  expect(mocks.sync).not.toHaveBeenCalled();
});
