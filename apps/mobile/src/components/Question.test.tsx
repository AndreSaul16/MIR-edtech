import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { db, draftKey, getState, setState } from '../db';
import { sampleContent } from '../content';
import { Question } from './Question';

const question = sampleContent.questions[1];

beforeEach(async () => { await db.intentos.clear(); await db.estado.clear(); });

function mount() {
  return render(<MemoryRouter initialEntries={[`/pregunta/${question.id}`]}><Routes>
    <Route path="/pregunta/:id" element={<Question question={question} source="demo" />} />
    <Route path="/solucion/:id/:attemptId" element={<h1>Solución guardada</h1>} />
  </Routes></MemoryRouter>);
}

describe('answer flow', () => {
  it('no enseña la asignatura ni el tema antes de contestar', () => {
    mount();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`Pregunta ${question.num}`);
    expect(screen.queryByText(question.asignatura)).not.toBeInTheDocument();
    expect(screen.queryByText(question.tema)).not.toBeInTheDocument();
  });
  it('no cuenta el tiempo con la app en segundo plano', async () => {
    let ahora = 0; vi.spyOn(performance, 'now').mockImplementation(() => ahora);
    const oculta = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const pasar = (hidden: boolean) => { oculta.mockReturnValue(hidden); document.dispatchEvent(new Event('visibilitychange')); };
    mount(); await waitFor(() => expect(screen.getByRole('radio', { name: 'Dudo' })).toBeEnabled());
    ahora = 4000; pasar(true); ahora = 600_000; pasar(false); ahora = 603_000;
    await userEvent.click(screen.getByRole('radio', { name: /En blanco/ })); await userEvent.click(screen.getByRole('radio', { name: 'Dudo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ver solución →' })); await screen.findByRole('heading', { name: 'Solución guardada' });
    expect((await db.intentos.toArray())[0].ms).toBe(7000);
    vi.restoreAllMocks();
  });

  it('requires an answer AND a confidence mark, then saves elapsed time before navigating', async () => {
    const user = userEvent.setup();
    mount();
    const submit = screen.getByRole('button', { name: 'Ver solución →' });
    expect(submit).toBeDisabled();
    expect(screen.queryByText('Solución guardada')).not.toBeInTheDocument();
    const option = screen.getByRole('radio', { name: /2\. Obstructivo/ });
    await waitFor(() => expect(option).toBeEnabled());
    await user.click(option);
    expect(submit).toBeDisabled();
    expect(await db.intentos.count()).toBe(0);
    await user.click(screen.getByRole('radio', { name: 'Dudo' }));
    expect(submit).toBeEnabled();
    await user.click(submit);
    expect(await screen.findByRole('heading', { name: 'Solución guardada' })).toBeInTheDocument();
    const attempts = await db.intentos.toArray();
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({ preguntaId: question.id, elegida: 2, seguridad: 'dudo', pendiente: 1, modo: 'practica' });
    expect(attempts[0].ms).toBeGreaterThan(0);
    expect(await getState(draftKey('demo', question.id, 'practica'))).toBeUndefined();
  });

  it('requires a confidence mark even for an explicit blank', async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(screen.getByRole('radio', { name: /En blanco/ })).toBeEnabled());
    await user.click(screen.getByRole('radio', { name: 'Azar' }));
    expect(screen.getByRole('button', { name: 'Ver solución →' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: /En blanco/ }));
    await user.click(screen.getByRole('button', { name: 'Ver solución →' }));
    await screen.findByRole('heading', { name: 'Solución guardada' });
    expect((await db.intentos.toArray())[0].elegida).toBeNull();
  });

  it('restores the draft and elapsed time after leaving and returning', async () => {
    const fingerprint = JSON.stringify([question.enunciado, question.opciones, question.correcta]);
    await setState(draftKey('demo', question.id, 'practica'), { fingerprint, elegida: 3, seguridad: 'segura', elapsedMs: 2000 });
    const view = mount();
    const selected = screen.getByRole('radio', { name: /3\. Difusión/ });
    await waitFor(() => expect(selected).toHaveAttribute('aria-checked', 'true'));
    expect(screen.getByRole('radio', { name: 'Segura' })).toHaveAttribute('aria-checked', 'true');
    await act(async () => { view.unmount(); });
    mount();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ver solución →' })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'Ver solución →' }));
    await screen.findByRole('heading', { name: 'Solución guardada' });
    expect((await db.intentos.toArray())[0].ms).toBeGreaterThanOrEqual(2000);
  });

  it('does not restore an old draft if the question or key changed', async () => {
    await setState(draftKey('demo', question.id, 'practica'), { fingerprint: 'old content', elegida: 1, seguridad: 'segura', elapsedMs: 2000 });
    mount();
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Segura' })).toBeEnabled());
    expect(screen.getByRole('radio', { name: 'Segura' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('button', { name: 'Ver solución →' })).toBeDisabled();
  });

  it('keeps the solution hidden when saving fails and supports retry without duplicate events', async () => {
    const user = userEvent.setup();
    mount();
    await waitFor(() => expect(screen.getByRole('radio', { name: /En blanco/ })).toBeEnabled());
    await user.click(screen.getByRole('radio', { name: /En blanco/ }));
    await user.click(screen.getByRole('radio', { name: 'Dudo' }));
    vi.spyOn(db.intentos, 'add').mockRejectedValueOnce(new Error('Disk full'));
    await user.click(screen.getByRole('button', { name: 'Ver solución →' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se ha guardado');
    expect(screen.queryByText('Solución guardada')).not.toBeInTheDocument();
    expect(await db.intentos.count()).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Ver solución →' }));
    await screen.findByRole('heading', { name: 'Solución guardada' });
    expect(await db.intentos.count()).toBe(1);
  });
});
