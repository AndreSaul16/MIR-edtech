from enum import Enum
from typing import Optional
from pydantic import BaseModel

class XRMode(str, Enum):
    VR = "vr"
    AR = "ar"
    MR = "mr"  # Mixed Reality

class XRSceneType(str, Enum):
    ANATOMY_LAB = "anatomy_lab"
    OPERATING_ROOM = "operating_room"
    CELLULAR_TOUR = "cellular_tour"
    PHARMA_VISUALIZATION = "pharma_visualization"
    RADIOLOGY_VIEWER = "radiology_viewer"

class XRSceneManifest(BaseModel):
    scene_id: str
    type: XRSceneType
    title: str
    description: str
    supported_modes: list[XRMode]
    thumbnail_url: str
    entry_url: str  # URL to XR experience
    duration_minutes: int
    min_device_specs: dict = {}
    controller_support: bool = False

XR_SCENES: list[XRSceneManifest] = [
    XRSceneManifest(
        scene_id="vr-anatomy-lab-001",
        type=XRSceneType.ANATOMY_LAB,
        title="Laboratorio de Anatomía VR",
        description="Explora el cuerpo humano a escala real en realidad virtual. Disecciona capa por capa.",
        supported_modes=[XRMode.VR, XRMode.MR],
        thumbnail_url="/assets/xr/thumbnails/anatomy_lab.jpg",
        entry_url="/xr/anatomy-lab",
        duration_minutes=20,
        min_device_specs={"gpu": "equivalent_gtx_1060", "ram_mb": 4096},
        controller_support=True,
    ),
    XRSceneManifest(
        scene_id="ar-cellular-002",
        type=XRSceneType.CELLULAR_TOUR,
        title="Tour Celular AR",
        description="Visualiza la mitosis celular en tu espacio real con realidad aumentada.",
        supported_modes=[XRMode.AR],
        thumbnail_url="/assets/xr/thumbnails/cellular_tour.jpg",
        entry_url="/xr/cellular-tour",
        duration_minutes=10,
        min_device_specs={"ram_mb": 2048, "camera": "required"},
    ),
    XRSceneManifest(
        scene_id="mr-or-003",
        type=XRSceneType.OPERATING_ROOM,
        title="Quirófano MR",
        description="Simulación de procedimiento quirúrgico en mixed reality con objetos virtuales sobre tu entorno real.",
        supported_modes=[XRMode.MR, XRMode.VR],
        thumbnail_url="/assets/xr/thumbnails/or_sim.jpg",
        entry_url="/xr/operating-room",
        duration_minutes=30,
        min_device_specs={"gpu": "equivalent_gtx_1070", "ram_mb": 8192, "headset": "quest_2_or_better"},
        controller_support=True,
    ),
]

class XRSessionState(BaseModel):
    session_id: str
    user_id: str
    scene_id: str
    mode: XRMode
    started_at: str
    interactions: list[dict] = []
    progress_percent: float = 0.0
    active: bool = True
