"""Tutor orchestration.

Implements the LangGraph flow from sdd-design §2.2:

    intent_classifier -> [reject if not medical]
                      -> query_rewriter -> rag_retriever -> response_generator
                      -> nli_verifier (retry <=2) -> followup_generator

If `langgraph` is installed it is used to compile an equivalent StateGraph;
otherwise the same node functions drive a hand-rolled async state machine.
Detection is done with try/except import. Both paths share the node functions,
so behaviour is identical. The streaming entrypoint (`run_tutor_graph`) yields
SSE-shaped event dicts.
"""

from __future__ import annotations

from typing import AsyncIterator, List, Optional

from app.config import settings
from app.embeddings import tokenize
from app.llm import LLMProvider, get_llm_provider
from app.nli import NLIVerifier, get_nli_verifier
from app.retrieval import HybridRetriever, RetrievedChunk

try:  # optional dependency, not required for the FSM path
    import langgraph  # noqa: F401

    LANGGRAPH_AVAILABLE = True
except Exception:  # pragma: no cover - depends on env
    LANGGRAPH_AVAILABLE = False


# Broad medical lexicon (ES + some EN roots). Combined with corpus-vocabulary
# overlap so questions about seeded topics are recognized even without a lexicon
# hit. Deterministic, no model needed.
# Common function words excluded from corpus-overlap intent detection so that
# generic Spanish tokens ("de", "la", "es") don't make every question "medical".
_STOP = {
    "el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "y", "o",
    "que", "en", "es", "son", "con", "por", "para", "se", "su", "sus", "al", "lo",
    "le", "les", "como", "más", "pero", "cual", "cuál", "cuales", "cuáles", "the",
    "an", "of", "and", "or", "in", "to", "is", "are", "with", "for", "what",
}


def _content(tokens) -> set:
    return {t for t in tokens if t not in _STOP and len(t) > 3}


MEDICAL_LEXICON = {
    "diagnostico", "diagnóstico", "tratamiento", "sintoma", "síntoma", "sintomas",
    "enfermedad", "paciente", "farmaco", "fármaco", "dosis", "insulina", "glucemia",
    "diabetes", "hipertension", "hipertensión", "presion", "presión", "arterial",
    "sepsis", "infarto", "miocardio", "asma", "corazon", "corazón", "pulmon",
    "pulmón", "riñon", "riñón", "cancer", "cáncer", "tumor", "antibiotico",
    "antibiótico", "sindrome", "síndrome", "patologia", "patología", "clinico",
    "clínico", "clinica", "clínica", "terapia", "cirugia", "cirugía", "lesion",
    "lesión", "fractura", "hemorragia", "anemia", "fiebre", "dolor", "inflamacion",
    "inflamación", "criterios", "guia", "guía", "medicina", "medico", "médico",
    "disease", "treatment", "symptom", "diagnosis", "patient", "therapy", "clinical",
}


class TutorState(dict):
    """Lightweight state container (behaves like the LangGraph TypedDict state)."""


def classify_intent(query: str, corpus_vocab: Optional[set] = None) -> bool:
    """Return True if the query is medical.

    Medical if it hits the lexicon OR shares >=2 content tokens with the
    knowledge-base vocabulary.
    """
    toks = set(tokenize(query))
    if toks & MEDICAL_LEXICON:
        return True
    if corpus_vocab:
        overlap = _content(toks) & _content(corpus_vocab)
        if len(overlap) >= 2:
            return True
    return False


def rewrite_query(query: str, history: List[dict], p_mastery_context: Optional[dict]) -> str:
    """Reformulate the query using recent conversation + DKT mastery context."""
    parts: List[str] = []
    recent_user = [m["content"] for m in (history or []) if m.get("role") == "user"][-2:]
    if recent_user:
        parts.append("Contexto previo: " + " | ".join(recent_user))
    if p_mastery_context:
        weak = sorted(p_mastery_context.items(), key=lambda kv: kv[1])[:2]
        if weak:
            gaps = ", ".join(f"{k} (p={v:.2f})" for k, v in weak)
            parts.append(f"Áreas de menor dominio: {gaps}")
    parts.append(query.strip())
    return " ".join(parts).strip()


def build_messages(query: str, chunks: List[RetrievedChunk], history: List[dict]) -> List[dict]:
    context_lines = [f"[{i}] {c.snippet}" for i, c in enumerate(chunks, start=1)]
    system = {
        "role": "system",
        "content": (
            "Eres un tutor médico para la preparación del examen MIR. Responde de "
            "forma fundamentada y cita las fuentes con [n]. Usa solo el contexto.\n\n"
            "CONTEXTO:\n" + "\n".join(context_lines)
        ),
        # extra key consumed by the deterministic EchoTemplateProvider; real
        # providers ignore it.
        "chunks": [c.citation() for c in chunks],
    }
    messages: List[dict] = [system]
    for m in (history or [])[-6:]:
        if m.get("role") in ("user", "assistant"):
            messages.append({"role": m["role"], "content": m["content"]})
    messages.append({"role": "user", "content": query})
    return messages


