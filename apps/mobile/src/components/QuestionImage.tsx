import { useRef, useState } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { imageUrl } from '../content';

function ZoomImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p role="status">Imagen no disponible. Conéctate para descargarla si aún no está guardada.</p>;
  return (
    <TransformWrapper minScale={1} maxScale={6} doubleClick={{ mode: 'toggle', step: 1 }}>
      {({ zoomIn, zoomOut, resetTransform }) => (
        <>
          <div className="zoom-controls" aria-label="Controles de imagen">
            <button type="button" onClick={() => zoomOut()} aria-label="Alejar imagen">−</button>
            <button type="button" onClick={() => zoomIn()} aria-label="Acercar imagen">+</button>
            <button type="button" onClick={() => resetTransform()}>Restablecer</button>
          </div>
          <TransformComponent wrapperClass="image-viewport" contentClass="image-content">
            <img className="clinical-image" src={imageUrl(src)} alt={alt} onError={() => setFailed(true)} draggable={false} />
          </TransformComponent>
        </>
      )}
    </TransformWrapper>
  );
}

export function QuestionImage({ src, questionId }: { src: string; questionId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <figure className="question-image card">
      <figcaption>Imagen de la pregunta · Pellizca para ampliar</figcaption>
      <ZoomImage src={src} alt={`Imagen adjunta de la pregunta ${questionId}`} />
      <button type="button" className="secondary full-width" onClick={() => {
        setOpen(true);
        dialog.current?.showModal();
      }}>Abrir a pantalla completa ↗</button>
      <dialog ref={dialog} className="image-dialog" onClose={() => setOpen(false)} aria-label="Imagen a pantalla completa">
        <div className="dialog-heading">
          <strong>Imagen · {questionId}</strong>
          <button type="button" autoFocus onClick={() => dialog.current?.close()}>Cerrar ✕</button>
        </div>
        {open && <ZoomImage src={src} alt={`Imagen ampliada de la pregunta ${questionId}`} />}
      </dialog>
    </figure>
  );
}
