import { useEffect } from 'react';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

/** Desde Chromium 140 la app ocupa toda la pantalla; antes, Capacitor reserva las barras con el fondo del tema. */
const bajoLasBarras = () => Capacitor.isNativePlatform() && Number(/Chrome\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0) >= 140;

/** Iconos claros en las barras del sistema mientras se muestra una pantalla oscura. */
export function useBarrasOscuras() {
  useEffect(() => {
    if (!bajoLasBarras()) return;
    void SystemBars.setStyle({ style: SystemBarsStyle.Dark });
    return () => { void SystemBars.setStyle({ style: SystemBarsStyle.Default }); };
  }, []);
}
