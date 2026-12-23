import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { sampleContent } from '../content';
import type { StoredAttempt } from '../db';
import { Solution } from './Solution';
import { ExplanationVisual, parsePipeTable } from './ExplanationVisual';

const question = sampleContent.questions[8];
const attempt: StoredAttempt = { id: 'attempt', preguntaId: question.id, fecha: '2026-11-07T12:00:00Z', elegida: 4, seguridad: 'azar', ms: 12345, modo: 'practica', pendiente: 1, origen: 'demo' };

describe('solution', () => {
  it('highlights the question key even if the explanation claims another answer', async () => {
    const explanation = { ...sampleContent.explanations[question.id], clave: '4' };
    render(<MemoryRouter><Solution question={question} explanation={explanation} attempt={attempt} nextId="2026-010" demo={false} /></MemoryRouter>);
    expect(screen.getByLabelText('Resultado')).toHaveTextContent('Plantilla oficial: opción 1');
    expect(screen.getByLabelText('Resultado')).toHaveTextContent('Tu respuesta: opción 4');
    const keyLabel = screen.getByText('✓ Respuesta de la plantilla');
    expect(keyLabel.closest('li')).toHaveTextContent('1. Reconocer');
    expect(screen.getByRole('note')).toHaveTextContent('Confianza baja');
    expect(screen.getByRole('note')).toHaveTextContent('Posible desactualización');
    expect(screen.getByRole('heading', { name: 'Qué mirar' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bibliografía oficial' })).toBeInTheDocument();
    expect(screen.getByText(explanation.perla)).toBeInTheDocument();
    for (const reason of Object.values(explanation.por_que_no)) expect(screen.getByText(reason)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Esto no cuadra' }));
    expect(screen.getByRole('textbox', { name: /Qué no cuadra/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Preguntar al tutor' }));
    expect(screen.getByRole('status')).toHaveTextContent('El tutor estará disponible');
  });

  it('shows annulment without highlighting any option as correct', () => {
    const annulled = sampleContent.questions[9];
    render(<MemoryRouter><Solution question={annulled} explanation={sampleContent.explanations[annulled.id]} attempt={{ ...attempt, preguntaId: annulled.id }} nextId="2026-201" demo /></MemoryRouter>);
    expect(screen.getByLabelText('Resultado')).toHaveTextContent('anulada');
    expect(screen.getByLabelText('Resultado')).toHaveTextContent('No puntúa');
    expect(screen.queryByText('✓ Respuesta de la plantilla')).not.toBeInTheDocument();
  });

  it('preserves the key when the explanation is unavailable', () => {
    render(<MemoryRouter><Solution question={question} attempt={attempt} nextId="2026-010" demo={false} /></MemoryRouter>);
    expect(screen.getByLabelText('Resultado')).toHaveTextContent('Plantilla oficial: opción 1');
    expect(screen.getByLabelText('Resultado')).toHaveTextContent('Tu respuesta: opción 4');
    expect(screen.getByText('Explicación pendiente')).toBeInTheDocument();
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
    render(<MemoryRouter><Solution question={question} explanation={explanation} attempt={attempt} nextId="2026-010" demo /></MemoryRouter>);
    expect(screen.queryByRole('note') !== null).toBe(expected);
  });

  it('opens a full-screen zoom dialog and closes it', async () => {
    render(<MemoryRouter><Solution question={question} attempt={attempt} nextId="2026-010" demo /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir a pantalla completa ↗' }));
    const dialog = screen.getByRole('dialog', { name: 'Imagen a pantalla completa' });
    expect(within(dialog).getByRole('img', { name: /Imagen ampliada/ })).toHaveAttribute('src', '/img/placeholder.svg');
    expect(within(dialog).getByRole('button', { name: 'Acercar imagen' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cerrar ✕' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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
