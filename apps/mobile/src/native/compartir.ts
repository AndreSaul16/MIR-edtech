import { Capacitor } from '@capacitor/core';

/** En el WebView de Android no funciona descargar un blob: allí se abre el menú de compartir. Devuelve false si se cancela. */
export async function compartirJson(nombre: string, datos: unknown): Promise<boolean> {
  const json = JSON.stringify(datos, null, 2);
  if (Capacitor.isNativePlatform()) {
    const [{ Directory, Encoding, Filesystem }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const { uri } = await Filesystem.writeFile({ path: nombre, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
    try { await Share.share({ title: nombre, files: [uri] }); return true; } catch (error) {
      if (/cancel/i.test(String((error as Error)?.message))) return false;
      throw error;
    }
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = nombre;
  document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
