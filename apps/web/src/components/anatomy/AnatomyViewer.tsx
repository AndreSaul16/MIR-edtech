'use client';

import { Suspense, useEffect, useState } from 'react';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { Bounds, Html, OrbitControls, useProgress } from '@react-three/drei';
import {
  XR,
  XROrigin,
  createXRStore,
  useXRSessionModeSupported,
} from '@react-three/xr';
import { useStore } from 'zustand';
import { Glasses, Loader2, X } from 'lucide-react';
import { useAnatomyStore } from '@/stores/anatomyStore';
import type {
  AnatomyModel,
  PrimitiveShape,
  ProceduralPrimitive,
  Vec3,
} from '@/lib/anatomy/types';
import { ModelLoader } from './ModelLoader';
import { StructureTooltip } from './StructureTooltip';
import { LayerToggle } from './LayerToggle';

/** Store XR compartido por el visor (creado una sola vez por montaje). */
type ViewerXRStore = ReturnType<typeof createXRStore>;

/** Renderiza la geometría de un primitivo procedural con args tipados. */
function ShapeGeometry({ shape }: { shape: PrimitiveShape }) {
  switch (shape.type) {
    case 'sphere':
      return <sphereGeometry args={[shape.radius, 32, 32]} />;
    case 'box':
      return <boxGeometry args={[shape.size[0], shape.size[1], shape.size[2]]} />;
    case 'cylinder':
      return (
        <cylinderGeometry args={[shape.radiusTop, shape.radiusBottom, shape.height, 32]} />
      );
    case 'torus':
      return <torusGeometry args={[shape.radius, shape.tube, 24, 64]} />;
    case 'cone':
      return <coneGeometry args={[shape.radius, shape.height, 32]} />;
    case 'capsule':
      return <capsuleGeometry args={[shape.radius, shape.length, 8, 24]} />;
  }
}

interface ProceduralModelProps {
  primitives: ProceduralPrimitive[];
  visibleLayers: string[];
  highlightedMeshIds: Set<string>;
  onSelect: (meshName: string) => void;
}

/**
 * Modelo de respaldo (sin asset glTF): construye la anatomía con geometría
 * primitiva. Cada mesh se nombra con `meshId` para que el raycaster de R3F lo
 * mapee a una estructura, igual que un mesh de un `.glb` real.
 */
function ProceduralModel({
  primitives,
  visibleLayers,
  highlightedMeshIds,
  onSelect,
}: ProceduralModelProps) {
  return (
    <group>
      {primitives.map((primitive) => {
        if (!visibleLayers.includes(primitive.layerId)) return null;
        const highlighted = highlightedMeshIds.has(primitive.meshId);
        const rotation: Vec3 = primitive.rotation ?? [0, 0, 0];
        return (
          <mesh
            key={primitive.meshId}
            name={primitive.meshId}
            position={[primitive.position[0], primitive.position[1], primitive.position[2]]}
            rotation={[rotation[0], rotation[1], rotation[2]]}
            onClick={(event: ThreeEvent<MouseEvent>) => {
              event.stopPropagation();
              onSelect(primitive.meshId);
            }}
          >
            <ShapeGeometry shape={primitive.shape} />
            <meshStandardMaterial
              color={primitive.color}
              roughness={0.5}
              metalness={0.1}
              emissive={highlighted ? '#00d4aa' : '#000000'}
              emissiveIntensity={highlighted ? 0.6 : 0}
            />
          </mesh>
        );
      })}
    </group>
  );
}

/** Fallback de carga (overlay DOM sobre el canvas mientras se decodifica el glTF). */
function LoadingFallback() {
  const { progress } = useProgress();
  return (
    <Html center>
      <div className="flex flex-col items-center gap-2 text-text-muted">
        <Loader2 className="size-6 animate-spin text-accent" aria-hidden />
        <span className="text-sm">Cargando modelo… {Math.round(progress)}%</span>
      </div>
    </Html>
  );
}

function AnatomyScene({ model }: { model: AnatomyModel }) {
  const visibleLayers = useAnatomyStore((s) => s.visibleLayers);
  const selectedStructure = useAnatomyStore((s) => s.selectedStructure);
  const selectStructure = useAnatomyStore((s) => s.selectStructure);

  const handleSelect = (meshName: string) => {
    const structure = model.structures.find((s) => s.meshIds.includes(meshName));
    selectStructure(structure ? structure.id : null);
  };

  const highlightedMeshIds = new Set(selectedStructure?.meshIds ?? []);

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 5, 5]} intensity={1.2} />
      <directionalLight position={[-5, -3, -5]} intensity={0.4} />

      <Bounds fit clip observe margin={1.2}>
        {model.url ? (
          <ModelLoader
            url={model.url}
            visibleLayers={visibleLayers}
            structures={model.structures}
            onSelect={handleSelect}
          />
        ) : (
          <ProceduralModel
            primitives={model.primitives}
            visibleLayers={visibleLayers}
            highlightedMeshIds={highlightedMeshIds}
            onSelect={handleSelect}
          />
        )}
      </Bounds>

      {selectedStructure ? <StructureTooltip structure={selectedStructure} /> : null}
    </>
  );
}

