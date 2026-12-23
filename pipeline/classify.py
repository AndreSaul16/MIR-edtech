"""Deterministic, auditable lexical classification against the closed taxonomy.

Confidence is a heuristic evidence score, not a calibrated probability. No answer
key, bibliography, model, API, or neighbouring question is used for lexical scores.
"""
from __future__ import annotations

import math
import re
import unicodedata
from collections import Counter

STOP = set('para como sobre entre tiene desde hasta todos todas general relacion tratamiento enfermedad enfermedades diagnostico paciente pacientes clinica clinico sindrome patologia pruebas valoracion sintomas alteraciones sistema complicaciones'.split())
STOP.update('los las del con una uno unos unas por que cual cuales sus este esta estos estas esto ese esa esos esas mas menos muy sin son sea ser sido tiene tienen hay fue tras antes despues durante cuando donde debe deben respecto siguiente siguientes indique senale correcta correcto incorrecta incorrecto relacion caso casos anos ano ademas presenta presentar principal principales manifestacion manifestaciones sindromes principios tecnica tecnicas uso'.split())
STOP.update('consulta muestra familia familiares dolor disnea urgencias interes antecedentes exploracion hallazgo hallazgos sistemica sistemicas'.split())


def normalize(text: str) -> str:
    return ''.join(c for c in unicodedata.normalize('NFKD', text.lower()) if not unicodedata.combining(c))


def tokens(text: str) -> set[str]:
    # Prefixes cover common Spanish singular/plural/adjectival variants; short acronyms stay literal.
    return {w[:7] if len(w) > 7 else w for w in re.findall(r'[a-z0-9]+', normalize(text))
            if len(w) >= 3 and w not in STOP}


class KeywordClassifier:
    def __init__(self, taxonomy: dict[str, list[str]], aliases: dict | None = None):
        self.taxonomy = taxonomy
        aliases = aliases or {}
        self.topics = {(s, t): tokens(t + ' ' + ' '.join(aliases.get('topics', {}).get(s, {}).get(t, [])))
                       for s, ts in taxonomy.items() for t in ts if t != 'General'}
        self.subjects = {s: tokens(s + ' ' + ' '.join(aliases.get('subjects', {}).get(s, []))) |
                         set().union(*(self.topics[s, t] for t in ts if t != 'General'))
                         for s, ts in taxonomy.items()}
        frequency = Counter(w for words in self.subjects.values() for w in words)
        self.weights = {w: math.log(1 + len(taxonomy) / count) for w, count in frequency.items()}

    def classify(self, q: dict, subject: str | None = None) -> dict:
        stem = tokens(q['enunciado'])
        options = tokens(' '.join(q['opciones']))
        def score(words):
            return sum(self.weights.get(w, 1) * (2 if w in stem else 0.35)
                       for w in words & (stem | options))
        ranked = sorted(((score(words), s) for s, words in self.subjects.items()),
                        key=lambda pair: (-pair[0], pair[1]))
        best, runner = ranked[0][0], ranked[1][0]
        chosen = subject or (ranked[0][1] if best else 'Medicina Familiar y Comunitaria')
        if chosen not in self.taxonomy:
            chosen = next(iter(self.taxonomy))  # Only for custom closed test taxonomies.
        topic_rank = sorted(((score(words), t) for (s, t), words in self.topics.items() if s == chosen),
                            key=lambda pair: (-pair[0], pair[1]))
        topic_score, topic = topic_rank[0] if topic_rank else (0, 'General')
        if topic_score == 0:
            topic = 'General'
        confidence = round(min(0.85, (best / (best + 6)) * (best - runner) / best), 3) if best else 0.0
        matched = sorted(self.subjects[chosen] & (stem | options))
        return {'asignatura': chosen, 'tema': topic, 'method': 'block' if subject else 'keywords',
                'confidence': 0.9 if subject else confidence, 'keyword_confidence': confidence,
                'topic_score': round(topic_score, 3), 'matched': matched,
                'needs_review': not subject or topic == 'General'}
