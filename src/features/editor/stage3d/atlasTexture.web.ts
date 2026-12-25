import * as THREE from "three";

/** PNG(base64) → 그림판 (웹 빌드) */
export async function atlasTexture(base64: string): Promise<THREE.Texture> {
  const image = new Image();
  image.src = `data:image/png;base64,${base64}`;
  await image.decode();
  return new THREE.Texture(image);
}
