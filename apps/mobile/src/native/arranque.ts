import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';

/**
 * Web: service worker para funcionar sin conexión.
 * Android: los ficheros ya van en el APK (un service worker serviría versiones viejas tras
 * actualizar), se enlaza el botón Atrás y se suple la síntesis de voz, que el WebView no trae.
 */
export async function arrancar() {
  if (!Capacitor.isNativePlatform()) { registerSW({ immediate: true }); return; }
  const [{ App }, { TextToSpeech }] = await Promise.all([import('@capacitor/app'), import('@capacitor-community/text-to-speech')]);
  // Manda el historial del router: el canGoBack del WebView se salta las entradas sin gesto y cerraría la app.
  void App.addListener('backButton', () => {
    if ((history.state as { idx?: number } | null)?.idx) history.back();
    else if (location.hash.length > 2) location.replace('#/');
    else void App.exitApp();
  });
  if ('speechSynthesis' in window) return;
  class Locucion { lang = 'es-ES'; rate = 1; onend: (() => void) | null = null; onerror: ((e: { error: string }) => void) | null = null; constructor(public text = '') {} }
  let actual: Locucion | undefined;
  const decir = (l: Locucion) => {
    actual = l;
    TextToSpeech.speak({ text: l.text, lang: l.lang, rate: l.rate })
      .then(() => { if (actual === l) { actual = undefined; l.onend?.(); } })
      .catch(() => { if (actual === l) { actual = undefined; l.onerror?.({ error: 'synthesis-failed' }); } });
  };
  let pausada: Locucion | undefined;
  const parar = () => { actual = undefined; void TextToSpeech.stop().catch(() => {}); };
  Object.assign(window, {
    SpeechSynthesisUtterance: Locucion,
    speechSynthesis: {
      get speaking() { return !!(actual ?? pausada); },
      getVoices: () => [], speak: decir,
      cancel: () => { pausada = undefined; parar(); },
      pause: () => { pausada = actual; parar(); },
      // El motor nativo no sabe reanudar a media frase: vuelve a empezarla.
      resume: () => { const l = pausada; pausada = undefined; if (l) decir(l); },
    },
  });
}
