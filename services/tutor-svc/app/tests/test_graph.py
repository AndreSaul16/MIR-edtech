from app.embeddings import tokenize
from app.graph import (
    REJECTION_TEXT,
    classify_intent,
    run_tutor_graph,
    run_tutor_graph_collect,
)


def _vocab(chunks):
    v = set()
    for c in chunks:
        v |= set(tokenize(c["content"]))
    return v


def test_classify_intent_medical_vs_not(seed_chunks):
    vocab = _vocab(seed_chunks)
    assert classify_intent("¿Cuáles son los criterios diagnósticos de la diabetes?", vocab)
    assert not classify_intent("¿Cuál es la capital de Francia?", vocab)


async def test_graph_rejects_non_medical(seed_chunks):
    final = await run_tutor_graph_collect(
        "¿Cuál es la capital de Francia?", [], None, seed_chunks
    )
    assert final["is_medical"] is False
    assert final["content"] == REJECTION_TEXT
    assert final["citations"] == []


async def test_graph_full_flow_medical(seed_chunks):
    final = await run_tutor_graph_collect(
        "¿Cuáles son los criterios diagnósticos de la diabetes?", [], None, seed_chunks
    )
    assert final["is_medical"] is True
    assert final["citations"], "medical flow must return citations"
    assert final["content"], "must generate a grounded response"
    assert 0.0 <= final["nli_score"] <= 1.0
    assert final["nli_verified"] is True  # extractive echo is entailed by sources
    assert final["follow_ups"]


async def test_graph_streams_chunks(seed_chunks):
    types = []
    chunk_content = ""
    async for ev in run_tutor_graph(
        "¿Cómo se maneja la sepsis inicial?", [], None, seed_chunks
    ):
        types.append(ev["type"])
        if ev["type"] == "chunk":
            chunk_content += ev["content"]
    assert "meta" in types
    assert "chunk" in types
    assert "citations" in types
    assert "nli" in types
    assert "followups" in types
    assert chunk_content.strip()
