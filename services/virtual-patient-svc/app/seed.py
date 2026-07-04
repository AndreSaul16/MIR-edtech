"""Casos clínicos de ejemplo sembrados en startup si la tabla está vacía."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ClinicalCase

SEED_CASES: list[dict] = [
    {
        "id": "case-appendicitis-001",
        "title": "Dolor abdominal en varón joven",
        "specialty": "cirugía general",
        "difficulty": "intermediate",
        "demographics": "Varón de 21 años, sin antecedentes de interés.",
        "chief_complaint": "Dolor abdominal de 18 horas de evolución.",
        "history": "Dolor que inició periumbilical y migró a fosa ilíaca derecha, con fiebre y náuseas.",
        "personality": "Colaborador pero algo ansioso.",
        "anamnesis_qa": {
            "dolor": "El dolor empezó ayer alrededor del ombligo y ahora está en la parte baja derecha.",
            "desde cuando": "Empezó hace unas 18 horas, doctor/a.",
            "fiebre": "Sí, esta mañana tenía 38.2 de fiebre.",
            "nauseas": "Sí, he tenido náuseas y he vomitado una vez.",
            "vomito": "Vomité una vez esta mañana.",
            "apetito": "No tengo nada de hambre desde ayer.",
            "orina": "Al orinar no me molesta nada.",
            "deposiciones": "No he tenido diarrea, la última deposición fue normal.",
            "antecedentes": "No tengo enfermedades ni operaciones previas.",
            "alergias": "No soy alérgico a nada que yo sepa.",
        },
        "key_questions": ["dolor", "fiebre", "nauseas", "apetito", "antecedentes"],
        "exploration_findings": {
            "abdomen": "Abdomen doloroso a la palpación en fosa ilíaca derecha.",
            "blumberg": "Signo de Blumberg positivo (dolor de rebote en FID).",
            "mcburney": "Dolor selectivo en el punto de McBurney.",
            "psoas": "Signo del psoas positivo.",
            "temperatura": "Temperatura axilar 38.2 ºC.",
        },
        "key_explorations": ["abdomen", "blumberg", "mcburney"],
        "test_results": {
            "hemograma": "Leucocitosis 15.400/µL con neutrofilia y desviación izquierda.",
            "pcr": "PCR elevada: 68 mg/L.",
            "ecografia": "Ecografía: apéndice engrosado (9 mm), no compresible, con líquido periapendicular.",
            "orina": "Sedimento de orina normal.",
            "embarazo": "No procede (paciente varón).",
        },
        "key_tests": ["hemograma", "ecografia"],
        "correct_diagnosis": "Apendicitis aguda",
        "diagnosis_keywords": ["apendicitis"],
        "differential": ["adenitis mesentérica", "cólico nefrítico", "gastroenteritis"],
    },
    {
        "id": "case-mi-002",
        "title": "Dolor torácico en varón de mediana edad",
        "specialty": "cardiología",
        "difficulty": "advanced",
        "demographics": "Varón de 58 años, fumador e hipertenso.",
        "chief_complaint": "Dolor torácico opresivo de 40 minutos.",
        "history": "Dolor retroesternal opresivo irradiado a brazo izquierdo, con sudoración y disnea.",
        "personality": "Angustiado, refiere sensación de muerte inminente.",
        "anamnesis_qa": {
            "dolor": "Es un dolor opresivo en el centro del pecho, como si me apretaran.",
            "irradia": "Se me va hacia el brazo izquierdo y la mandíbula.",
            "desde cuando": "Empezó hace unos 40 minutos, en reposo.",
            "sudoracion": "Sí, estoy sudando mucho y frío.",
            "disnea": "Me falta el aire, doctor/a.",
            "tabaco": "Fumo un paquete al día desde los 20 años.",
            "hipertension": "Sí, tomo pastillas para la tensión.",
            "antecedentes": "Soy hipertenso y fumador; mi padre tuvo un infarto.",
            "diabetes": "No, no soy diabético.",
        },
        "key_questions": ["dolor", "irradia", "sudoracion", "antecedentes", "tabaco"],
        "exploration_findings": {
            "tension": "TA 150/95 mmHg, taquicárdico a 105 lpm.",
            "auscultacion": "Auscultación cardiopulmonar sin soplos; crepitantes basales leves.",
            "pulsos": "Pulsos periféricos simétricos y palpables.",
            "yugular": "Sin ingurgitación yugular.",
        },
        "key_explorations": ["tension", "auscultacion"],
        "test_results": {
            "ecg": "ECG: elevación del ST en cara inferior (II, III, aVF).",
            "troponina": "Troponina T ultrasensible elevada: 850 ng/L.",
            "radiografia": "Radiografía de tórax sin signos de congestión franca.",
            "hemograma": "Hemograma dentro de la normalidad.",
        },
        "key_tests": ["ecg", "troponina"],
        "correct_diagnosis": "Infarto agudo de miocardio con elevación del ST (SCACEST)",
        "diagnosis_keywords": ["infarto", "scacest", "iam", "stemi"],
        "differential": ["angina inestable", "pericarditis", "disección aórtica"],
    },
]


async def seed_cases(db: AsyncSession) -> int:
    """Siembra los casos de ejemplo si no existe ninguno. Devuelve nº insertados."""
    existing = (await db.execute(select(ClinicalCase.id))).first()
    if existing:
        return 0
    inserted = 0
    for data in SEED_CASES:
        db.add(ClinicalCase(**data))
        inserted += 1
    await db.commit()
    return inserted
