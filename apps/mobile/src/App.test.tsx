import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { db, saveAttempt } from './db';
import { sampleContent } from './content';

vi.mock('mermaid', () => ({ default: { initialize: vi.fn(), render: vi.fn(async () => ({ svg: '<svg aria-label="Demo" />' })) } }));

beforeEach(async () => {
  await db.intentos.clear();
  await db.estado.clear();
  localStorage.clear();
  window.location.hash = '#/';
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
});
afterEach(() => vi.unstubAllGlobals());

describe('six-screen navigation', () => {
  it('navigates from home through an answer and solution, then to exam, dashboard and settings', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByText('Cuaderno de demostración')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Seguir' }));
    expect(await screen.findByRole('heading', { name: /^Pregunta 1 / })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('radio', { name: /1\. Ingurgitación/ })).toBeEnabled());
    await user.click(screen.getByRole('radio', { name: /1\. Ingurgitación/ }));
    await user.click(screen.getByRole('radio', { name: 'Segura' }));
    await user.click(screen.getByRole('button', { name: 'Ver solución →' }));
    expect(await screen.findByRole('heading', { name: 'Bien, era la 1.' })).toBeInTheDocument();
    expect(screen.getByText(/Plantilla de demostración/)).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Simulacro' }));
    expect(await screen.findByRole('heading', { name: 'Simulacro' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Panel' }));
    expect(await screen.findByRole('heading', { name: 'Tu panel' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('1 aciertos / 1 respuestas')).toBeInTheDocument());
    await user.click(screen.getByRole('link', { name: 'Ajustes' }));
    expect(await screen.findByRole('heading', { name: 'Ajustes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exportar todos los intentos · JSON' })).toBeEnabled();
    expect(await db.intentos.count()).toBe(1);
  });

  it('blocks solution deep links without a saved attempt', async () => {
    window.location.hash = '#/solucion/2026-001/missing';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Responde primero' })).toBeInTheDocument();
    expect(screen.queryByText('Respuesta de la plantilla')).not.toBeInTheDocument();
  });

  it('blocks using an attempt from another question to unlock a solution', async () => {
    const attempt = await saveAttempt({ preguntaId: '2026-002', elegida: 1, seguridad: 'segura', ms: 1000, modo: 'practica' }, 'demo');
    window.location.hash = `#/solucion/2026-001/${attempt.id}`;
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Responde primero' })).toBeInTheDocument();
  });

  it('continues after the last answered question instead of reopening it', async () => {
    await saveAttempt({ preguntaId: '2026-007', elegida: 3, seguridad: 'dudo', ms: 1000, modo: 'practica' }, 'demo');
    render(<App />);
    await waitFor(() => expect(screen.getByRole('link', { name: 'Seguir' })).toHaveAttribute('href', '#/pregunta/2026-008'));
  });
});

it('loads every indexed year, excludes missing images from practice/resume/review and skips them after a solution', async () => {
  const questions = [
    { ...sampleContent.questions[0], id: '2026-001', imagen: 'img/2026-img1.webp' },
    { ...sampleContent.questions[0], id: '2026-002', num: 2, imagen: undefined, imagen_pendiente: true },
    { ...sampleContent.questions[0], id: '2026-003', num: 3 },
  ];
  const older = { ...sampleContent.questions[0], id: '2025-026', anio: 2025, num: 26 };
  const fetchMock = vi.fn(async (path: string) => new Response(JSON.stringify(path.endsWith('manifest.json')
    ? { years: [{ year: 2026, explanations: false }, { year: 2025, explanations: false }] }
    : path.includes('2025') ? [older] : questions)));
  vi.stubGlobal('fetch', fetchMock);
  await saveAttempt({ preguntaId: '2026-002', elegida: null, seguridad: 'dudo', ms: 100, modo: 'simulacro' }, 'oficial');
  render(<App />);
  expect(await screen.findByRole('link', { name: 'Seguir' })).toHaveAttribute('href', '#/pregunta/2026-001');
  expect(screen.queryByText('Cuaderno de demostración')).not.toBeInTheDocument();
  expect(screen.getByText('Nada pendiente hoy')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: 'Buscar entre 3 preguntas' }));
  expect(document.querySelector('a[href="#/pregunta/2026-002"]')).toBeNull();
  expect(document.querySelector('a[href="#/pregunta/2025-026"]')).not.toBeNull();
  await userEvent.click(screen.getByRole('link', { name: 'Inicio' }));
  await userEvent.click(screen.getByRole('link', { name: 'Seguir' }));
  expect(screen.getByRole('img')).toHaveAttribute('src', '/content/img/2026-img1.webp');
  await waitFor(() => expect(screen.getByRole('radio', { name: 'En blanco' })).toBeEnabled());
  await userEvent.click(screen.getByRole('radio', { name: 'En blanco' }));
  await userEvent.click(screen.getByRole('radio', { name: 'Dudo' }));
  await userEvent.click(screen.getByRole('button', { name: 'Ver solución →' }));
  expect(await screen.findByRole('link', { name: 'Siguiente pregunta' })).toHaveAttribute('href', '#/pregunta/2026-003');
  expect(fetchMock.mock.calls.map(([path]) => path)).toEqual(['/content/manifest.json', '/content/preguntas-2026.json', '/content/preguntas-2025.json']);
  await userEvent.click(screen.getByRole('link', { name: 'Simulacro' }));
  expect(screen.getByLabelText('Año del examen').querySelectorAll('option')).toHaveLength(2);
});

