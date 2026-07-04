'use client';

import { useEffect } from 'react';
import { useStudyStore } from '@/stores/studyStore';

/**
 * Registra el Service Worker y cablea los listeners de conectividad.
 * - Sincroniza `isOnline` en studyStore con los eventos online/offline.
 * - Escucha mensajes REPLAY_QUEUE del SW para reproducir la cola offline.
 */
export function ServiceWorkerRegistrar() {
  const setOnline = useStudyStore((s) => s.setOnline);
  const syncOffline = useStudyStore((s) => s.syncOffline);
  const refreshQueueCount = useStudyStore((s) => s.refreshQueueCount);

  useEffect(() => {
    void refreshQueueCount();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch((error) => console.error('[SW] registro fallido:', error));

      const onMessage = (event: MessageEvent) => {
        if (event.data?.type === 'REPLAY_QUEUE') {
          void syncOffline();
        }
      };
      navigator.serviceWorker.addEventListener('message', onMessage);

      const handleOnline = () => setOnline(true);
      const handleOffline = () => setOnline(false);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      return () => {
        navigator.serviceWorker.removeEventListener('message', onMessage);
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [setOnline, syncOffline, refreshQueueCount]);

  return null;
}
