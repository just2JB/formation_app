import { Directory, File, FileMode, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { t } from "@/model/i18n";
import type { LinkedAudio } from "@/model/types";
import { extractSound, isVideoFile, soundName } from "@/model/videoSound";
import { dropFile, keepMedia, mediaExt, newMediaName, pickMediaFile } from "../media/pickMedia";
import { dirSize } from "./dirSize";

/** 연결한 음원이 없다 */
export const NO_AUDIO: LinkedAudio = { localAudioUri: null, localAudioName: null };

const AUDIO_DIR = "yeogi-audio";

function ensureAudioDir(): Directory {
  const dir = new Directory(Paths.document, AUDIO_DIR);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** 대형에 붙인 음원이 차지하는 크기 */
export const localAudioBytes = () => dirSize(new Directory(Paths.document, AUDIO_DIR));

const newAudioName = (ext: string | null) => newMediaName("audio", ext ?? "m4a");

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
  const dest = new File(ensureAudioDir(), newAudioName("m4a"));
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
  const picked = await pickMediaFile(["audio/*", "video/*"], t("음원.m4a"));
  if (!picked) return null;
  const { uri, name } = picked;

  if (isVideoFile(picked.mime, name)) {
    onExtract?.();
    try {
      return await soundFromVideo(uri, name);
    } finally {
      // 아이폰은 고른 영상을 임시 폴더에 통째로 복사해 준다
      if (Platform.OS === "ios") dropFile(uri);
    }
  }

  if (Platform.OS === "web") return { uri, name };
  const kept = await keepMedia(uri, ensureAudioDir(), newAudioName(mediaExt(name, uri)));
  return { uri: kept.uri, name };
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
  if (!src.exists) throw new Error(t("음원 파일이 없어요."));
  const dest = new File(ensureAudioDir(), newAudioName(mediaExt(undefined, uri)));
  await src.copy(dest);
  return dest.uri;
}

export function deleteLocalAudioFile(uri: string | null | undefined): void {
  if (uri?.includes(AUDIO_DIR)) dropFile(uri);
}
