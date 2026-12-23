import { File, Paths } from "expo-file-system";
import * as THREE from "three";

let count = 0;

/** PNG(base64) → 그림판. expo-gl 은 기기 안 파일만 읽으니 임시 파일로 두었다가, 올리고 나면 지운다 */
export async function atlasTexture(base64: string, width: number, height: number): Promise<THREE.Texture> {
  count += 1;
  const file = new File(Paths.cache, `stage3d-${Date.now()}-${count}.png`);
  await file.write(base64, { encoding: "base64" });
  const texture = new THREE.Texture();
  // three.js 가 image.data 를 그대로 texSubImage2D 에 넘기게 한다 → expo-gl 이 { localUri } 를 읽는다
  Object.assign(texture, { isDataTexture: true, image: { data: { localUri: file.uri }, width, height } });
  texture.onUpdate = () => {
    try {
      file.delete();
    } catch {
      /* 임시 폴더라 남아도 괜찮다 */
    }
  };
  return texture;
}
