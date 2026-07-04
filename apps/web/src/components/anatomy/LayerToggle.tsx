'use client';

import { Layers } from 'lucide-react';
import { useAnatomyStore } from '@/stores/anatomyStore';
import type { AnatomyLayer } from '@/lib/anatomy/types';
import { cn } from '@/lib/utils/cn';

interface LayerToggleProps {
  layers: AnatomyLayer[];
}

/**
 * Control (overlay DOM) para conmutar la visibilidad de las capas anatómicas.
 * Vive fuera del `<Canvas>`, sobre el visor.
 */
export function LayerToggle({ layers }: LayerToggleProps) {
  const visibleLayers = useAnatomyStore((s) => s.visibleLayers);
  const toggleLayer = useAnatomyStore((s) => s.toggleLayer);

  if (layers.length === 0) return null;

  return (
    <fieldset className="rounded-card border border-border bg-surface/85 p-3 backdrop-blur">
      <legend className="flex items-center gap-1.5 px-1 text-xs font-medium text-text-muted">
        <Layers className="size-3.5" aria-hidden />
        Capas
      </legend>
      <div className="flex flex-col gap-1.5">
        {layers.map((layer) => {
          const active = visibleLayers.includes(layer.id);
          return (
            <button
              key={layer.id}
              type="button"
              aria-pressed={active}
              onClick={() => toggleLayer(layer.id)}
              className={cn(
                'flex items-center gap-2 rounded-button px-3 py-1.5 text-sm font-medium transition-colors',
                'focus-visible:outline-2 focus-visible:outline-accent',
                active
                  ? 'bg-primary/15 text-primary'
                  : 'text-text-muted hover:bg-surface-elevated hover:text-text',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'size-2.5 rounded-full border',
                  active ? 'border-primary bg-primary' : 'border-border bg-transparent',
                )}
              />
              {layer.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
