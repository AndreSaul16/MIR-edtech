from sqlalchemy import Column, String, Text, DateTime, JSON
from sqlalchemy.orm import DeclarativeBase
from datetime import datetime


class Base(DeclarativeBase):
    pass


class AnatomyModelRow(Base):
    """Catálogo de modelos anatómicos 3D servidos al visor WebXR.

    Cada fila persiste su estructura anidada (capas, estructuras, primitivos
    procedurales y estado de cámara) como JSON, de forma que la salida de la
    API reproduce exactamente el catálogo mock que hoy consume el frontend.
    """
    __tablename__ = "anatomy_models"

    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    url = Column(String, nullable=True)
    lod_url = Column(String, nullable=True)
    layers = Column(JSON, default=list)  # list[{id, label}]
    structures = Column(JSON, default=list)  # list[AnatomyStructure]
    primitives = Column(JSON, default=list)  # list[ProceduralPrimitive]
    initial_camera = Column(JSON, default=dict)  # {position, target}
    created_at = Column(DateTime, default=datetime.utcnow)
