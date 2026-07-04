'use client';

import { Billboard, Text } from '@react-three/drei';
import type { AnatomyStructure } from '@/lib/anatomy/types';

interface StructureTooltipProps {
  structure: AnatomyStructure;
}

const PANEL_WIDTH = 1.8;
const PANEL_HEIGHT = 0.7;

/**
 * Etiqueta flotante 3D para la estructura seleccionada.
 *
 * Se renderiza como geometría WebGL (`Text` de troika + panel) dentro de un
 * `Billboard` que siempre encara la cámara. A diferencia de un overlay DOM
 * (`Html`), esto es legible tanto en pantalla plana como dentro de una sesión
 * WebXR inmersiva (AR/VR), donde el DOM no se pinta (criterio TICKET-017).
 */
export function StructureTooltip({ structure }: StructureTooltipProps) {
  return (
    <Billboard position={structure.labelPosition}>
      {/* Panel de fondo semitransparente. */}
      <mesh>
        <planeGeometry args={[PANEL_WIDTH, PANEL_HEIGHT]} />
        <meshBasicMaterial color="#14141f" transparent opacity={0.92} />
      </mesh>
      {/* Borde de acento. */}
      <mesh position={[0, 0, -0.001]}>
        <planeGeometry args={[PANEL_WIDTH + 0.04, PANEL_HEIGHT + 0.04]} />
        <meshBasicMaterial color="#00d4aa" transparent opacity={0.6} />
      </mesh>
      <Text
        position={[0, 0.16, 0.01]}
        fontSize={0.18}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
        maxWidth={PANEL_WIDTH - 0.2}
        textAlign="center"
      >
        {structure.name}
      </Text>
      <Text
        position={[0, -0.12, 0.01]}
        fontSize={0.1}
        color="#a0a0b0"
        anchorX="center"
        anchorY="middle"
        maxWidth={PANEL_WIDTH - 0.2}
        textAlign="center"
      >
        {structure.description}
      </Text>
    </Billboard>
  );
}
