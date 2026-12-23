import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ReceivedAttempt, RemoteAttempt, RemoteReport, SyncCursor, SyncRemote } from './engine';

export function configuredClient(url?: string, anonKey?: string): SupabaseClient | null {
  if (!url?.trim() || !anonKey?.trim()) return null;
  try { return createClient(url, anonKey); } catch { return null; }
}
export const supabase = configuredClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);

export class SupabaseRemote implements SyncRemote {
  constructor(private client: SupabaseClient) {}
  async pushAttempts(rows: RemoteAttempt[]) {
    const { error } = await this.client.from('intentos').upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw error;
  }
  async pushReports(rows: RemoteReport[]) {
    const { error } = await this.client.from('reportes').upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw error;
  }
  async pullAttempts(cursor?: SyncCursor) {
    let query = this.client.from('intentos').select('id,pregunta_id,fecha,elegida,seguridad,ms,modo,simulacro_id,recibido_en')
      .order('recibido_en').order('id').limit(500);
    if (cursor) query = query.or(`recibido_en.gt.${cursor.receivedAt},and(recibido_en.eq.${cursor.receivedAt},id.gt.${cursor.id})`);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as ReceivedAttempt[];
  }
}
