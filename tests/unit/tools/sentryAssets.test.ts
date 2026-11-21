/**
 * Stage 3d: the sentry turret's crossbow from tools/assets.mjs (KayKit Adventurers, CC0):
 * committed, static (a mesh, no skin, no clips) with its texture embedded.
 */
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { beforeAll, describe, expect, it } from 'vitest';
import { MODEL_FILES } from '../../../client/src/render/clips';

const OUT = join(import.meta.dirname, '../../../client/public/models');
let io: NodeIO;

beforeAll(async () => {
  await MeshoptDecoder.ready;
  io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
});

describe('the sentry model', () => {
  for (const f of [MODEL_FILES.sentry]) {
    it(`${f}: a static textured mesh, under 100 KB`, async () => {
      expect(existsSync(join(OUT, f))).toBe(true);
      const root = (await io.read(join(OUT, f))).getRoot();
      expect(root.listMeshes().length).toBeGreaterThan(0);
      expect(root.listSkins()).toHaveLength(0);
      expect(root.listAnimations()).toHaveLength(0);
      expect(root.listTextures().length).toBe(1);
      expect(statSync(join(OUT, f)).size).toBeLessThan(100 * 1024);
    });
  }
});
