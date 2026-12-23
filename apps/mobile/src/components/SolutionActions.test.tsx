import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db';
import { SolutionActions } from './SolutionActions';
const invoke = vi.hoisted(() => vi.fn());
vi.mock('../sync/client', () => ({ supabase: { functions: { invoke } } }));
beforeEach(async () => { await db.reportes.clear(); invoke.mockReset(); });
afterEach(() => vi.unstubAllGlobals());
describe('solution actions', () => {
  it.each(['', 'La imagen no se ve'] as const)('saves a pending report locally with optional text: %s', async (text) => {
    render(<SolutionActions questionId="2026-001" source="oficial" />);
    const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Avisar de un error' }));
    if (text) await user.type(screen.getByRole('textbox', { name: /Qué no cuadra/ }), text);
    await user.click(screen.getByRole('button', { name: 'Guardar reporte' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Reporte guardado');
    expect((await db.reportes.toArray())[0]).toMatchObject({ preguntaId: '2026-001', texto: text, pendiente: 1, origen: 'oficial' });
  });
  it('sends question ID and conversation, displays the answer and remaining daily quota', async () => {
    invoke.mockResolvedValueOnce({ data: { respuesta: 'Consulta la bibliografía oficial.', restantes: 1 }, error: null })
      .mockResolvedValueOnce({ data: { respuesta: 'La plantilla mantiene la opción 1.', restantes: 0 }, error: null });
    render(<SolutionActions questionId="2026-001" source="oficial" />);
    const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Preguntar al tutor' }));
    await user.type(screen.getByLabelText('Tu duda'), '¿Por qué la opción 1?');
    await user.click(screen.getByRole('button', { name: 'Enviar al tutor' }));
    expect(await screen.findByRole('log')).toHaveTextContent('Consulta la bibliografía oficial.');
    expect(screen.getByRole('status')).toHaveTextContent('Te quedan 1 mensajes hoy');
    expect(invoke).toHaveBeenCalledWith('tutor', { body: { preguntaId: '2026-001', mensajes: [{ role: 'user', content: '¿Por qué la opción 1?' }] } });
    await user.type(screen.getByLabelText('Tu duda'), '¿Y la segunda?'); await user.click(screen.getByRole('button', { name: 'Enviar al tutor' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Te quedan 0 mensajes hoy'));
    expect(invoke.mock.calls[1][1].body.mensajes).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Enviar al tutor' })).toBeDisabled();
  });
  it('keeps the draft and shows friendly errors offline and on server failure', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    render(<SolutionActions questionId="2026-001" source="oficial" />);
    const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Preguntar al tutor' }));
    await user.type(screen.getByLabelText('Tu duda'), 'Mi duda'); await user.click(screen.getByRole('button', { name: 'Enviar al tutor' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('sin conexión'); expect(invoke).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Tu duda')).toHaveValue('Mi duda');
    vi.stubGlobal('navigator', { onLine: true }); invoke.mockResolvedValueOnce({ data: null, error: new Error('500') });
    await user.click(screen.getByRole('button', { name: 'Enviar al tutor' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('no está disponible');
  });
});
