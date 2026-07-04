import type { AnatomyModel } from './types';

/**
 * Catálogo de modelos anatómicos (mock).
 *
 * DECISIÓN DE ASSET (ADR-011): no se incluyen binarios `.glb` en el repo. Los
 * modelos de ejemplo (`url: null`) se renderizan con geometría procedural para
 * que el visor funcione end-to-end sin descargar assets. El punto de
 * integración del CDN queda explícito: asigna a `url`/`lodUrl` la ruta del
 * `.glb` comprimido con Draco (Cloudflare R2) y el visor cambiará
 * automáticamente al pipeline `useGLTF` + DracoLoader (ver `ModelLoader.tsx`).
 *
 * Ejemplo de integración real:
 *   url:    `${CDN_BASE}/anatomy/heart/heart.draco.glb`,
 *   lodUrl: `${CDN_BASE}/anatomy/heart/heart.lod.draco.glb`,
 */

const HEART: AnatomyModel = {
  id: 'heart',
  name: 'Corazón',
  description: 'Anatomía cardíaca: cámaras y grandes vasos.',
  url: null,
  lodUrl: null,
  initialCamera: { position: [0, 0.5, 4], target: [0, 0, 0] },
  layers: [
    { id: 'chambers', label: 'Cámaras' },
    { id: 'vessels', label: 'Grandes vasos' },
  ],
  structures: [
    {
      id: 'atria',
      name: 'Aurículas',
      description: 'Cavidades superiores que reciben la sangre venosa.',
      layerId: 'chambers',
      meshIds: ['left-atrium', 'right-atrium'],
      labelPosition: [0, 1.3, 0],
    },
    {
      id: 'ventricles',
      name: 'Ventrículos',
      description: 'Cavidades inferiores que bombean la sangre al organismo.',
      layerId: 'chambers',
      meshIds: ['left-ventricle', 'right-ventricle'],
      labelPosition: [0, -1.2, 0.4],
    },
    {
      id: 'aorta',
      name: 'Aorta',
      description: 'Arteria principal que distribuye sangre oxigenada.',
      layerId: 'vessels',
      meshIds: ['aorta'],
      labelPosition: [-0.9, 1.9, 0],
    },
    {
      id: 'pulmonary-trunk',
      name: 'Tronco pulmonar',
      description: 'Conduce sangre venosa hacia los pulmones.',
      layerId: 'vessels',
      meshIds: ['pulmonary-artery'],
      labelPosition: [0.9, 1.9, 0],
    },
  ],
  primitives: [
    {
      meshId: 'left-atrium',
      layerId: 'chambers',
      shape: { type: 'sphere', radius: 0.55 },
      position: [-0.5, 0.7, 0],
      color: '#c0344d',
    },
    {
      meshId: 'right-atrium',
      layerId: 'chambers',
      shape: { type: 'sphere', radius: 0.55 },
      position: [0.5, 0.7, 0],
      color: '#a82c42',
    },
    {
      meshId: 'left-ventricle',
      layerId: 'chambers',
      shape: { type: 'cone', radius: 0.7, height: 1.6 },
      position: [-0.35, -0.5, 0],
      rotation: [Math.PI, 0, 0.1],
      color: '#d94f66',
    },
    {
      meshId: 'right-ventricle',
      layerId: 'chambers',
      shape: { type: 'cone', radius: 0.65, height: 1.5 },
      position: [0.45, -0.5, 0.1],
      rotation: [Math.PI, 0, -0.1],
      color: '#c53d55',
    },
    {
      meshId: 'aorta',
      layerId: 'vessels',
      shape: { type: 'cylinder', radiusTop: 0.22, radiusBottom: 0.28, height: 1.6 },
      position: [-0.5, 1.6, 0],
      rotation: [0, 0, 0.25],
      color: '#e88aa0',
    },
    {
      meshId: 'pulmonary-artery',
      layerId: 'vessels',
      shape: { type: 'cylinder', radiusTop: 0.2, radiusBottom: 0.26, height: 1.5 },
      position: [0.5, 1.55, 0],
      rotation: [0, 0, -0.25],
      color: '#7aa7e8',
    },
  ],
};

const CIRCLE_OF_WILLIS: AnatomyModel = {
  id: 'circle-of-willis',
  name: 'Polígono de Willis',
  description: 'Anastomosis arterial de la base del cerebro.',
  url: null,
  lodUrl: null,
  initialCamera: { position: [0, 0, 4.5], target: [0, 0, 0] },
  layers: [
    { id: 'anterior', label: 'Circulación anterior' },
    { id: 'posterior', label: 'Circulación posterior' },
    { id: 'carotid', label: 'Carótidas internas' },
  ],
  structures: [
    {
      id: 'polygon',
      name: 'Polígono arterial',
      description: 'Anillo anastomótico que conecta ambos sistemas carotídeos.',
      layerId: 'anterior',
      meshIds: ['willis-ring'],
      labelPosition: [0, 1.4, 0],
    },
    {
      id: 'basilar',
      name: 'Arteria basilar',
      description: 'Formada por la unión de ambas arterias vertebrales.',
      layerId: 'posterior',
      meshIds: ['basilar-artery'],
      labelPosition: [0, -1.5, 0],
    },
    {
      id: 'carotids',
      name: 'Carótidas internas',
      description: 'Aportan la mayor parte del flujo cerebral anterior.',
      layerId: 'carotid',
      meshIds: ['left-ica', 'right-ica'],
      labelPosition: [1.6, -0.6, 0],
    },
  ],
  primitives: [
    {
      meshId: 'willis-ring',
      layerId: 'anterior',
      shape: { type: 'torus', radius: 1.0, tube: 0.14 },
      position: [0, 0.3, 0],
      rotation: [Math.PI / 2, 0, 0],
      color: '#c0344d',
    },
    {
      meshId: 'basilar-artery',
      layerId: 'posterior',
      shape: { type: 'cylinder', radiusTop: 0.13, radiusBottom: 0.13, height: 1.2 },
      position: [0, -1.0, 0],
      color: '#7aa7e8',
    },
    {
      meshId: 'left-ica',
      layerId: 'carotid',
      shape: { type: 'cylinder', radiusTop: 0.11, radiusBottom: 0.11, height: 1.1 },
      position: [-1.05, -0.7, 0],
      rotation: [0, 0, 0.2],
      color: '#00d4aa',
    },
    {
      meshId: 'right-ica',
      layerId: 'carotid',
      shape: { type: 'cylinder', radiusTop: 0.11, radiusBottom: 0.11, height: 1.1 },
      position: [1.05, -0.7, 0],
      rotation: [0, 0, -0.2],
      color: '#00d4aa',
    },
  ],
};

export const ANATOMY_MODELS: readonly AnatomyModel[] = [HEART, CIRCLE_OF_WILLIS];

/** Devuelve el modelo del catálogo o `null` si el id no existe. */
export function getAnatomyModel(modelId: string): AnatomyModel | null {
  return ANATOMY_MODELS.find((model) => model.id === modelId) ?? null;
}
