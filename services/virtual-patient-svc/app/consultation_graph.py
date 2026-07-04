"""Máquina de estados de la consulta médica.

Grafo de estados: ANAMNESIS -> EXPLORATION -> TESTS -> DIAGNOSIS -> COMPLETED.

Tres agentes deterministas operan sobre la ficha del `ClinicalCase`:
  - paciente   -> responde a la anamnesis y a las maniobras de exploración
  - laboratorio -> devuelve resultados de las pruebas solicitadas
  - evaluador  -> puntúa cobertura de anamnesis/exploración/pruebas y el diagnóstico

LangGraph se usa si está instalado (`try/except import`). En este entorno NO
lo está, así que corre la máquina de estados propia equivalente. Ambas rutas
delegan en las mismas funciones de nodo (`_run_turn`), de modo que el
comportamiento observable es idéntico. El flag `USING_LANGGRAPH` indica la ruta
activa.

Los agentes son deterministas (matching por keywords sobre la ficha). Esto es
el FALLBACK explícito: no hay LLM disponible en el entorno. Sustituir un agente
por un LLM real es reemplazar la función `_patient_reply` / `_lab_reply` /
`_evaluate`.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Optional

try:  # pragma: no cover - langgraph no está instalado en el entorno
    from langgraph.graph import StateGraph, END  # type: ignore

    USING_LANGGRAPH = True
except Exception:  # noqa: BLE001
    StateGraph = None  # type: ignore
    END = None  # type: ignore
    USING_LANGGRAPH = False


class ConsultationState(str, Enum):
    ANAMNESIS = "ANAMNESIS"
    EXPLORATION = "EXPLORATION"
    TESTS = "TESTS"
    DIAGNOSIS = "DIAGNOSIS"
    COMPLETED = "COMPLETED"


# Orden lineal de la consulta y transición de "advance".
_STATE_ORDER = [
    ConsultationState.ANAMNESIS,
    ConsultationState.EXPLORATION,
    ConsultationState.TESTS,
    ConsultationState.DIAGNOSIS,
    ConsultationState.COMPLETED,
]

_NEXT_STATE = {
    ConsultationState.ANAMNESIS: ConsultationState.EXPLORATION,
    ConsultationState.EXPLORATION: ConsultationState.TESTS,
    ConsultationState.TESTS: ConsultationState.DIAGNOSIS,
    ConsultationState.DIAGNOSIS: ConsultationState.COMPLETED,
    ConsultationState.COMPLETED: ConsultationState.COMPLETED,
}

# Pesos del score global del evaluador.
_WEIGHTS = {"anamnesis": 0.25, "exploration": 0.20, "tests": 0.20, "diagnosis": 0.35}


@dataclass
class ClinicalCase:
    """Representación en memoria de un caso clínico (desacoplada del ORM)."""

    case_id: str
    title: str
    demographics: str = ""
    chief_complaint: str = ""
    history: str = ""
    personality: str = ""
    anamnesis_qa: dict[str, str] = field(default_factory=dict)
    key_questions: list[str] = field(default_factory=list)
    exploration_findings: dict[str, str] = field(default_factory=dict)
    key_explorations: list[str] = field(default_factory=list)
    test_results: dict[str, str] = field(default_factory=dict)
    key_tests: list[str] = field(default_factory=list)
    correct_diagnosis: str = ""
    diagnosis_keywords: list[str] = field(default_factory=list)
    differential: list[str] = field(default_factory=list)

    @classmethod
    def from_orm_row(cls, row: Any) -> "ClinicalCase":
        return cls(
            case_id=row.id,
            title=row.title,
            demographics=row.demographics or "",
            chief_complaint=row.chief_complaint or "",
            history=row.history or "",
            personality=row.personality or "",
            anamnesis_qa=dict(row.anamnesis_qa or {}),
            key_questions=list(row.key_questions or []),
            exploration_findings=dict(row.exploration_findings or {}),
            key_explorations=list(row.key_explorations or []),
            test_results=dict(row.test_results or {}),
            key_tests=list(row.key_tests or []),
            correct_diagnosis=row.correct_diagnosis or "",
            diagnosis_keywords=list(row.diagnosis_keywords or []),
            differential=list(row.differential or []),
        )


def new_progress() -> dict[str, list]:
    """Estado de progreso serializable (listas, no sets) para el evaluador."""
    return {"asked": [], "explorations": [], "tests": [], "diagnosis": ""}


# ---------------------------------------------------------------------------
# Agentes deterministas (FALLBACK — sin LLM)
# ---------------------------------------------------------------------------

def _match_lookup(text: str, table: dict[str, str]) -> Optional[str]:
    """Devuelve la primera entrada cuya keyword aparezca en el texto."""
    low = text.lower()
    for keyword, value in table.items():
        if keyword.lower() in low:
            return value
    return None


def _patient_reply(case: ClinicalCase, text: str) -> str:
    """Agente paciente: responde a preguntas de anamnesis desde su ficha."""
    answer = _match_lookup(text, case.anamnesis_qa)
    if answer:
        return answer
    return (
        "No sabría decirle, doctor/a. ¿Podría preguntármelo de otra forma?"
        if not case.personality
        else f"{case.personality} No estoy seguro/a de eso, doctor/a."
    )


def _exploration_reply(case: ClinicalCase, text: str) -> str:
    """Agente paciente/exploración: devuelve el hallazgo de la maniobra pedida."""
    finding = _match_lookup(text, case.exploration_findings)
    if finding:
        return finding
    return "Exploración anodina: sin hallazgos relevantes para esa maniobra."


def _lab_reply(case: ClinicalCase, text: str) -> str:
    """Agente laboratorio/radiología: devuelve resultados de la prueba pedida."""
    result = _match_lookup(text, case.test_results)
    if result:
        return result
    return "Prueba no disponible o no solicitada correctamente. Especifique la prueba."


def _coverage(items_hit: list[str], keys: list[str]) -> tuple[float, list[str]]:
    """Fracción de `keys` cubiertos por algún texto en `items_hit` + faltantes."""
    if not keys:
        return 1.0, []
    joined = " ".join(items_hit).lower()
    missed = [k for k in keys if k.lower() not in joined]
    covered = len(keys) - len(missed)
    return covered / len(keys), missed


def _evaluate(case: ClinicalCase, progress: dict) -> dict:
    """Agente evaluador: puntúa la consulta y genera feedback constructivo."""
    anamnesis_cov, missed_q = _coverage(progress.get("asked", []), case.key_questions)
    expl_cov, missed_e = _coverage(progress.get("explorations", []), case.key_explorations)
    tests_cov, missed_t = _coverage(progress.get("tests", []), case.key_tests)

    student_dx = (progress.get("diagnosis") or "").lower()
    dx_hits = [k for k in case.diagnosis_keywords if k.lower() in student_dx]
    diagnosis_correct = bool(dx_hits) if case.diagnosis_keywords else False
    diagnosis_score = 1.0 if diagnosis_correct else 0.0

    overall = (
        anamnesis_cov * _WEIGHTS["anamnesis"]
        + expl_cov * _WEIGHTS["exploration"]
        + tests_cov * _WEIGHTS["tests"]
        + diagnosis_score * _WEIGHTS["diagnosis"]
    ) * 100.0

    feedback: list[str] = []
    if diagnosis_correct:
        feedback.append(f"Diagnóstico correcto: {case.correct_diagnosis}.")
    else:
        feedback.append(
            f"Diagnóstico incorrecto. El diagnóstico esperado era: {case.correct_diagnosis}."
        )
    if missed_q:
        feedback.append(
            "Anamnesis incompleta. Faltó indagar sobre: " + ", ".join(missed_q) + "."
        )
    else:
        feedback.append("Anamnesis completa: cubriste las preguntas clave.")
    if missed_e:
        feedback.append(
            "Exploración física incompleta. Faltó: " + ", ".join(missed_e) + "."
        )
    if missed_t:
        feedback.append(
            "Pruebas complementarias incompletas. Faltó solicitar: " + ", ".join(missed_t) + "."
        )
    if case.differential:
        feedback.append("Diagnóstico diferencial a considerar: " + ", ".join(case.differential) + ".")

    return {
        "case_id": case.case_id,
        "correct_diagnosis": case.correct_diagnosis,
        "student_diagnosis": progress.get("diagnosis", ""),
        "diagnosis_correct": diagnosis_correct,
        "scores": {
            "anamnesis": round(anamnesis_cov * 100, 1),
            "exploration": round(expl_cov * 100, 1),
            "tests": round(tests_cov * 100, 1),
            "diagnosis": round(diagnosis_score * 100, 1),
            "overall": round(overall, 1),
        },
        "coverage": {
            "questions_asked": progress.get("asked", []),
            "missed_key_questions": missed_q,
            "explorations_done": progress.get("explorations", []),
            "missed_key_explorations": missed_e,
            "tests_requested": progress.get("tests", []),
            "missed_key_tests": missed_t,
        },
        "feedback": feedback,
    }


# ---------------------------------------------------------------------------
# Nodo de turno — lógica compartida por la máquina propia y por LangGraph
# ---------------------------------------------------------------------------

@dataclass
class TurnResult:
    state: str
    responder: str
    text: str
    completed: bool
    report: Optional[dict] = None


def _run_turn(
    case: ClinicalCase,
    state: ConsultationState,
    progress: dict,
    msg_type: str,
    content: str,
) -> tuple[ConsultationState, dict, TurnResult]:
    """Procesa un turno: muta `progress`, decide transición y respuesta.

    Devuelve (nuevo_estado, progress, TurnResult).
    """
    msg_type = (msg_type or "question").lower()
    content = content or ""

    if state == ConsultationState.COMPLETED:
        return state, progress, TurnResult(
            state=state.value,
            responder="system",
            text="La consulta ya finalizó. Consulta el reporte de desempeño.",
            completed=True,
        )

    # Transición explícita de fase.
    if msg_type == "advance":
        nxt = _NEXT_STATE[state]
        text = (
            f"Avanzando de {state.value} a {nxt.value}."
            if nxt != state
            else "No hay una fase posterior."
        )
        return nxt, progress, TurnResult(
            state=nxt.value, responder="system", text=text, completed=False,
        )

    if state == ConsultationState.ANAMNESIS:
        progress["asked"].append(content)
        return state, progress, TurnResult(
            state=state.value,
            responder="patient",
            text=_patient_reply(case, content),
            completed=False,
        )

    if state == ConsultationState.EXPLORATION:
        progress["explorations"].append(content)
        return state, progress, TurnResult(
            state=state.value,
            responder="patient",
            text=_exploration_reply(case, content),
            completed=False,
        )

    if state == ConsultationState.TESTS:
        progress["tests"].append(content)
        return state, progress, TurnResult(
            state=state.value,
            responder="lab",
            text=_lab_reply(case, content),
            completed=False,
        )

    if state == ConsultationState.DIAGNOSIS:
        if msg_type != "diagnosis":
            return state, progress, TurnResult(
                state=state.value,
                responder="system",
                text="Estás en la fase de diagnóstico. Emite tu diagnóstico "
                "(type='diagnosis').",
                completed=False,
            )
        progress["diagnosis"] = content
        report = _evaluate(case, progress)
        return ConsultationState.COMPLETED, progress, TurnResult(
            state=ConsultationState.COMPLETED.value,
            responder="evaluator",
            text="Consulta finalizada. " + " ".join(report["feedback"]),
            completed=True,
            report=report,
        )

    # No debería alcanzarse.
    return state, progress, TurnResult(
        state=state.value, responder="system", text="Estado no reconocido.", completed=False,
    )


class ConsultationEngine:
    """Orquestador de la consulta.

    Si LangGraph está disponible construye un `StateGraph` cuyos nodos son las
    mismas funciones de turno; si no, ejecuta la máquina de estados propia.
    """

    def __init__(self, case: ClinicalCase):
        self.case = case
        self.using_langgraph = USING_LANGGRAPH
        self._graph = self._build_langgraph() if USING_LANGGRAPH else None

    def _build_langgraph(self):  # pragma: no cover - langgraph no instalado
        graph = StateGraph(dict)

        def node(gs: dict) -> dict:
            state = ConsultationState(gs["state"])
            nxt, progress, result = _run_turn(
                self.case, state, gs["progress"], gs["msg_type"], gs["content"]
            )
            gs["state"] = nxt.value
            gs["progress"] = progress
            gs["result"] = result
            return gs

        graph.add_node("turn", node)
        graph.set_entry_point("turn")
        graph.add_edge("turn", END)
        return graph.compile()

    def step(
        self, state: str, progress: dict, msg_type: str, content: str
    ) -> tuple[str, dict, TurnResult]:
        """Ejecuta un turno. Interfaz estable independientemente del backend."""
        cur = ConsultationState(state)
        if self._graph is not None:  # pragma: no cover - langgraph no instalado
            out = self._graph.invoke(
                {
                    "state": cur.value,
                    "progress": progress,
                    "msg_type": msg_type,
                    "content": content,
                }
            )
            result: TurnResult = out["result"]
            return out["state"], out["progress"], result
        nxt, progress, result = _run_turn(self.case, cur, progress, msg_type, content)
        return nxt.value, progress, result
