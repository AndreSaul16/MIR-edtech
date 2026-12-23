import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { sampleContent } from '../content';
import { ContentContext } from '../app/ContentProvider';
import { db, type StoredAttempt } from '../db';
import { organoPorId } from '../features/atlas/organos';
import { Solution } from './Solution';
import { ExplanationVisual, parsePipeTable } from './ExplanationVisual';

const question = sampleContent.questions[8];
const attempt: StoredAttempt = { id: 'attempt', preguntaId: question.id, fecha: '2026-11-07T12:00:00Z', elegida: 4, seguridad: 'azar', ms: 12345, modo: 'practica', pendiente: 1, origen: 'demo' };

const siguiente = { a: '/pregunta/2026-010', texto: 'Siguiente pregunta' };

describe('solution', () => {
  it('highlights the question key even if the explanation claims another answer', async () => {
    const explanation = { ...sampleContent.explanations[question.id], clave: '4' };
    render(<MemoryRouter><Solution question={question} explanation={explanation} attempt={attempt} demo={false} siguiente={siguiente} /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Era la 1.' })).toBeInTheDocument();
    expect(screen.getByLabelText('Resultado')).toHaveTextContent('Marcaste la 4, al azar. −1 punto.');
    expect(screen.getByText('Respuesta de la plantilla').closest('li')).toHaveTextContent('1. Reconocer');
    expect(screen.getByText('La que marcaste').closest('li')).toHaveTextContent('4. ');
    expect(screen.getByRole('note')).toHaveTextContent('Confianza baja');
    expect(screen.getByRole('note')).toHaveTextContent('Posible desactualización');
    expect(screen.getByRole('heading', { name: 'Qué mirar' })).toBeInTheDocument();
    expect(screen.getByText('Bibliografía oficial')).toBeInTheDocument();
    expect(screen.getByText(explanation.perla)).toBeInTheDocument();
    for (const reason of Object.values(explanation.por_que_no)) expect(screen.getByText(reason)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Avisar de un error' }));
    expect(screen.getByRole('textbox', { name: /Qué no cuadra/ })).toBeInTheDocument();
    // Sin servidor configurado no se ofrece lo que no puede funcionar.
    expect(screen.queryByRole('button', { name: 'Preguntar al tutor' })).not.toBeInTheDocument();
  });

  it.each([[1, 'mañana'], [6, 'en 6 días'], [undefined, undefined]] as const)('dice cuándo vuelve de verdad: %s', (vuelve, texto) => {
    render(<MemoryRouter><Solution question={question} attempt={attempt} demo={false} siguiente={siguiente} vuelve={vuelve} /></MemoryRouter>);
    if (texto) expect(screen.getByText(`Vuelve a tu repaso ${texto}.`)).toBeInTheDocument(); else expect(screen.queryByText(/Vuelve a tu repaso/)).not.toBeInTheDocument();
  });

  it('explica que ha salido en lugar de la que tocaba repasar', () => {
    render(<MemoryRouter><Solution question={question} attempt={attempt} demo={false} siguiente={siguiente} tocaba={{ question: { ...question, id: '2022-044', anio: 2022, num: 44 }, vuelve: 3 }} /></MemoryRouter>);
    expect(screen.getByText(/en lugar de la 44 del MIR 2022.*Esa vuelve en 3 días\./)).toBeInTheDocument();
  });

  it('shows annulment without highlighting any option as correct', () => {
    const annulled = sampleContent.questions[9];
    render(<MemoryRouter><Solution question={annulled} explanation={sampleContent.explanations[annulled.id]} attempt={{ ...attempt, preguntaId: annulled.id }} demo siguiente={siguiente} /></MemoryRouter>);
    expect(screen.getByLabelText('Resultado')).toHaveTextContent('anulada');
    expect(screen.getByLabelText('Resultado')).toHaveTextContent('No puntúa');
    expect(screen.queryByText('Respuesta de la plantilla')).not.toBeInTheDocument();
  });

  it('preserves the key when the explanation is unavailable', () => {
    render(<MemoryRouter><Solution question={question} attempt={attempt} demo={false} siguiente={siguiente} /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Era la 1.' })).toBeInTheDocument();
    expect(screen.queryByText(/pendiente/i)).not.toBeInTheDocument();
    expect(screen.getByText(question.bibliografia!)).toBeInTheDocument();
  });

  it.each([
    ['baja', false, true],
    ['alta', true, true],
    ['alta', false, false],
  ] as const)('warning uses either low confidence or outdated flag: %s / %s', (confidence, outdated, expected) => {
    const explanation = {
      ...sampleContent.explanations[question.id], confianza: confidence,
      posible_desactualizada: { marca: outdated, motivo: outdated ? 'Revisar fuente' : '' },
    };
    render(<MemoryRouter><Solution question={question} explanation={explanation} attempt={attempt} demo siguiente={siguiente} /></MemoryRouter>);
    expect(screen.queryByRole('note') !== null).toBe(expected);
  });

  it('opens a full-screen zoom dialog and closes it', async () => {
    render(<MemoryRouter><Solution question={question} attempt={attempt} demo siguiente={siguiente} /></MemoryRouter>);
    await userEvent.click(screen.getByText('Enunciado y las otras opciones'));
    await userEvent.click(screen.getByRole('button', { name: 'Abrir a pantalla completa ↗' }));
    const dialog = screen.getByRole('dialog', { name: 'Imagen a pantalla completa' });
    expect(within(dialog).getByRole('img', { name: /Imagen ampliada/ })).toHaveAttribute('src', '/img/placeholder.svg');
    expect(within(dialog).getByRole('button', { name: 'Acercar imagen' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cerrar ✕' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('material curado', () => {
  const extras = { parejas: [{ ids: [question.id, 'otra'] as [string, string], cambia: 'Cambia la edad', fijate: 'Ahora la respuesta es la 3' }], enlaces3d: { [question.id]: { organo: 'pulmon', estructura: organoPorId('pulmon')!.estructuras[0].id, localizar: true } }, recortes: { [question.id]: ['/content/img/recortes/a.webp', '/content/img/recortes/b.webp'] } };
  const montar = () => render(<MemoryRouter><ContentContext.Provider value={{ ...sampleContent, questions: [question, { ...question, id: 'otra', anio: 2023, num: 45 }], extras }}><Solution question={question} attempt={attempt} demo={false} siguiente={siguiente} /></ContentContext.Provider></MemoryRouter>);
  beforeEach(() => db.intentos.clear());

  it('invita a la gemela sin destriparla y enseña la diferencia cuando ya está contestada', async () => {
    const vista = montar();
    expect(screen.getByText('Cambia la edad')).toBeInTheDocument();
    expect(screen.queryByText(/la respuesta es la 3/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Responder la gemela' })).toHaveAttribute('href', '/pregunta/otra');
    vista.unmount();
    await db.intentos.add({ ...attempt, id: 'g', preguntaId: 'otra' });
    montar();
    expect(await screen.findByText(/la respuesta es la 3/)).toBeInTheDocument();
  });
  it('de la imagen al órgano: pide localizar la estructura con la imagen a mano', () => {
    montar();
    expect(screen.getByRole('link', { name: /Ahora localízalo tú/ })).toHaveAttribute('href', `/atlas/pulmon?localiza=${extras.enlaces3d[question.id].estructura}&pregunta=${question.id}`);
  });
  it('muestra solo los recortes de la pregunta y deja ver la lámina entera', async () => {
    montar();
    await userEvent.click(screen.getByText('Enunciado y las otras opciones'));
    expect(screen.getAllByRole('img', { name: /Imagen adjunta/ }).map((i) => i.getAttribute('src'))).toEqual(extras.recortes[question.id]);
    await userEvent.click(screen.getByRole('button', { name: 'Ver lámina completa' }));
    expect(within(screen.getByRole('dialog', { name: 'Lámina completa' })).getByRole('img')).toHaveAttribute('src', '/img/placeholder.svg');
  });
});

describe('pipe table visual', () => {
  it('ignores separator rows including alignment markers and Windows newlines', () => {
    expect(parsePipeTable('| A | B |\r\n| :--- | ---: |\r\n| x | y |')).toEqual([['A', 'B'], ['x', 'y']]);
  });

  it('renders actual table semantics and keeps embedded HTML as text', () => {
    render(<ExplanationVisual visual={{ tipo: 'tabla', contenido: '| Término | Valor |\n| --- | --- |\n| <script>bad()</script> | 90 % |' }} />);
    expect(screen.getByRole('table', { name: 'Resumen visual' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Término' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '<script>bad()</script>' })).toBeInTheDocument();
    expect(document.querySelector('script')).toBeNull();
  });
});
