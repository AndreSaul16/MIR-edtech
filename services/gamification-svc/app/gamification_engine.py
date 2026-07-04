"""
Gamification Engine — XP, Levels, Streaks, Badges.
Positive self-comparison only. No toxic peer ranking.
"""
import math
from enum import Enum
from typing import Optional
from pydantic import BaseModel

class BadgeType(str, Enum):
    STREAK_3 = "streak_3_days"
    STREAK_7 = "streak_7_days"
    STREAK_30 = "streak_30_days"
    TOPIC_MASTER = "topic_master"
    SPEED_DEMON = "speed_demon"
    PERFECT_SESSION = "perfect_session"
    NIGHT_OWL = "night_owl"
    EARLY_BIRD = "early_bird"
    EXPLORER = "explorer"
    COMEBACK = "comeback"

class Badge(BaseModel):
    type: BadgeType
    name: str
    description: str
    icon: str

BADGE_DEFINITIONS: dict[BadgeType, Badge] = {
    BadgeType.STREAK_3: Badge(type=BadgeType.STREAK_3, name="Constancia Bronce", description="3 días seguidos estudiando", icon="star_bronze"),
    BadgeType.STREAK_7: Badge(type=BadgeType.STREAK_7, name="Constancia Plata", description="7 días seguidos estudiando", icon="star_silver"),
    BadgeType.STREAK_30: Badge(type=BadgeType.STREAK_30, name="Constancia Oro", description="30 días seguidos estudiando", icon="star_gold"),
    BadgeType.TOPIC_MASTER: Badge(type=BadgeType.TOPIC_MASTER, name="Maestro", description="Dominio completo de un tema", icon="crown"),
    BadgeType.SPEED_DEMON: Badge(type=BadgeType.SPEED_DEMON, name="Velocista", description="Respondiste correctamente en < 3 segundos 10 veces", icon="bolt"),
    BadgeType.PERFECT_SESSION: Badge(type=BadgeType.PERFECT_SESSION, name="Sesión Perfecta", description="100% de aciertos en una sesión", icon="diamond"),
    BadgeType.NIGHT_OWL: Badge(type=BadgeType.NIGHT_OWL, name="Búho Nocturno", description="Estudiaste después de las 10 PM", icon="moon"),
    BadgeType.EARLY_BIRD: Badge(type=BadgeType.EARLY_BIRD, name="Madrugador", description="Estudiaste antes de las 6 AM", icon="sunrise"),
    BadgeType.EXPLORER: Badge(type=BadgeType.EXPLORER, name="Explorador", description="Estudiaste 5 temas diferentes", icon="compass"),
    BadgeType.COMEBACK: Badge(type=BadgeType.COMEBACK, name="Regreso Triunfal", description="Regresaste después de 7+ días de ausencia", icon="phoenix"),
}

def xp_for_level(level: int) -> int:
    """XP required to reach this level. Formula: 100 * level^1.5"""
    return math.ceil(100 * (level ** 1.5))

def level_for_xp(total_xp: int) -> int:
    """Calculate level from total XP."""
    level = math.floor((total_xp / 100) ** (2/3))
    return max(1, level)

def xp_for_correct_answer(difficulty: float, response_time_ms: int, streak_count: int) -> int:
    """XP awarded for a correct answer. Factors: difficulty, speed, streak."""
    base_xp = 10
    # Difficulty bonus: harder questions give more XP
    difficulty_multiplier = 1 + max(0, difficulty / 5)
    # Speed bonus: faster answers give more XP
    speed_multiplier = max(0.5, min(2.0, 15000 / max(response_time_ms, 1000)))
    # Streak bonus: each consecutive correct adds +1 XP (max +10)
    streak_bonus = min(streak_count, 10)
    
    return round(base_xp * difficulty_multiplier * speed_multiplier) + streak_bonus

def xp_to_next_level(current_xp: int) -> int:
    """XP needed to reach next level."""
    current_level = level_for_xp(current_xp)
    next_level_xp = xp_for_level(current_level + 1)
    return max(0, next_level_xp - current_xp)

def check_badges(
    streak_days: int,
    topics_studied: int,
    perfect_sessions: int,
    speed_answers: int,
    days_since_last_activity: Optional[int],
    session_hour: int,
) -> list[Badge]:
    """Check which badges should be awarded based on current stats."""
    badges = []
    
    if streak_days >= 30:
        badges.append(BADGE_DEFINITIONS[BadgeType.STREAK_30])
    elif streak_days >= 7:
        badges.append(BADGE_DEFINITIONS[BadgeType.STREAK_7])
    elif streak_days >= 3:
        badges.append(BADGE_DEFINITIONS[BadgeType.STREAK_3])
    
    if topics_studied >= 5:
        badges.append(BADGE_DEFINITIONS[BadgeType.EXPLORER])
    
    if perfect_sessions >= 1:
        badges.append(BADGE_DEFINITIONS[BadgeType.PERFECT_SESSION])
    
    if speed_answers >= 10:
        badges.append(BADGE_DEFINITIONS[BadgeType.SPEED_DEMON])
    
    if session_hour >= 22 or session_hour < 6:
        badges.append(BADGE_DEFINITIONS[BadgeType.NIGHT_OWL] if session_hour >= 22 else BADGE_DEFINITIONS[BadgeType.EARLY_BIRD])
    
    if days_since_last_activity is not None and days_since_last_activity >= 7:
        badges.append(BADGE_DEFINITIONS[BadgeType.COMEBACK])
    
    return badges
