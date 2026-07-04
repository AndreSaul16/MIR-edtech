import 'server-only';
import { z } from 'zod';
import { serverFetch } from '@/lib/api/server';
import type { AnatomyModel } from './types';
import { ANATOMY_MODELS, getAnatomyModel as getMockModel } from './models';

/**
 * Acceso a datos de anatomía. Fuente de verdad: anatomy-svc (vía gateway/BFF).
 * Si el backend no está disponible (sin sesión, offline, build estático), cae
 * al catálogo local para mantener la experiencia offline-first y el
 * generateStaticParams del build.
 */

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

const shape = z.union([
  z.object({ type: z.literal('sphere'), radius: z.number() }),
  z.object({ type: z.literal('box'), size: vec3 }),
  z.object({
    type: z.literal('cylinder'),
    radiusTop: z.number(),
    radiusBottom: z.number(),
    height: z.number(),
  }),
  z.object({ type: z.literal('torus'), radius: z.number(), tube: z.number() }),
  z.object({ type: z.literal('cone'), radius: z.number(), height: z.number() }),
  z.object({ type: z.literal('capsule'), radius: z.number(), length: z.number() }),
]);

const modelSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  url: z.string().nullable(),
  lodUrl: z.string().nullable().optional(),
  layers: z.array(z.object({ id: z.string(), label: z.string() })),
  structures: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string(),
      layerId: z.string(),
      meshIds: z.array(z.string()),
      labelPosition: vec3,
    }),
  ),
  primitives: z.array(
    z.object({
      meshId: z.string(),
      layerId: z.string(),
      shape,
      position: vec3,
      rotation: vec3.optional(),
      color: z.string(),
    }),
  ),
  initialCamera: z.object({ position: vec3, target: vec3 }),
}) satisfies z.ZodType<AnatomyModel>;

const modelListSchema = z.array(modelSchema);

export async function getAnatomyModels(): Promise<readonly AnatomyModel[]> {
  const models = await serverFetch('anatomy/models', modelListSchema);
  return models && models.length > 0 ? models : ANATOMY_MODELS;
}

export async function getAnatomyModelById(id: string): Promise<AnatomyModel | null> {
  const model = await serverFetch(`anatomy/models/${id}`, modelSchema);
  return model ?? getMockModel(id);
}
