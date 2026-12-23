import { Fragment } from 'react';
import { BookText, ShieldCheck } from 'lucide-react';
import type { GeneratedDocument } from '@/lib/schemas/documents';

/** Convierte `**negrita**` dentro de una línea de texto a nodos React (sin HTML crudo). */
function renderInline(text: string, keyPrefix: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter((part) => part.length > 0);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={`${keyPrefix}-${index}`} className="font-semibold text-text">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={`${keyPrefix}-${index}`}>{part}</Fragment>;
  });
}

/**
 * Render minimalista de Markdown a JSX (sin librerías externas): soporta encabezados
 * `#`/`##`/`###`, listas `-`/`*`, negrita `**texto**` y párrafos. Suficiente para el
 * contenido generado por ai-gen-svc (resúmenes, study sheets, mapas conceptuales en texto).
 */
function renderMarkdown(markdown: string) {
  const lines = markdown.split('\n');
  const blocks: React.ReactNode[] = [];
  let listBuffer: string[] = [];

  const flushList = (key: string) => {
    if (listBuffer.length === 0) return;
    blocks.push(
      <ul key={key} className="ml-5 list-disc space-y-1 text-text">
        {listBuffer.map((item, i) => (
          <li key={i}>{renderInline(item, `${key}-li-${i}`)}</li>
        ))}
      </ul>,
    );
    listBuffer = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    const key = `b-${index}`;

    if (line.length === 0) {
      flushList(`${key}-list`);
      return;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      flushList(`${key}-list`);
      const level = (heading[1] ?? '#').length;
      const content = heading[2] ?? '';
      if (level === 1) {
        blocks.push(
          <h2 key={key} className="font-display text-xl font-bold text-text">
            {renderInline(content, key)}
          </h2>,
        );
      } else if (level === 2) {
        blocks.push(
          <h3 key={key} className="font-display text-lg font-semibold text-text">
            {renderInline(content, key)}
          </h3>,
        );
      } else {
        blocks.push(
          <h4 key={key} className="font-display text-base font-semibold text-text">
            {renderInline(content, key)}
          </h4>,
        );
      }
      return;
    }

    const bullet = /^[-*]\s+(.*)$/.exec(line);
    if (bullet) {
      listBuffer.push(bullet[1] ?? '');
      return;
    }

    flushList(`${key}-list`);
    blocks.push(
      <p key={key} className="text-text">
        {renderInline(line, key)}
      </p>,
    );
  });

  flushList('trailing-list');
  return blocks;
}

export interface DocumentViewerProps {
  document: GeneratedDocument;
}

/** Visor del contenido Markdown de un documento, con sus citas trazables. */
export function DocumentViewer({ document }: DocumentViewerProps) {
  const content = renderMarkdown(document.content_markdown);

  return (
    <article className="flex flex-col gap-4">
      {document.nli_verified ? (
        <span className="inline-flex w-fit items-center gap-1 rounded-button bg-primary/15 px-2.5 py-1 text-xs font-medium text-primary">
          <ShieldCheck className="size-3.5" aria-hidden />
          Contenido verificado (NLI)
        </span>
      ) : null}

      <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5">{content}</div>

      {document.citations.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-card border border-border bg-surface p-5">
          <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-text">
            <BookText className="size-4 text-accent" aria-hidden />
            Fuentes
          </h3>
          <ul className="flex flex-col gap-1 text-sm text-text-muted">
            {document.citations.map((c, i) => (
              <li key={i}>
                {c.source ?? 'Fuente'}
                {c.section ? ` — ${c.section}` : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  );
}
