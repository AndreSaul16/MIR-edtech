"""Base de conocimiento clínica para el generador determinista.

Cada entrada aporta los elementos coherentes de un caso MIR: presentación,
antecedentes, exploración, laboratorio, diagnóstico, tratamiento de primera
línea, distractores plausibles y explicación anclable. La coherencia interna
(síntomas↔diagnóstico↔tratamiento) es lo que valida CoVe.
"""

from __future__ import annotations

CLINICAL_KB: dict[str, dict] = {
    "cardiologia": {
        "specialty": "CARD",
        "presentation": (
            "Varón de 68 años acude por disnea de esfuerzo progresiva y edemas "
            "maleolares de 3 semanas de evolución."
        ),
        "history": "Antecedentes de HTA e infarto de miocardio previo.",
        "exam": "crepitantes bibasales, ingurgitación yugular y FEVI 30% en ecocardiograma",
        "labs": "NT-proBNP elevado; radiografía con cardiomegalia y redistribución vascular",
        "nuance": (
            "El cuadro es compatible con insuficiencia cardíaca con fracción de "
            "eyección reducida (ICFEr)."
        ),
        "diagnosis": "Insuficiencia cardíaca con FE reducida",
        "first_line": "IECA (o ARNI) junto con betabloqueante y antagonista de mineralocorticoides",
        "distractors": [
            "Digoxina como monoterapia inicial",
            "Amiodarona de forma crónica",
            "Verapamilo para mejorar la contractilidad",
            "Antibioterapia empírica de amplio espectro",
        ],
        "explanation": (
            "En la ICFEr, los IECA/ARNI, betabloqueantes, antagonistas de "
            "mineralocorticoides e inhibidores SGLT2 reducen mortalidad y son el "
            "tratamiento de primera línea."
        ),
    },
    "nefrologia": {
        "specialty": "NEFRO",
        "presentation": (
            "Mujer de 55 años con oliguria, edemas y elevación de creatinina en "
            "las últimas 48 horas."
        ),
        "history": "Antecedente de toma reciente de AINE por lumbalgia.",
        "exam": "TA 150/95 mmHg, sin datos de sobrecarga grave",
        "labs": "creatinina 3.2 mg/dl, sodio urinario bajo y sedimento sin cilindros",
        "nuance": "El patrón sugiere fracaso renal agudo prerrenal por AINE.",
        "diagnosis": "Fracaso renal agudo prerrenal",
        "first_line": "Retirar el AINE y optimizar la volemia con cristaloides",
        "distractors": [
            "Iniciar hemodiálisis urgente de entrada",
            "Administrar dosis altas de diuréticos de asa",
            "Comenzar corticoides a dosis altas",
            "Nefrostomía percutánea inmediata",
        ],
        "explanation": (
            "El FRA prerrenal por AINE se corrige retirando el agente causal y "
            "restaurando la perfusión renal con fluidoterapia."
        ),
    },
    "neumologia": {
        "specialty": "NEUM",
        "presentation": (
            "Varón de 72 años fumador con tos productiva, fiebre y disnea de 4 días."
        ),
        "history": "EPOC conocido en tratamiento con broncodilatadores.",
        "exam": "crepitantes en base derecha y saturación de O2 del 90%",
        "labs": "radiografía con condensación en lóbulo inferior derecho y leucocitosis",
        "nuance": "El cuadro corresponde a una neumonía adquirida en la comunidad.",
        "diagnosis": "Neumonía adquirida en la comunidad",
        "first_line": "Antibioterapia empírica (betalactámico + macrólido) según gravedad",
        "distractors": [
            "Corticoides inhalados como único tratamiento",
            "Anticoagulación plena empírica",
            "Broncodilatadores exclusivamente",
            "Observación sin tratamiento antibiótico",
        ],
        "explanation": (
            "La NAC se trata con antibioterapia empírica precoz ajustada a la "
            "gravedad (p. ej. escala CURB-65)."
        ),
    },
    "endocrinologia": {
        "specialty": "ENDO",
        "presentation": (
            "Mujer de 48 años con poliuria, polidipsia y pérdida de peso de 2 meses."
        ),
        "history": "Antecedentes familiares de diabetes mellitus tipo 2.",
        "exam": "IMC 31, sin cetosis ni deshidratación grave",
        "labs": "glucemia en ayunas 168 mg/dl y HbA1c 8.1%",
        "nuance": "Los criterios establecen el diagnóstico de diabetes mellitus tipo 2.",
        "diagnosis": "Diabetes mellitus tipo 2",
        "first_line": "Metformina junto con modificación del estilo de vida",
        "distractors": [
            "Insulinización intensiva inmediata",
            "Sulfonilurea como primera opción",
            "Únicamente dieta sin fármacos",
            "Corticoterapia para el control glucémico",
        ],
        "explanation": (
            "La metformina es el fármaco de primera línea en la DM2, junto con "
            "cambios en el estilo de vida; la insulina se reserva para casos "
            "seleccionados."
        ),
    },
}


def fallback_topic() -> str:
    """Tema por defecto cuando no se reconoce especialidad/concepto."""
    return "cardiologia"
