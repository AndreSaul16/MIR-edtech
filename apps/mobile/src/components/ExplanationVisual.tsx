import { useEffect, useId, useRef, useState } from 'react';
import type { Explicacion } from '../types';

// Mermaid's renderer uses a shared document. Serialize renders, including StrictMode remounts.
let renderQueue: Promise<unknown> = Promise.resolve();

function Mermaid({ chart }: { chart: string }) {
  const id = `mermaid-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const target = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    const render = async () => {
      try {
        const { default: mermaid } = await import('mermaid');
        if (cancelled) return;
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral', suppressErrorRendering: true });
        const { svg } = await mermaid.render(id, chart);
        if (!cancelled && target.current) {
          // Mermaid's strict security mode sanitizes the SVG; no raw user HTML is inserted.
          target.current.innerHTML = svg;
          setStatus('ready');
        }
      } catch {
        if (!cancelled) setStatus('error');
      }
    };
    renderQueue = renderQueue.then(render, render);
    return () => { cancelled = true; };
  }, [chart, id]);
  return (
    <div className="visual" tabIndex={0} role="region" aria-label="Esquema visual">
      {status === 'loading' && <p role="status">Cargando esquema…</p>}
      {status === 'error' && <><p role="status">No se ha podido dibujar el esquema.</p><pre>{chart}</pre></>}
      <div ref={target} role="img" aria-label="Esquema de la explicación" />
    </div>
  );
}

export function parsePipeTable(content: string): string[][] {
  return content.trim().split(/\r?\n/)
    .filter((line) => line.includes('|'))
    .map((line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim()))
    .filter((row) => !row.every((cell) => /^:?-{3,}:?$/.test(cell)));
}

export function ExplanationVisual({ visual }: { visual: Explicacion['visual'] }) {
  if (visual.tipo === 'ninguno') return null;
  if (visual.tipo === 'mermaid') return <Mermaid chart={visual.contenido} />;
  const [header, ...rows] = parsePipeTable(visual.contenido);
  if (!header) return null;
  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabla de la explicación">
      <table>
        <caption>Resumen visual</caption>
        <thead><tr>{header.map((cell, index) => <th key={index} scope="col">{cell}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i}>{header.map((_, j) => <td key={j}>{row[j] ?? ''}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
