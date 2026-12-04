import type * as THREE from 'three';

/** Stage H3v: the looks' ground and sprite textures, drawn in code, built once. */
export interface LookTextures {
  glow: THREE.Texture;
  ring: THREE.Texture;
  ticks: THREE.Texture;
  cracks: THREE.Texture;
  scorch: THREE.Texture;
  spiral: THREE.Texture;
  ripple: THREE.Texture;
  wind: THREE.Texture;
  cloud: THREE.Texture;
  chevron: THREE.Texture;
  plus: THREE.Texture;
  /** Stage H4v: Fortress's dome and Flurry's slash. */
  hex: THREE.Texture;
  slash: THREE.Texture;
}
