import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sampleContent } from '../content';
import { replayReview } from '../lib/review';
import { Listen } from './Listen';
const questions = sampleContent.questions.slice(0, 2);
const queue = replayReview(questions, questions.map((q, i) => ({ id: String(i), preguntaId: q.id, fecha: `2026-11-07T10:0${i}:00Z`, elegida: null, seguridad: 'dudo', ms: 1, modo: 'repaso' })));
afterEach(() => vi.unstubAllGlobals());

describe('listening', () => {
  it('reads failed perlas in queue order using a Spanish voice, pauses/resumes, advances and cancels on exit', async () => {
    const spoken: SpeechSynthesisUtterance[] = [];
    const spanish = { lang: 'es-ES', localService: true } as SpeechSynthesisVoice;
    const synth = { speak: vi.fn((value) => spoken.push(value)), pause: vi.fn(), resume: vi.fn(), cancel: vi.fn(), getVoices: () => [spanish], speaking: true };
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', class { text: string; constructor(text: string) { this.text = text; } });
    const view = render(<Listen queue={queue} explanations={sampleContent.explanations} />);
    const user = userEvent.setup(); await user.click(screen.getByRole('button', { name: 'Reproducir' }));
    expect(spoken[0]).toMatchObject({ text: sampleContent.explanations[questions[0].id].perla, lang: 'es-ES', voice: spanish });
    await user.click(screen.getByRole('button', { name: 'Pausar' })); expect(synth.pause).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Continuar lectura' })); expect(synth.resume).toHaveBeenCalledOnce();
    expect(synth.speak).toHaveBeenCalledOnce();
    await act(async () => { spoken[0].onend?.(new Event('end') as SpeechSynthesisEvent); });
    await waitFor(() => expect(synth.speak).toHaveBeenCalledTimes(2));
    expect(spoken[1].text).toBe(sampleContent.explanations[questions[1].id].perla);
    expect(screen.getByRole('button', { name: 'Siguiente perla →' })).toBeDisabled();
    view.unmount(); expect(synth.cancel).toHaveBeenCalled();
  });
  it('explains unsupported speech browsers', () => {
    render(<Listen queue={queue} explanations={sampleContent.explanations} />);
    expect(screen.getByRole('status')).toHaveTextContent('no admite lectura');
  });
});
