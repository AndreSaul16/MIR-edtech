from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.intent_parser import parse_intent, IntentType

router = APIRouter()

class NLIPayload(BaseModel):
    text: str = Field(..., max_length=2000, min_length=1, description="Texto del estudiante (escrito o transcrito por STT)")
    voice_transcription: bool = Field(default=False, description="Si el texto proviene de transcripción de voz")
    context: dict = Field(default_factory=dict, description="Contexto actual de la sesión (topic, difficulty, etc.)")

class NLIResponse(BaseModel):
    intent: IntentType
    confidence: float
    payload: str | None = None
    suggested_response: str | None = None
    needs_llm_fallback: bool = False

SUGGESTIONS: dict[IntentType, str] = {
    IntentType.ASK_QUESTION: "Procesando tu pregunta. Dame un momento para consultar el material relevante.",
    IntentType.SUBMIT_ANSWER: "Registrando tu respuesta. ¡Vamos a ver cómo te fue!",
    IntentType.REQUEST_HINT: "Claro, aquí tienes una pista para ayudarte a resolverlo por tu cuenta.",
    IntentType.SWITCH_TOPIC: "Entendido, cambiando de tema. ¿Hay algo en particular que te gustaría estudiar?",
    IntentType.REPORT_FATIGUE: "Detecto signos de fatiga. Te recomiendo un descanso de 5 minutos o cambiar a preguntas más ligeras.",
    IntentType.NAVIGATION: "Navegando a donde me pediste.",
    IntentType.UNKNOWN: "No estoy seguro de haber entendido. ¿Podrías reformular tu pregunta?",
}

@router.post("/parse", response_model=NLIResponse)
async def parse_user_input(payload: NLIPayload):
    result = parse_intent(payload.text, use_llm=False)
    
    response = NLIResponse(
        intent=result.intent,
        confidence=result.confidence,
        payload=result.payload,
        suggested_response=SUGGESTIONS.get(result.intent, "Procesando..."),
        needs_llm_fallback=result.confidence < 0.6,
    )
    
    # FATIGUE detection overrides: always flag if voice input + fatigue keywords
    if payload.voice_transcription and result.intent == IntentType.REPORT_FATIGUE:
        response.confidence = max(response.confidence, 0.9)
    
    return response

@router.get("/health")
async def health():
    return {"status": "ok", "service": "nli-svc"}
