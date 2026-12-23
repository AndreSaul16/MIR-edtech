export const EXAMEN = new Date('2027-01-23T00:00:00+01:00');
/** Días que faltan; 0 o menos cuando ya ha pasado. */
export const diasParaExamen = (ahora = new Date()) => Math.ceil((EXAMEN.getTime() - ahora.getTime()) / 86_400_000);
