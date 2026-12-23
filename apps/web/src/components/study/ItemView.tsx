import { CheckCircle2, XCircle } from 'lucide-react';
import type { ItemDetail } from '@/lib/schemas/recommendation';
import { Card, CardContent, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { cn } from '@/lib/utils/cn';

export interface ItemViewProps {
  item: ItemDetail;
}

/**
 * Vista de referencia de un ítem individual: enunciado, opciones y explicación.
 * Presentacional (no interactivo) — para consultar un ítem, no para responderlo en examen.
 */
export function ItemView({ item }: ItemViewProps) {
  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-3">
        {item.specialty ? <Badge variant="outline">{item.specialty}</Badge> : null}
        <p className="text-lg font-medium text-text">{item.stem}</p>
      </Card>

      <div className="flex flex-col gap-2">
        {item.options.map((option) => {
          const isCorrect = option.id === item.correct_option_id;
          return (
            <div
              key={option.id}
              className={cn(
                'flex items-center gap-3 rounded-button border p-4',
                isCorrect ? 'border-success bg-success/10' : 'border-border bg-surface',
              )}
            >
              {isCorrect ? (
                <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
              ) : (
                <XCircle className="size-5 shrink-0 text-text-muted/40" aria-hidden />
              )}
              <span className="text-text">{option.text}</span>
            </div>
          );
        })}
      </div>

      {item.explanation ? (
        <Card>
          <CardTitle>Explicación</CardTitle>
          <CardContent className="mt-2 text-text-muted">{item.explanation}</CardContent>
        </Card>
      ) : null}
    </div>
  );
}
