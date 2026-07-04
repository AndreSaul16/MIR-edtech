"""
NLI Intent Parser — Hybrid Commute Mode core.
Validates and classifies student input (text or transcribed voice)
into structured intents: ask_question, submit_answer, request_hint,
switch_topic, report_fatigue, navigation.
"""
import re
from enum import Enum
from typing import Optional
from pydantic import BaseModel

class IntentType(str, Enum):
    ASK_QUESTION = "ask_question"
    SUBMIT_ANSWER = "submit_answer"
    REQUEST_HINT = "request_hint"
    SWITCH_TOPIC = "switch_topic"
    REPORT_FATIGUE = "report_fatigue"
    NAVIGATION = "navigation"
    UNKNOWN = "unknown"

class ParsedIntent(BaseModel):
    intent: IntentType
    confidence: float
    payload: Optional[str] = None
    original: str

# Keyword and pattern-based fallback (no LLM call needed for common patterns)
INTENT_PATTERNS: list[tuple[str, IntentType]] = [
    (r'\b(no entiendo|expl[ií]came|cómo funciona|qué es|por qué|dime)\b', IntentType.ASK_QUESTION),
    (r'\b(respuesta|creo que|es [a-d]|la respuesta es|opci[oó]n)\b', IntentType.SUBMIT_ANSWER),
    (r'\b(pista|ayuda|no s[eé]|dame una pista|sugerencia)\b', IntentType.REQUEST_HINT),
    (r'\b(cambia|siguiente tema|otro tema|aburrido|diferente)\b', IntentType.SWITCH_TOPIC),
    (r'\b(cansado|fatiga|descanso|pausa|ya no puedo|estresado)\b', IntentType.REPORT_FATIGUE),
    (r'\b(men[uú]|inicio|volver|atr[aá]s|siguiente|anterior|continuar)\b', IntentType.NAVIGATION),
]

def parse_intent_local(text: str) -> ParsedIntent:
    """Rule-based intent detection. Fast, offline, no LLM needed."""
    text_lower = text.lower().strip()
    
    for pattern, intent in INTENT_PATTERNS:
        if re.search(pattern, text_lower):
            return ParsedIntent(intent=intent, confidence=0.85, payload=None, original=text)
    
    return ParsedIntent(intent=IntentType.UNKNOWN, confidence=0.4, payload=text, original=text)

def parse_intent_llm(text: str) -> ParsedIntent:
    """
    LLM-based intent parsing for ambiguous or complex inputs.
    Uses structured output via function calling.
    """
    # This would call OpenAI in production. For now, delegates to local.
    return parse_intent_local(text)

def parse_intent(text: str, use_llm: bool = False) -> ParsedIntent:
    """Main entry point: tries local first, falls back to LLM if confidence < 0.6."""
    result = parse_intent_local(text)
    if result.confidence < 0.6 and use_llm:
        result = parse_intent_llm(text)
    return result
