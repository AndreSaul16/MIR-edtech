"""Modelos Pydantic que reflejan los tipos TypeScript del visor WebXR.

Ver `apps/web/src/lib/anatomy/types.ts`. La salida JSON usa alias camelCase
(labelPosition, meshIds, lodUrl, initialCamera) para coincidir exactamente con
lo que espera el frontend, manteniendo snake_case en Python vía populate_by_name.
"""

from typing import Any, Optional
from pydantic import BaseModel, ConfigDict, Field

Vec3 = tuple[float, float, float]


class AnatomyLayer(BaseModel):
    id: str
    label: str


class AnatomyStructure(BaseModel):
    id: str
    name: str
    description: str
    layer_id: str = Field(alias="layerId")
    mesh_ids: list[str] = Field(alias="meshIds")
    label_position: Vec3 = Field(alias="labelPosition")

    model_config = ConfigDict(populate_by_name=True)


class ProceduralPrimitive(BaseModel):
    mesh_id: str = Field(alias="meshId")
    layer_id: str = Field(alias="layerId")
    # dict flexible para sphere/box/cylinder/torus/cone/capsule.
    shape: dict[str, Any]
    position: Vec3
    rotation: Optional[Vec3] = None
    color: str

    model_config = ConfigDict(populate_by_name=True)


class CameraState(BaseModel):
    position: Vec3
    target: Vec3


class AnatomyModelOut(BaseModel):
    id: str
    name: str
    description: str
    url: Optional[str] = None
    lod_url: Optional[str] = Field(default=None, alias="lodUrl")
    layers: list[AnatomyLayer]
    structures: list[AnatomyStructure]
    primitives: list[ProceduralPrimitive]
    initial_camera: CameraState = Field(alias="initialCamera")

    model_config = ConfigDict(populate_by_name=True)
