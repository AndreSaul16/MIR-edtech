'use client';

import { useEffect } from 'react';
import { useGLTF } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { Material, Mesh, type Object3D } from 'three';
import type { AnatomyStructure } from '@/lib/anatomy/types';

/**
 * Ruta del decodificador Draco (WASM). Google sirve los binarios versionados
 * en gstatic; el DracoLoader los descarga y decodifica en un Web Worker, tal y
 * como exige ADR-011 (evitar bloquear el hilo principal y prevenir context loss
 * de WebGL en móvil).
 */
const DRACO_DECODER_PATH = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

// Configura el DracoLoader interno de drei una única vez (idempotente).
useGLTF.setDecoderPath(DRACO_DECODER_PATH);

interface ModelLoaderProps {
  url: string;
  visibleLayers: string[];
  structures: AnatomyStructure[];
  onSelect: (meshName: string) => void;
}

/** Libera geometrías y materiales de un subárbol para evitar fugas de memoria WebGL. */
function disposeObject(root: Object3D): void {
  root.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    child.geometry.dispose();
    const material = child.material;
    if (Array.isArray(material)) {
      material.forEach((m: Material) => m.dispose());
    } else if (material instanceof Material) {
      material.dispose();
    }
  });
}

/**
 * Carga perezosa de un modelo glTF con descompresión Draco (Suspense).
 *
 * `useGLTF(url, true)` activa el DracoLoader. El componente suspende hasta que
 * el `.glb` está decodificado; el fallback lo aporta el `<Suspense>` padre.
 */
export function ModelLoader({ url, visibleLayers, structures, onSelect }: ModelLoaderProps) {
  const { scene } = useGLTF(url, true);

  // Aplica visibilidad de capas mapeando el nombre del mesh -> capa.
  useEffect(() => {
    const layerByMesh = new Map<string, string>();
    for (const structure of structures) {
      for (const meshId of structure.meshIds) {
        layerByMesh.set(meshId, structure.layerId);
      }
    }
    scene.traverse((child) => {
      const layerId = layerByMesh.get(child.name);
      if (layerId !== undefined) {
        child.visible = visibleLayers.includes(layerId);
      }
    });
  }, [scene, structures, visibleLayers]);

  // Dispose al desmontar: libera GPU y purga la caché de drei para este asset.
  useEffect(() => {
    return () => {
      disposeObject(scene);
      useGLTF.clear(url);
    };
  }, [scene, url]);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelect(event.object.name);
  };

  return <primitive object={scene} onClick={handleClick} />;
}
