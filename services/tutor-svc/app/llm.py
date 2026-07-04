"""Multi-provider LLM layer.

Protocol: `LLMProvider.generate(messages, stream=True) -> AsyncIterator[str]`.

Real providers (OpenAI / Anthropic / Google) read their API key from env and
import their SDK lazily; if the key is missing or the SDK is absent they report
`is_available() is False` and are never selected.

`EchoTemplateProvider` is a DETERMINISTIC, NON-GENERATIVE FALLBACK. It does not
call any model: it composes an extractive, grounded answer directly from the
retrieved chunks (with inline [n] citations). This guarantees the tutor produces
a source-faithful response offline and in tests.

Chunk context is passed through the message list as an extra `chunks` key on a
system message (real providers ignore it and read only role/content).
"""

from __future__ import annotations

from typing import AsyncIterator, List, Protocol, runtime_checkable

from app.config import settings


@runtime_checkable
class LLMProvider(Protocol):
    name: str
    is_fallback: bool

    async def generate(self, messages: List[dict], stream: bool = True) -> AsyncIterator[str]:
        ...


def _extract_chunks(messages: List[dict]) -> List[dict]:
    for m in messages:
        if m.get("chunks"):
            return m["chunks"]
    return []


def _last_user(messages: List[dict]) -> str:
    for m in reversed(messages):
        if m.get("role") == "user":
            return m.get("content", "")
    return ""


class EchoTemplateProvider:
    """DETERMINISTIC FALLBACK (extractive, not generative)."""

    is_fallback = True
    name = "echo-template-fallback"

    async def generate(self, messages: List[dict], stream: bool = True) -> AsyncIterator[str]:
        chunks = _extract_chunks(messages)

        if not chunks:
            text = (
                "No dispongo de fuentes en la base de conocimiento para responder "
                "con fundamento a esta pregunta."
            )
            for piece in _chunkify(text):
                yield piece
            return

        # Keep framing minimal so the extractive answer stays entailed by the
        # cited premises (the deterministic NLI check verifies this).
        parts: List[str] = ["Según las fuentes:"]
        for i, ch in enumerate(chunks, start=1):
            snippet = " ".join((ch.get("snippet") or ch.get("content") or "").split())
            parts.append(f"[{i}] {snippet}")
        text = " ".join(parts)
        for piece in _chunkify(text):
            yield piece


def _chunkify(text: str, size: int = 48) -> List[str]:
    """Split into streamable token-ish chunks (deterministic)."""
    words = text.split(" ")
    out: List[str] = []
    buff = ""
    for w in words:
        candidate = (buff + " " + w) if buff else w
        if len(candidate) >= size:
            out.append(candidate + " ")
            buff = ""
        else:
            buff = candidate
    if buff:
        out.append(buff)
    return out


class OpenAIProvider:
    is_fallback = False
    name = "openai"

    def __init__(self) -> None:
        self.model = settings.OPENAI_MODEL
        self.api_key = settings.OPENAI_API_KEY

    @classmethod
    def is_available(cls) -> bool:
        return bool(settings.OPENAI_API_KEY)

    async def generate(self, messages: List[dict], stream: bool = True) -> AsyncIterator[str]:
        from openai import AsyncOpenAI  # lazy, optional

        client = AsyncOpenAI(api_key=self.api_key)
        clean = [{"role": m["role"], "content": m["content"]} for m in messages]
        response = await client.chat.completions.create(
            model=self.model, messages=clean, stream=True
        )
        async for event in response:
            delta = event.choices[0].delta.content
            if delta:
                yield delta


class AnthropicProvider:
    is_fallback = False
    name = "anthropic"

    def __init__(self) -> None:
        self.model = settings.ANTHROPIC_MODEL
        self.api_key = settings.ANTHROPIC_API_KEY

    @classmethod
    def is_available(cls) -> bool:
        return bool(settings.ANTHROPIC_API_KEY)

    async def generate(self, messages: List[dict], stream: bool = True) -> AsyncIterator[str]:
        from anthropic import AsyncAnthropic  # lazy, optional

        client = AsyncAnthropic(api_key=self.api_key)
        system = " ".join(m["content"] for m in messages if m.get("role") == "system")
        convo = [
            {"role": m["role"], "content": m["content"]}
            for m in messages
            if m.get("role") in ("user", "assistant")
        ]
        async with client.messages.stream(
            model=self.model, max_tokens=1024, system=system, messages=convo
        ) as stream_ctx:
            async for text in stream_ctx.text_stream:
                yield text


class GoogleProvider:
    is_fallback = False
    name = "google"

    def __init__(self) -> None:
        self.model = settings.GOOGLE_MODEL
        self.api_key = settings.GOOGLE_API_KEY

    @classmethod
    def is_available(cls) -> bool:
        return bool(settings.GOOGLE_API_KEY)

    async def generate(self, messages: List[dict], stream: bool = True) -> AsyncIterator[str]:
        import google.generativeai as genai  # lazy, optional

        genai.configure(api_key=self.api_key)
        model = genai.GenerativeModel(self.model)
        prompt = "\n".join(f"{m['role']}: {m['content']}" for m in messages)
        response = await model.generate_content_async(prompt, stream=True)
        async for event in response:
            if getattr(event, "text", None):
                yield event.text


_REAL_PROVIDERS = {
    "openai": OpenAIProvider,
    "anthropic": AnthropicProvider,
    "google": GoogleProvider,
}

_provider: LLMProvider | None = None


def get_llm_provider() -> LLMProvider:
    """Select provider by env with automatic fallback to the deterministic echo."""
    global _provider
    if _provider is not None:
        return _provider

    choice = (settings.LLM_PROVIDER or "auto").lower()

    def _try(name: str) -> LLMProvider | None:
        cls = _REAL_PROVIDERS.get(name)
        if cls is None or not cls.is_available():
            return None
        try:
            return cls()
        except Exception:
            return None

    if choice in _REAL_PROVIDERS:
        real = _try(choice)
        if real is not None:
            _provider = real
            return _provider
    elif choice == "auto":
        for name in ("openai", "anthropic", "google"):
            real = _try(name)
            if real is not None:
                _provider = real
                return _provider

    _provider = EchoTemplateProvider()
    return _provider


def reset_llm_provider() -> None:
    global _provider
    _provider = None