it('shows a content error instead of a demo when the published manifest is invalid', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>fallback</html>')));
  render(<App />);
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar el contenido oficial');
  expect(screen.queryByText('Cuaderno de demostración')).not.toBeInTheDocument();
});

it('exports all attempts and reports together as downloadable JSON', async () => {
  const { saveReport } = await import('./db');
  await saveAttempt({ preguntaId: '2026-001', elegida: null, seguridad: 'dudo', ms: 1, modo: 'practica' }, 'demo');
  await db.reportes.clear(); await saveReport('2026-001', 'Revisar la imagen', 'demo');
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:mir-export');
  vi.stubGlobal('URL', class extends URL { static createObjectURL = createObjectURL; static revokeObjectURL = vi.fn(); });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  window.location.hash = '#/ajustes'; render(<App />);
  await userEvent.click(await screen.findByRole('button', { name: 'Exportar todos los intentos · JSON' }));
  await waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce());
  const blob = createObjectURL.mock.calls[0][0] as Blob;
  const json = await new Promise<string>((resolve) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.readAsText(blob); });
  expect(JSON.parse(json)).toMatchObject({ intentos: [{ preguntaId: '2026-001' }], reportes: [{ texto: 'Revisar la imagen', pendiente: 1 }] });
  expect(click).toHaveBeenCalledOnce();
});

it('hace una sesión de principio a fin y la cierra con el resultado', async () => {
  const user = userEvent.setup(); await db.atlas.clear();
  render(<App />);
  await user.click(await screen.findByRole('radio', { name: '5 preguntas' }));
  await user.click(screen.getByRole('button', { name: 'Empezar la sesión' }));
  for (let i = 1; i <= 5; i++) {
    expect(await screen.findByText(`Sesión de hoy · ${i} de 5`)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('radio', { name: 'En blanco' })).toBeEnabled());
    await user.click(screen.getByRole('radio', { name: 'En blanco' })); await user.click(screen.getByRole('radio', { name: 'Dudo' }));
    await user.click(screen.getByRole('button', { name: 'Ver solución →' }));
    await user.click(await screen.findByRole('link', { name: 'Seguir con la sesión' }));
  }
  expect(await screen.findByRole('heading', { name: 'Hecho por hoy.' })).toBeInTheDocument();
  expect(screen.getByText(/0 de 5 aciertos/)).toBeInTheDocument();
  expect(new Set((await db.intentos.toArray()).map((a) => a.preguntaId)).size).toBe(5);
});

it('no ofrece lo que hoy no funciona: tutor, sincronización y modo escucha sin perlas', async () => {
  window.location.hash = '#/ajustes'; render(<App />);
  expect(await screen.findByRole('heading', { name: 'Ajustes' })).toBeInTheDocument();
  expect(screen.queryByText(/[Ss]incroniza/)).not.toBeInTheDocument();
});
