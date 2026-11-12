import * as THREE from 'three';
import { TUNING } from '@crossfire/shared/tuning';

/**
 * The flag's material (stage 1g.1): a lit `MeshStandardMaterial` whose vertex shader pushes each
 * vertex sideways by `flagWave` (env.ts), so the flag waves with no CPU vertex loop.
 * `time` is the uniform to advance each frame.
 */
export function flagMaterial(): { material: THREE.MeshStandardMaterial; time: { value: number } } {
  const F = TUNING.client.env.flag;
  const time = { value: 0 };
  const material = new THREE.MeshStandardMaterial({
    color: 0xa3282b,
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.flagTime = time;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float flagTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float flagU = (position.x + ${(F.width / 2).toFixed(4)}) / ${F.width.toFixed(4)};
transformed.z += ${F.amp.toFixed(4)} * flagU * sin(${F.rate.toFixed(4)} * flagTime + ${F.ripple.toFixed(4)} * flagU * ${F.width.toFixed(4)});`,
      );
  };
  return { material, time };
}