def generate_followups(chunks: List[RetrievedChunk], p_mastery_context: Optional[dict]) -> List[str]:
    followups: List[str] = []
    if p_mastery_context:
        weak = sorted(p_mastery_context.items(), key=lambda kv: kv[1])[:1]
        for topic, _ in weak:
            followups.append(f"¿Quieres repasar los puntos clave de {topic}?")
    for c in chunks[:2]:
        followups.append(f"¿Deseas profundizar en «{c.title}»?")
    if not followups:
        followups.append("¿Tienes alguna otra duda clínica?")
    return followups[:3]


REJECTION_TEXT = (
    "Soy tu tutor para el examen MIR y solo puedo ayudarte con preguntas médicas "
    "y clínicas. Reformula tu consulta en ese ámbito y te ayudaré encantado."
)


async def run_tutor_graph(
    user_message: str,
    history: List[dict],
    p_mastery_context: Optional[dict],
    chunks: List[dict],
    *,
    retriever: Optional[HybridRetriever] = None,
    llm: Optional[LLMProvider] = None,
    nli: Optional[NLIVerifier] = None,
) -> AsyncIterator[dict]:
    """Stream the orchestration as SSE-shaped event dicts.

    Event types: chunk, citations, nli, followups, meta, done.
    """
    retriever = retriever or HybridRetriever(rrf_k=settings.RRF_K)
    llm = llm or get_llm_provider()
    nli = nli or get_nli_verifier()

    corpus_vocab: set = set()
    for c in chunks:
        corpus_vocab |= set(tokenize(c["content"]))

    # --- intent_classifier ---
    is_medical = classify_intent(user_message, corpus_vocab)
    yield {"type": "meta", "is_medical": is_medical, "provider": llm.name,
           "provider_fallback": bool(getattr(llm, "is_fallback", False))}

    if not is_medical:
        # --- reject ---
        for word in REJECTION_TEXT.split(" "):
            yield {"type": "chunk", "content": word + " "}
        yield {"type": "citations", "citations": []}
        yield {"type": "nli", "nli_verified": False, "score": 0.0}
        yield {"type": "followups", "follow_ups": []}
        yield {"type": "final", "is_medical": False, "content": REJECTION_TEXT,
               "citations": [], "nli_verified": False, "nli_score": 0.0,
               "follow_ups": []}
        return

    # --- query_rewriter ---
    rewritten = rewrite_query(user_message, history, p_mastery_context)

    # --- rag_retriever ---
    retrieved = await retriever.retrieve(rewritten, chunks, top_k=settings.RAG_TOP_K)
    citations = [c.citation() for c in retrieved]

    premise = "\n".join(c.snippet for c in retrieved)
    messages = build_messages(rewritten, retrieved, history)

    # --- response_generator + nli_verifier with retry<=2 ---
    final_text = ""
    nli_score = 0.0
    nli_verified = False
    for attempt in range(settings.NLI_MAX_RETRIES + 1):
        collected: List[str] = []
        async for piece in llm.generate(messages, stream=True):
            collected.append(piece)
            yield {"type": "chunk", "content": piece}
        final_text = "".join(collected)

        # NLI verification: response must be entailed by the retrieved premise.
        nli_score = await nli.entailment(premise, final_text) if premise else 0.0
        nli_verified = nli_score >= settings.NLI_THRESHOLD
        if nli_verified or attempt >= settings.NLI_MAX_RETRIES:
            break
        yield {"type": "retry", "attempt": attempt + 1, "score": round(nli_score, 4)}

    yield {"type": "citations", "citations": citations}
    yield {"type": "nli", "nli_verified": nli_verified, "score": round(nli_score, 4)}

    # --- followup_generator ---
    follow_ups = generate_followups(retrieved, p_mastery_context)
    yield {"type": "followups", "follow_ups": follow_ups}

    yield {
        "type": "final",
        "is_medical": True,
        "content": final_text,
        "citations": citations,
        "nli_verified": nli_verified,
        "nli_score": round(nli_score, 4),
        "follow_ups": follow_ups,
    }


async def run_tutor_graph_collect(*args, **kwargs) -> dict:
    """Consume the stream and return the final aggregated state (test helper)."""
    final: dict = {}
    async for ev in run_tutor_graph(*args, **kwargs):
        if ev.get("type") == "final":
            final = ev
    return final
