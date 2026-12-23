import { Directory, File, Paths } from "expo-file-system";

const DIR = "yeogi-clicks";
let made = false;
let nextId = 1;

/** 박 소리 음원을 임시 폴더에 둔다. 지난번에 남은 파일은 처음 한 번 비운다 */
export async function saveClickFile(wav: Uint8Array): Promise<string> {
  const dir = new Directory(Paths.cache, DIR);
  if (!made) {
    if (dir.exists) dir.delete();
    dir.create({ intermediates: true, idempotent: true });
    made = true;
  }
  // 이름을 새로 지어야 재생기가 예전 내용을 다시 쓰지 않는다
  const file = new File(dir, `click_${nextId}.wav`);
  nextId += 1;
  file.create({ overwrite: true });
  await file.write(wav);
  return file.uri;
}

export function dropClickFile(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // 임시 파일이라 남아도 된다
  }
}
