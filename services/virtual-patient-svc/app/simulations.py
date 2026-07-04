from enum import Enum
from typing import Optional
from pydantic import BaseModel

class SimulationType(str, Enum):
    ANATOMY_EXPLORATION = "anatomy_exploration"
    SURGICAL_PROCEDURE = "surgical_procedure"
    DIAGNOSTIC_REASONING = "diagnostic_reasoning"
    EMERGENCY_RESPONSE = "emergency_response"
    PHARMACOLOGY_INTERACTION = "pharmacology_interaction"

class Difficulty(str, Enum):
    BEGINNER = "beginner"
    INTERMEDIATE = "intermediate"
    ADVANCED = "advanced"
    EXPERT = "expert"

class AnatomyRegion(str, Enum):
    CARDIOVASCULAR = "cardiovascular"
    NEUROLOGICAL = "neurological"
    RESPIRATORY = "respiratory"
    MUSCULOSKELETAL = "musculoskeletal"
    GASTROINTESTINAL = "gastrointestinal"
    FULL_BODY = "full_body"

class SimulationManifest(BaseModel):
    sim_id: str
    type: SimulationType
    title: str
    description: str
    difficulty: Difficulty
    region: AnatomyRegion
    gltf_model_url: str
    draco_compressed: bool = True
    estimated_duration_seconds: int
    learning_objectives: list[str]
    prerequisites: list[str] = []
    metadata: dict = {}

# In-memory simulation catalog
SIMULATIONS: list[SimulationManifest] = [
    SimulationManifest(
        sim_id="cardio-anatomy-001",
        type=SimulationType.ANATOMY_EXPLORATION,
        title="Exploración del Corazón Humano",
        description="Modelo 3D interactivo del corazón con las 4 cámaras, válvulas y grandes vasos.",
        difficulty=Difficulty.BEGINNER,
        region=AnatomyRegion.CARDIOVASCULAR,
        gltf_model_url="/assets/gltf/heart_anatomy.glb",
        estimated_duration_seconds=600,
        learning_objectives=["Identificar las 4 cámaras cardíacas", "Localizar las válvulas mitral y tricúspide"],
    ),
    SimulationManifest(
        sim_id="neuro-exam-002",
        type=SimulationType.DIAGNOSTIC_REASONING,
        title="Examen Neurológico Virtual",
        description="Paciente virtual con síntomas neurológicos. Realiza el examen y llega al diagnóstico.",
        difficulty=Difficulty.INTERMEDIATE,
        region=AnatomyRegion.NEUROLOGICAL,
        gltf_model_url="/assets/gltf/brain_neuro.glb",
        estimated_duration_seconds=900,
        learning_objectives=["Realizar examen de pares craneales", "Identificar signos de ACV", "Formular diagnóstico diferencial"],
        prerequisites=["neuro-anatomy-basics"],
    ),
    SimulationManifest(
        sim_id="trauma-er-003",
        type=SimulationType.EMERGENCY_RESPONSE,
        title="Manejo de Trauma en Urgencias",
        description="Escenario de emergencia: paciente politraumatizado. Toma decisiones bajo presión.",
        difficulty=Difficulty.ADVANCED,
        region=AnatomyRegion.FULL_BODY,
        gltf_model_url="/assets/gltf/trauma_patient.glb",
        estimated_duration_seconds=1200,
        learning_objectives=["Aplicar protocolo ABCDE", "Priorizar intervenciones", "Manejo de shock hipovolémico"],
        prerequisites=["atls-basics", "emergency-triage"],
    ),
]
