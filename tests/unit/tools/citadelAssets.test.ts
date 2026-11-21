/**
 * Stage 3a: the citadel models from tools/assets.mjs (KayKit Medieval Hexagon, CC0): committed,
 * static (a mesh, no skin, no clips) with the atlas texture embedded.
 */
import { existsSync } from 'node:fs';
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

describe('the citadel models', () => {
  for (const f of [MODEL_FILES.citadel, MODEL_FILES.citadelRuin]) {
    it(`${f}: a static textured mesh, under 200 KB`, async () => {
      expect(existsSync(join(OUT, f))).toBe(true);
      const root = (await io.read(join(OUT, f))).getRoot();
      expect(root.listMeshes().length).toBeGreaterThan(0);
      expect(root.listSkins()).toHaveLength(0);
      expect(root.listAnimations()).toHaveLength(0);
      expect(root.listTextures().length).toBe(1);
      const { size } = await import('node:fs').then((fs) => fs.statSync(join(OUT, f)));
      expect(size).toBeLessThan(200 * 1024);
    });
  }
});
