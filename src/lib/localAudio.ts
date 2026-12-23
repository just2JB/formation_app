import * as DocumentPicker from "expo-document-picker";
import { Directory, File, FileMode, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { extractSound, isVideoFile, soundName } from "@/model/videoSound";
import { dirSize } from "./dirSize";

const AUDIO_DIR = "yeogi-audio";

function ensureAudioDir(): Directory {
  const dir = new Directory(Paths.document, AUDIO_DIR);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** 대형에 붙인 음원이 차지하는 크기 */
export const localAudioBytes = () => dirSize(new Directory(Paths.document, AUDIO_DIR));

function safeExt(name: string | undefined, uri: string): string {
  const match = (name || uri.split("?")[0] || "").match(/\.([a-zA-Z0-9]{2,5})$/);
  return match ? `.${match[1].toLowerCase()}` : ".m4a";
}

const newAudioName = (ext: string) => `audio_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;

/**
 * 영상에서 소리만 떼어 앱 저장소의 음원으로 (model/videoSound.js).
 * startMs: 음원 0초에 보일 영상 위치. 떼어낼 수 없으면 SoundError
 */
export async function soundFromVideo(uri: string, videoName: string): Promise<{ uri: string; name: string; startMs: number }> {
  const name = soundName(videoName);
  if (Platform.OS === "web") {
    const video = await (await fetch(uri)).blob();
    const parts: Uint8Array<ArrayBuffer>[] = [];
    const { startMs } = await extractSound(
      async (at, length) => new Uint8Array(await video.slice(at, at + length).arrayBuffer()),
      video.size,
      (bytes) => void parts.push(bytes as Uint8Array<ArrayBuffer>),
    );
    return { uri: URL.createObjectURL(new Blob(parts, { type: "audio/mp4" })), name, startMs };
  }
  const video = new File(uri).open(FileMode.ReadOnly);
  const dest = new File(ensureAudioDir(), newAudioName(".m4a"));
  try {
    dest.create();
    const out = dest.open(FileMode.WriteOnly);
    try {
      const { startMs } = await extractSound(
        (at, length) => {
          video.offset = at;
          return video.readBytesSync(length);
        },
        video.size ?? 0,
        (bytes) => out.writeBytesSync(bytes),
      );
      return { uri: dest.uri, name, startMs };
    } finally {
      out.close();
    }
  } catch (error) {
    // 쓰다 만 파일을 남기지 않는다
    deleteLocalAudioFile(dest.uri);
    throw error;
  } finally {
    video.close();
  }
}

/** 기기 파일 앱에서 음원 선택 → 앱 저장소로 복사해 오프라인 보관. 영상을 고르면 소리만 떼어 둔다 (onExtract: 떼기 시작할 때) */
export async function pickLocalAudio(onExtract?: () => void): Promise<{ uri: string; name: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["audio/*", "video/*"],
    // 안드로이드는 고른 파일(content://)에서 바로 앱 저장소로 복사한다.
    // 임시 폴더를 거치면 Expo Go 에선 그 폴더를 읽을 권한이 없어 실패하고, 임시 파일도 남는다
    copyToCacheDirectory: Platform.OS !== "android",
    multiple: false,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  const name = asset.name || "음원.m4a";

  if (isVideoFile(asset.mimeType, name)) {
    onExtract?.();
    try {
      return await soundFromVideo(asset.uri, name);
    } finally {
      // 아이폰은 고른 영상을 임시 폴더에 통째로 복사해 준다
      if (Platform.OS === "ios") dropFile(asset.uri);
    }
  }

  if (Platform.OS === "web") {
    return { uri: asset.uri, name };
  }

  const dir = ensureAudioDir();
  const dest = new File(dir, newAudioName(safeExt(name, asset.uri)));
  await new File(asset.uri).copy(dest);
  return { uri: dest.uri, name };
}

/**
 * 저장해 둔 음원 주소를 지금 앱 폴더 기준으로 고친다.
 * iOS 는 앱을 업데이트하면 앱 폴더의 절대 주소가 바뀌어, 예전에 적어 둔 주소로는 파일을 찾지 못한다.
 */
export function localAudioFileUri(uri: string): string {
  if (Platform.OS === "web") return uri;
  const name = uri.split(`/${AUDIO_DIR}/`)[1];
  return name ? new File(new Directory(Paths.document, AUDIO_DIR), decodeURIComponent(name)).uri : uri;
}

/** 대형을 복사할 때: 음원 파일도 따로 하나 둔다 (한쪽에서 지워도 다른 쪽은 남게) */
export async function copyLocalAudio(uri: string): Promise<string> {
  if (Platform.OS === "web") return uri;
  const src = new File(uri);
  if (!src.exists) throw new Error("음원 파일이 없어요.");
  const dest = new File(ensureAudioDir(), newAudioName(safeExt(undefined, uri)));
  await src.copy(dest);
  return dest.uri;
}

export function deleteLocalAudioFile(uri: string | null | undefined): void {
  if (!uri || Platform.OS === "web" || !uri.includes(AUDIO_DIR)) return;
  dropFile(uri);
}

function dropFile(uri: string) {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    /* ignore */
  }
}
