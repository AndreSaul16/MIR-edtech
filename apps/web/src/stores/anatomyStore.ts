import { create } from 'zustand';
import { getAnatomyModel } from '@/lib/anatomy/models';
import type {
  AnatomyModel,
  AnatomyStructure,
  CameraState,
} from '@/lib/anatomy/types';

const DEFAULT_CAMERA: CameraState = { position: [0, 0, 4], target: [0, 0, 0] };

interface AnatomyStore {
  currentModel: AnatomyModel | null;
  structures: AnatomyStructure[];
  /** Ids de las capas actualmente visibles. */
  visibleLayers: string[];
  cameraState: CameraState;
  selectedStructure: AnatomyStructure | null;
  loading: boolean;
  error: string | null;

  loadModel: (modelId: string) => Promise<void>;
  toggleLayer: (layerId: string) => void;
  selectStructure: (structureId: string | null) => void;
  setCameraState: (cameraState: CameraState) => void;
  reset: () => void;
}

export const useAnatomyStore = create<AnatomyStore>((set, get) => ({
  currentModel: null,
  structures: [],
  visibleLayers: [],
  cameraState: DEFAULT_CAMERA,
  selectedStructure: null,
  loading: false,
  error: null,

  loadModel: async (modelId) => {
    set({ loading: true, error: null });
    // Nota: el catálogo es estático (mock). Cuando exista un backend de assets,
    // aquí se haría el fetch de metadatos del modelo y se resolvería la URL del
    // `.glb` (Draco) en el CDN antes de renderizar.
    const model = getAnatomyModel(modelId);
    if (!model) {
      set({ loading: false, error: `Modelo "${modelId}" no encontrado` });
      return;
    }
    set({
      currentModel: model,
      structures: model.structures,
      visibleLayers: model.layers.map((layer) => layer.id),
      cameraState: model.initialCamera,
      selectedStructure: null,
      loading: false,
      error: null,
    });
  },

  toggleLayer: (layerId) => {
    const { visibleLayers } = get();
    set({
      visibleLayers: visibleLayers.includes(layerId)
        ? visibleLayers.filter((id) => id !== layerId)
        : [...visibleLayers, layerId],
    });
  },

  selectStructure: (structureId) => {
    if (structureId === null) {
      set({ selectedStructure: null });
      return;
    }
    const structure = get().structures.find((s) => s.id === structureId) ?? null;
    set({ selectedStructure: structure });
  },

  setCameraState: (cameraState) => set({ cameraState }),

  reset: () =>
    set({
      currentModel: null,
      structures: [],
      visibleLayers: [],
      cameraState: DEFAULT_CAMERA,
      selectedStructure: null,
      loading: false,
      error: null,
    }),
}));
