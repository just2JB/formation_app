import { Directory, File, Paths } from "expo-file-system";
import { Asset, requestPermissionsAsync } from "expo-media-library";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

const DIR = "yeogi-export";

/** 보낼 파일을 임시 폴더에. 지난번 파일은 이때 비운다 (공유받은 앱이 다 읽었는지 알 수 없어 바로 지우지 않는다) */
function freshDir(): Directory {
  const dir = new Directory(Paths.cache, DIR);
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

async function writeFile(dir: Directory, name: string, data: string, encoding: "utf8" | "base64"): Promise<File> {
  const file = new File(dir, name);
  file.create({ overwrite: true });
  await file.write(data, { encoding });
  return file;
}

/** 안드로이드 11부터는 새로 만든 사진을 넣는 데 권한이 필요 없다 */
const NEEDS_PERMISSION = Platform.OS === "ios" || Number(Platform.Version) < 30;

export type PngFile = { name: string; base64: string };

/** 사진 앱에 저장한다. 돌려주는 말은 알림에 보인다 (알릴 것이 없으면 null) */
export async function saveImages(items: PngFile[]): Promise<string | null> {
  if (NEEDS_PERMISSION) {
    const { granted } = await requestPermissionsAsync(true, []);
    if (!granted) throw new Error("사진 앱에 저장할 권한이 없어요. 기기 설정에서 사진 추가를 허용해 주세요.");
  }
  const dir = freshDir();
  for (const item of items) {
    const file = await writeFile(dir, item.name, item.base64, "base64");
    await Asset.create(file.uri);
  }
  return items.length > 1 ? `이미지 ${items.length}장을 사진 앱에 저장했어요.` : "이미지를 사진 앱에 저장했어요.";
}

export async function shareImage(item: PngFile): Promise<void> {
  const file = await writeFile(freshDir(), item.name, item.base64, "base64");
  await Sharing.shareAsync(file.uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: item.name });
}

/** 기기에 있는 파일을 사람이 읽는 이름으로 공유 창에 (웹 downloadAudio) */
export async function shareFile(uri: string, name: string): Promise<void> {
  const copy = new File(freshDir(), name.replace(/[\\/:*?"<>|]/g, "_"));
  await new File(uri).copy(copy);
  await Sharing.shareAsync(copy.uri, { dialogTitle: name });
}

export async function shareText(name: string, text: string): Promise<void> {
  const file = await writeFile(freshDir(), name, text, "utf8");
  await Sharing.shareAsync(file.uri, { mimeType: "application/json", UTI: "public.json", dialogTitle: name });
}
