const TRAZOS = {
  inicio: 'M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z',
  atlas: 'M12 20s-7.5-4.6-7.5-10A4 4 0 0 1 12 7.6 4 4 0 0 1 19.500 10C19.500 15.400 12 20 12 20zM7.500 12.500h2.300l1.400-2.500 1.800 4.500 1.200-2h2.300',
  simulacro: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4.200l2.800 1.800M9.500 2.500h5',
  panel: 'M5 20v-7M12 20V5M19 20v-10',
  ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  buscar: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500 20 20',
  atras: 'M14.500 5.500 8 12l6.500 6.500',
} as const;

export function Icono({ de, size = 24 }: { de: keyof typeof TRAZOS; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRAZOS[de]} /></svg>;
}
