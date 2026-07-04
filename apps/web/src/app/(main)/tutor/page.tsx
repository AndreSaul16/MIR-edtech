import type { Metadata } from 'next';
import { Sparkles } from 'lucide-react';
import { TutorChatContainer } from '@/components/tutor/TutorChatContainer';

export const metadata: Metadata = { title: 'Tutor IA' };

export default function TutorPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-text">
          <Sparkles className="size-6 text-primary" aria-hidden />
          Tutor IA
        </h1>
        <p className="text-text-muted">
          Respuestas ancladas a fuentes oficiales con citas trazables y
          verificación NLI anti-alucinación.
        </p>
      </div>
      <TutorChatContainer />
    </div>
  );
}