/**
 * Botón "Entrar en VR/AR". Solo se muestra si el navegador soporta WebXR y el
 * modo (AR preferente, VR como alternativa) está disponible. Fuera del `Canvas`.
 */
function XRModeButton({ store }: { store: ViewerXRStore }) {
  const arSupported = useXRSessionModeSupported('immersive-ar');
  const vrSupported = useXRSessionModeSupported('immersive-vr');
  const session = useStore(store, (s) => s.session);

  const mode: 'immersive-ar' | 'immersive-vr' | null = arSupported
    ? 'immersive-ar'
    : vrSupported
      ? 'immersive-vr'
      : null;

  if (mode === null) {
    return (
      <p
        role="note"
        className="rounded-button border border-border bg-surface/85 px-3 py-1.5 text-xs text-text-muted backdrop-blur"
      >
        Este dispositivo no soporta realidad inmersiva (WebXR).
      </p>
    );
  }

  if (session) {
    return (
      <button
        type="button"
        onClick={() => void session.end()}
        aria-label="Salir de la sesión inmersiva"
        className="inline-flex items-center gap-2 rounded-button bg-danger px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <X className="size-4" aria-hidden />
        Salir de {mode === 'immersive-ar' ? 'AR' : 'VR'}
      </button>
    );
  }

  const label = mode === 'immersive-ar' ? 'Entrar en AR' : 'Entrar en VR';
  return (
    <button
      type="button"
      onClick={() => void (mode === 'immersive-ar' ? store.enterAR() : store.enterVR())}
      aria-label={label}
      className="inline-flex items-center gap-2 rounded-button bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-accent"
    >
      <Glasses className="size-4" aria-hidden />
      {label}
    </button>
  );
}

interface AnatomyViewerProps {
  model: AnatomyModel;
}

/**
 * Visor de anatomía 3D con soporte WebXR (TICKET-017, ADR-011).
 *
 * - R3F `Canvas` con `OrbitControls`, iluminación y auto-encuadre (`Bounds`).
 * - Carga de glTF con Draco vía `ModelLoader` (o geometría procedural de
 *   ejemplo si el modelo no tiene `url`).
 * - `Suspense` + fallback de carga; dispose de recursos WebGL al desmontar.
 * - Modo inmersivo AR/VR con `@react-three/xr` (`createXRStore` + `<XR>`).
 */
export function AnatomyViewer({ model }: AnatomyViewerProps) {
  const loadModel = useAnatomyStore((s) => s.loadModel);
  const selectedStructure = useAnatomyStore((s) => s.selectedStructure);
  const selectStructure = useAnatomyStore((s) => s.selectStructure);
  const reset = useAnatomyStore((s) => s.reset);

  const [xrStore] = useState<ViewerXRStore>(() => createXRStore());

  useEffect(() => {
    void loadModel(model.id);
    return () => reset();
  }, [loadModel, reset, model.id]);

  const camera = model.initialCamera;

  return (
    <div className="relative h-[70dvh] min-h-[24rem] w-full overflow-hidden rounded-card border border-border bg-bg">
      {/* Controles overlay (fuera del canvas). */}
      <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="pointer-events-auto">
            <LayerToggle layers={model.layers} />
          </div>
          <div className="pointer-events-auto">
            <XRModeButton store={xrStore} />
          </div>
        </div>

        {selectedStructure ? (
          <div className="pointer-events-auto max-w-md rounded-card border border-border bg-surface/90 p-3 backdrop-blur">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-text">
                  {selectedStructure.name}
                </h2>
                <p className="mt-0.5 text-sm text-text-muted">{selectedStructure.description}</p>
              </div>
              <button
                type="button"
                onClick={() => selectStructure(null)}
                aria-label="Cerrar detalle de estructura"
                className="rounded-button p-1 text-text-muted transition-colors hover:bg-surface-elevated hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        ) : (
          <p className="pointer-events-none text-xs text-text-muted">
            Haz clic en una estructura para ver su información.
          </p>
        )}
      </div>

      <Canvas
        camera={{ position: [camera.position[0], camera.position[1], camera.position[2]], fov: 50 }}
        dpr={[1, 2]}
        onPointerMissed={() => selectStructure(null)}
      >
        <color attach="background" args={['#0a0a0f']} />
        <XR store={xrStore}>
          <XROrigin position={[0, 1, 3]} />
          <Suspense fallback={<LoadingFallback />}>
            <AnatomyScene model={model} />
          </Suspense>
          <OrbitControls
            makeDefault
            enablePan
            enableZoom
            enableRotate
            target={[camera.target[0], camera.target[1], camera.target[2]]}
          />
        </XR>
      </Canvas>
    </div>
  );
}
