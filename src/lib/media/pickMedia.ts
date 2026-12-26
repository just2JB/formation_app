import * as DocumentPicker from "expo-document-picker";
import { Directory, File, FileMode, type FileHandle } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";
import { t } from "@/model/i18n";
import { addIndex } from "@/model/mp4Index";
import { preparePhotos } from "./permissions";

export type MediaSource = "photos" | "files";
export type PickedMedia = {
  uri: string;
  name: string;
  /** 모르면 빈 글 */
  mime: string;
  /** 보이는 그대로의 가로 / 세로 (모르면 null) */
  aspect: number | null;
  /** 모르면 0 */
  durationMs: number;
};

const isWeb = Platform.OS === "web";
const EXT = /\.([a-zA-Z0-9]{2,5})$/;

/** 사진 앱에서 영상 하나 (고르지 않으면 null) */
export async function pickVideoFromPhotos(): Promise<PickedMedia | null> {
  await preparePhotos().catch(() => {});
  let result;
  try {
    result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], base64: false });
  } catch (error) {
    // 안드로이드의 사진 고르기 화면이 없는 기기: 파일 고르기로 연다 (거기서도 갤러리의 영상을 고를 수 있다)
    if (Platform.OS === "android") return pickMediaFile(["video/*"], t("영상"));
    throw error;
  }
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  return {
    uri: asset.uri,
    name: asset.fileName || t("영상"),
    mime: asset.mimeType || "video/mp4",
    aspect: asset.width > 0 && asset.height > 0 ? asset.width / asset.height : null,
    // 웹 빌드는 초로 알려 준다
    durationMs: Math.round((asset.duration ?? 0) * (isWeb ? 1000 : 1)) || 0,
  };
}

/** 파일 앱에서 하나 (고르지 않으면 null) */
export async function pickMediaFile(types: string[], unnamed: string): Promise<PickedMedia | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: types,
    // 안드로이드는 고른 파일(content://)에서 바로 앱 저장소로 복사한다 (keepMedia).
    // 임시 폴더를 거치면 Expo Go 에선 그 폴더를 읽을 권한이 없어 실패하고, 임시 파일도 남는다
    copyToCacheDirectory: Platform.OS !== "android",
    multiple: false,
  });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, name: asset.name || unnamed, mime: asset.mimeType ?? "", aspect: null, durationMs: 0 } : null;
}

/** 이름이나 주소에 붙은 확장자 ("mp4"). 없으면 null */
export const mediaExt = (name: string | undefined, uri: string) => ((name ?? "").match(EXT) ?? uri.split("?")[0].match(EXT))?.[1].toLowerCase() ?? null;

export const newMediaName = (prefix: string, ext: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

/** 고른 파일을 앱 폴더로. 임시 폴더에 받아 둔 파일이면 옮기고(두 벌이 되지 않게), 다른 앱의 파일이면 복사한다 */
export async function keepMedia(uri: string, dir: Directory, name: string): Promise<File> {
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const dest = new File(dir, name);
  const src = new File(uri);
  try {
    if (uri.startsWith("file:")) await src.move(dest);
    else await src.copy(dest);
  } catch (error) {
    // 저장 공간이 모자라 쓰다 만 파일을 남기지 않는다
    dropFile(dest.uri);
    throw error;
  }
  const kept = new File(dir, name);
  if (Platform.OS === "android") await indexMedia(kept);
  return kept;
}

/** 조각난 mp4 는 안드로이드에서 길이가 틀리고 자리도 옮길 수 없다. 앱에 둔 파일에 차례표를 붙인다 (model/mp4Index.js) */
async function indexMedia(file: File) {
  let handle: FileHandle | null = null;
  try {
    const opened = file.open(FileMode.ReadWrite);
    handle = opened;
    await addIndex(
      (at, length) => {
        opened.offset = at;
        return opened.readBytesSync(length);
      },
      (at, bytes) => {
        opened.offset = at;
        opened.writeBytesSync(bytes);
      },
      opened.size ?? 0,
    );
  } catch {
    /* 모르는 모양이면 받은 그대로 둔다 */
  } finally {
    handle?.close();
  }
}

/** 있으면 지운다 */
export function dropFile(uri: string) {
  if (isWeb) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    /* 이미 없거나 쓰는 중이면 그대로 둔다 */
  }
}
