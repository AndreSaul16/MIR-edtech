import { useRef, useState } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { useExtras } from '../app/ContentProvider';
import { imageUrl } from '../content';

function ZoomImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p role="status">Imagen no disponible. Conéctate para descargarla si aún no está guardada.</p>;
  return (
    <TransformWrapper minScale={1} maxScale={6} doubleClick={{ mode: 'toggle', step: 1 }}>
      {({ zoomIn, zoomOut, resetTransform }) => (
        <>
          <TransformComponent wrapperClass="image-viewport" contentClass="image-content">
            <img className="clinical-image" src={imageUrl(src)} alt={alt} onError={() => setFailed(true)} draggable={false} />
          </TransformComponent>
          <div className="zoom-controls" aria-label="Controles de imagen">
            <button type="button" onClick={() => zoomOut()} aria-label="Alejar imagen">−</button>
            <button type="button" onClick={() => zoomIn()} aria-label="Acercar imagen">+</button>
            <button type="button" onClick={() => resetTransform()}>Restablecer</button>
          </div>
        </>
      )}
    </TransformWrapper>
  );
}

/** Imágenes de la pregunta a pantalla completa. El botón que la abre lo pone quien la usa. */
export function useImagenGrande(questionId: string, lamina: string) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [vista, setVista] = useState<'recorte' | 'lamina'>();
  const recortes = useExtras().recortes[questionId] ?? [];
  const abrir = (cual: 'recorte' | 'lamina') => { setVista(cual); dialog.current?.showModal(); };
  const fuentes = vista === 'recorte' && recortes.length ? recortes : [lamina];
  return {
    recortes, abrir,
    dialogo: (
      <dialog ref={dialog} className="image-dialog" onClose={() => setVista(undefined)} aria-label={vista === 'lamina' ? 'Lámina completa' : 'Imagen a pantalla completa'}>
        <div className="dialog-heading">
          <strong>{vista === 'lamina' && recortes.length ? 'Lámina completa' : 'Imagen'} · {questionId}</strong>
          <button type="button" autoFocus onClick={() => dialog.current?.close()}>Cerrar ✕</button>
        </div>
        {vista && fuentes.map((src) => <ZoomImage key={src} src={src} alt={`Imagen ampliada de la pregunta ${questionId}`} />)}
      </dialog>
    ),
  };
}

export function QuestionImage({ src, questionId }: { src: string; questionId: string }) {
  const { recortes, abrir, dialogo } = useImagenGrande(questionId, src);
  return (
    <figure className="question-image card">
      {(recortes.length ? recortes : [src]).map((imagen, i) => <ZoomImage key={imagen} src={imagen} alt={`Imagen adjunta de la pregunta ${questionId}${recortes.length > 1 ? ` (${i + 1} de ${recortes.length})` : ''}`} />)}
      <button type="button" className="secondary full-width" onClick={() => abrir('recorte')}>Abrir a pantalla completa ↗</button>
      {recortes.length > 0 && <button type="button" className="text-button full-width" onClick={() => abrir('lamina')}>Ver lámina completa</button>}
      {dialogo}
    </figure>
  );
}
