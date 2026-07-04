'use client';

import { useEffect, useState } from 'react';
import type { ReviewCard as ReviewCardData, FsrsRating } from '@/lib/schemas/study';
import { cn } from '@/lib/utils/cn';

interface RatingConfig {
  rating: FsrsRating;
  label: string;
  key: string;
  className: string;
}

const RATINGS: RatingConfig[] = [
  { rating: 1, label: 'Otra vez', key: '1', className: 'bg-rating-again text-white' },
  { rating: 2, label: 'Difícil', key: '2', className: 'bg-rating-hard text-black' },
  { rating: 3, label: 'Bien', key: '3', className: 'bg-rating-good text-black' },
  { rating: 4, label: 'Fácil', key: '4', className: 'bg-rating-easy text-white' },
];

interface ReviewCardProps {
  card: ReviewCardData;
  onRate: (rating: FsrsRating) => void;
}

/**
 * Tarjeta de repaso FSRS con flip y rating 1-4.
 * Atajos de teclado: Espacio/Enter = voltear; 1-4 = calificar (tras voltear).
 */
export function ReviewCard({ card, onRate }: ReviewCardProps) {
  const [revealed, setRevealed] = useState(false);

  // Reinicia el estado al cambiar de tarjeta.
  useEffect(() => {
    setRevealed(false);
  }, [card.card_id]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (!revealed) {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          setRevealed(true);
        }
        return;
      }
      const match = RATINGS.find((r) => r.key === event.key);
      if (match) {
        event.preventDefault();
        onRate(match.rating);
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [revealed, onRate]);

  return (
    <div className="flex flex-col gap-6">
      <div
        className="min-h-64 rounded-card border border-border bg-surface p-8"
        aria-live="polite"
      >
        {card.specialty ? (
          <span className="mb-3 inline-block rounded-full bg-surface-elevated px-3 py-1 text-xs font-medium text-text-muted">
            {card.specialty}
          </span>
        ) : null}

        <div className="text-xl font-medium text-text">{card.front}</div>

        {revealed ? (
          <>
            <hr className="my-6 border-border" />
            <div className="text-lg text-text">{card.back}</div>
          </>
        ) : null}
      </div>

      {!revealed ? (
        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="h-14 rounded-button bg-primary text-lg font-medium text-primary-foreground transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-accent"
        >
          Mostrar respuesta <span className="text-sm opacity-80">(Espacio)</span>
        </button>
      ) : (
        <div
          role="group"
          aria-label="Calificación de la tarjeta"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          {RATINGS.map(({ rating, label, key, className }) => (
            <button
              key={rating}
              type="button"
              onClick={() => onRate(rating)}
              className={cn(
                'flex h-16 flex-col items-center justify-center rounded-button font-semibold transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-accent',
                className,
              )}
            >
              <span>{label}</span>
              <span className="text-xs font-normal opacity-80">Tecla {key}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
