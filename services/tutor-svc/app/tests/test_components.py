import pytest

from app.embeddings import HashingEmbeddingProvider
from app.llm import EchoTemplateProvider, get_llm_provider
from app.nli import HeuristicNLIVerifier


async def test_hashing_embeddings_deterministic_and_768():
    provider = HashingEmbeddingProvider(dim=768)
    a = await provider.embed(["diagnóstico de diabetes"])
    b = await provider.embed(["diagnóstico de diabetes"])
    assert len(a[0]) == 768
    assert a == b  # deterministic
    assert provider.is_fallback is True
    # normalized to unit length
    norm = sum(x * x for x in a[0]) ** 0.5
    assert norm == pytest.approx(1.0, abs=1e-6)


async def test_hashing_embeddings_differ_by_input():
    provider = HashingEmbeddingProvider(dim=768)
    vecs = await provider.embed(["diabetes", "hipertensión"])
    assert vecs[0] != vecs[1]


async def test_nli_fallback_in_range():
    nli = HeuristicNLIVerifier()
    high = await nli.entailment(
        "La metformina es el fármaco de primera línea en la diabetes tipo 2.",
        "La metformina es de primera línea en diabetes tipo 2.",
    )
    low = await nli.entailment(
        "La metformina es el fármaco de primera línea en la diabetes tipo 2.",
        "Los planetas orbitan alrededor del sol.",
    )
    assert 0.0 <= high <= 1.0
    assert 0.0 <= low <= 1.0
    assert high > low  # more overlap -> higher entailment


async def test_default_llm_is_echo_fallback():
    provider = get_llm_provider()
    assert isinstance(provider, EchoTemplateProvider)
    assert provider.is_fallback is True


async def test_echo_provider_composes_with_citations():
    provider = EchoTemplateProvider()
    messages = [
        {
            "role": "system",
            "content": "contexto",
            "chunks": [
                {"chunk_id": "c1", "source_id": "s1", "title": "Diabetes",
                 "snippet": "Glucemia en ayunas mayor o igual a 126 mg/dl."},
            ],
        },
        {"role": "user", "content": "¿Criterios de diabetes?"},
    ]
    text = "".join([piece async for piece in provider.generate(messages)])
    assert "[1]" in text
    assert "126 mg/dl" in text
