import { useLiveQuery } from 'dexie-react-hooks';
import { useContent } from '../app/ContentProvider';
import { Listen } from '../components/Listen';
import { db } from '../db';
import { replayReview } from '../lib/review';

export function Escucha() {
  const { questions, explanations, source } = useContent();
  const attempts = useLiveQuery(() => db.intentos.where('origen').equals(source).toArray(), [source]);
  return attempts === undefined ? <p role="status">Cargando perlas…</p> : <Listen queue={replayReview(questions, attempts)} explanations={explanations} />;
}
