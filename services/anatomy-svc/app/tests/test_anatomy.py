import pytest

BASE = "/api/v1/anatomy"


@pytest.mark.asyncio
async def test_list_models(client):
    r = await client.get(f"{BASE}/models")
    assert r.status_code == 200
    models = r.json()
    assert len(models) == 2
    ids = {m["id"] for m in models}
    assert ids == {"heart", "circle-of-willis"}


@pytest.mark.asyncio
async def test_get_heart_structure_and_camelcase(client):
    r = await client.get(f"{BASE}/models/heart")
    assert r.status_code == 200
    heart = r.json()

    assert heart["id"] == "heart"
    assert heart["name"] == "Corazón"
    assert len(heart["structures"]) == 4

    layer_ids = {layer["id"] for layer in heart["layers"]}
    assert layer_ids == {"chambers", "vessels"}

    # La salida JSON usa claves camelCase que espera el frontend.
    assert "initialCamera" in heart
    assert "position" in heart["initialCamera"]
    structure = heart["structures"][0]
    assert "labelPosition" in structure
    assert "meshIds" in structure
    assert "layerId" in structure

    primitive = heart["primitives"][0]
    assert "meshId" in primitive
    assert "layerId" in primitive


@pytest.mark.asyncio
async def test_heart_aorta_structure_and_primitive(client):
    r = await client.get(f"{BASE}/models/heart")
    heart = r.json()

    aorta = next((s for s in heart["structures"] if s["id"] == "aorta"), None)
    assert aorta is not None
    assert aorta["name"] == "Aorta"
    assert aorta["layerId"] == "vessels"

    mesh_ids = {p["meshId"] for p in heart["primitives"]}
    assert "aorta" in mesh_ids


@pytest.mark.asyncio
async def test_cylinder_shape_preserves_fields(client):
    r = await client.get(f"{BASE}/models/heart")
    heart = r.json()

    aorta_prim = next((p for p in heart["primitives"] if p["meshId"] == "aorta"), None)
    assert aorta_prim is not None
    shape = aorta_prim["shape"]
    assert shape["type"] == "cylinder"
    assert shape["radiusTop"] == 0.22
    assert shape["radiusBottom"] == 0.28
    assert shape["height"] == 1.6


@pytest.mark.asyncio
async def test_get_unknown_model_404(client):
    r = await client.get(f"{BASE}/models/inexistente")
    assert r.status_code == 404
