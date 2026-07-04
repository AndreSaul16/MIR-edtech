"""Hooks STT/TTS abstractos.

En este entorno NO hay modelos de voz reales (Whisper/ElevenLabs/OpenAI).
Se definen interfaces (`Protocol`) y una implementación *fallback* determinista
claramente marcada, seleccionable por variables de entorno `STT_BACKEND` /
`TTS_BACKEND`. Añadir un backend real es cuestión de implementar el Protocol y
registrarlo en las factories `get_stt` / `get_tts`.
"""

from __future__ import annotations

import base64
from typing import Protocol, runtime_checkable

from app.config import settings


@runtime_checkable
class STTProvider(Protocol):
    async def transcribe(self, audio: bytes) -> str:  # pragma: no cover - interfaz
        ...


@runtime_checkable
class TTSProvider(Protocol):
    async def synthesize(self, text: str) -> bytes:  # pragma: no cover - interfaz
        ...


class FallbackSTT:
    """STT determinista (modo texto).

    FALLBACK: no hay modelo de reconocimiento de voz. Interpreta los bytes
    de audio como el propio texto codificado (UTF-8, o base64 de UTF-8), lo
    que permite dirigir la consulta por texto en tests y en el cliente sin
    micrófono. Marcado explícitamente como fallback.
    """

    backend = "fallback"

    async def transcribe(self, audio: bytes) -> str:
        if not audio:
            return ""
        # Intenta base64 primero (el WS transporta audio como base64).
        try:
            decoded = base64.b64decode(audio, validate=True)
            return decoded.decode("utf-8")
        except Exception:
            pass
        try:
            return audio.decode("utf-8")
        except Exception:
            return ""


class FallbackTTS:
    """TTS determinista.

    FALLBACK: no hay síntesis de voz. Devuelve el texto codificado en bytes
    (placeholder audible-equivalente) para que el contrato del cliente no
    cambie al conectar un backend real. Marcado explícitamente como fallback.
    """

    backend = "fallback"

    async def synthesize(self, text: str) -> bytes:
        return (text or "").encode("utf-8")


def get_stt() -> STTProvider:
    backend = (settings.STT_BACKEND or "fallback").lower()
    # Punto de extensión: elif backend == "whisper": return WhisperSTT()
    return FallbackSTT()


def get_tts() -> TTSProvider:
    backend = (settings.TTS_BACKEND or "fallback").lower()
    # Punto de extensión: elif backend == "elevenlabs": return ElevenLabsTTS()
    return FallbackTTS()
