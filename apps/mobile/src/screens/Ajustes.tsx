import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { isExamMarker } from '../lib/simulacro';
import { compartirJson } from '../native/compartir';
import { supabase } from '../sync/client';
import { useSync } from '../sync/SyncProvider';

export function Ajustes() {
  const [notice, setNotice] = useState('');
  const attempts = useLiveQuery(() => db.intentos.toArray(), [], []);
  const reports = useLiveQuery(() => db.reportes.toArray(), [], []);
  const { status, sync, session, configured } = useSync();
  async function exportAttempts() {
    try {
      const all = await db.intentos.orderBy('fecha').toArray();
      const reportes = await db.reportes.orderBy('creadoEn').toArray();
      const atlas = await db.atlas.orderBy('fecha').toArray();
      const hecho = await compartirJson(`mir-intentos-${new Date().toISOString().slice(0, 10)}.json`, { intentos: all, reportes, atlas });
      setNotice(!hecho ? '' : `Exportación preparada: ${all.length} intentos y ${reportes.length} reportes de todos los modos y orígenes.`);
    } catch { setNotice('No se ha podido exportar. Comprueba el acceso al almacenamiento local.'); }
  }
  return (
    <>
      <div className="eyebrow">Tu espacio de estudio</div><h1>Ajustes</h1>
      <section className="card"><h2>Tus datos, contigo</h2><p>{attempts.filter((a) => !isExamMarker(a)).length} respuestas guardadas en este teléfono, y en ningún otro sitio.</p><p className="muted">{reports.length} reportes guardados. Exporta tus datos para conservar una copia.</p><button className="primary full-width" onClick={() => void exportAttempts()}>Exportar todos los intentos · JSON</button></section>
      <section className="card section"><h2>Apariencia</h2><p>El tema sigue el modo claro u oscuro del sistema. Las imágenes conservan sus colores originales.</p></section>
      <section className="card section"><h2>Preguntas y créditos</h2><p className="small">Preguntas, imágenes y respuestas: exámenes MIR de 2022 a 2026, Ministerio de Sanidad (fse.sanidad.gob.es), consultados el 7 de noviembre de 2026. Las imágenes están recortadas. La clasificación por temas, las parejas y los enlaces al 3D son de esta app.</p><p className="small muted">El Ministerio de Sanidad no participa en esta app ni la avala.</p></section>
      <section className="card section"><h2>Modelos 3D</h2><p className="small">Órganos: Human Reference Atlas (HuBMAP), CC BY 4.0. Cuerpo completo: BodyParts3D, © The Database Center for Life Science, CC BY 4.0, a partir de la conversión de ashemag/human-atlas. Mallas agrupadas, simplificadas, corregidas y traducidas. Letra de los títulos: Piazzolla, de Juan Pablo del Peral (Huerta Tipográfica), licencia OFL 1.1.</p><p className="small muted">Las lecciones 3D son material de estudio y están pendientes de revisión por un profesional médico. No sirven para diagnosticar.</p></section>
      {configured && <section className="card section stack"><h2>Sincronización y cuenta</h2><p role="status">{status}</p><p>{attempts.filter((a) => a.pendiente && a.origen === 'oficial').length} eventos y {reports.filter((r) => r.pendiente && r.origen === 'oficial').length} reportes oficiales pendientes. La demo permanece local.</p>
        <button onClick={() => void sync()}>Sincronizar ahora</button>
        <button disabled={!session} onClick={() => {
          void (async () => { await sync(); const result = await supabase?.auth.signOut({ scope: 'local' }); if (result?.error) setNotice('No se pudo cerrar la sesión. Inténtalo de nuevo.'); })().catch(() => setNotice('No se pudo cerrar la sesión. Inténtalo de nuevo.'));
        }}>Cerrar sesión{session ? '' : ' · Sin sesión activa'}</button><p className="small muted">Cerrar sesión conserva los datos locales de este teléfono.</p></section>}
      {notice && <p role="status" className="card">{notice}</p>}
    </>
  );
}
