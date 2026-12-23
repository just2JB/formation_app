import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { createVideoPlayer } from "expo-video";
import { Platform } from "react-native";
import { cleanVideo, videoUsedElsewhere } from "@/model/stageVideo";
import { dirSize } from "./dirSize";
import { preparePhotos } from "./permissions";

/** 대형에 붙인 영상. 문서(되돌리기 · 백업 · 내보내기)와 따로 둔다: 파일이 커서 버전마다 복사할 수 없다 */
export type StageVideo = NonNullable<ReturnType<typeof cleanVideo>>;
export type VideoSource = "photos" | "files";

const STORAGE_KEY = "yeogi.local.videos.v1";
const VIDEO_DIR = "yeogi-video";
const isWeb = Platform.OS === "web";

type Shelf = Record<string, StageVideo>;

/** 웹 빌드의 영상 주소(blob:)는 새로고침하면 사라진다 → 저장하지 않고 들고만 있는다 */
let webShelf: Shelf = {};

const videoDir = () => new Directory(Paths.document, VIDEO_DIR);

/** 대형에 붙인 영상이 차지하는 크기 */
export const stageVideoBytes = () => dirSize(videoDir());

/** iOS 는 앱을 업데이트하면 앱 폴더 주소가 바뀐다 → 지금 폴더 기준으로 (localAudioFileUri 와 같은 까닭) */
function homeUri(uri: string): string {
  const name = uri.split(`/${VIDEO_DIR}/`)[1];
  return name ? new File(videoDir(), decodeURIComponent(name)).uri : uri;
}

async function readShelf(): Promise<Shelf> {
  if (isWeb) return webShelf;
  const shelf: Shelf = {};
  try {
    const parsed: unknown = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? "{}");
    for (const [id, raw] of Object.entries(parsed ?? {})) {
      const video = cleanVideo(raw);
      if (video) shelf[id] = { ...video, uri: homeUri(video.uri) };
    }
  } catch {
    /* 읽을 수 없으면 없는 것으로 */
  }
  return shelf;
}

/** 읽고 고쳐 쓰는 일이 겹치지 않게 차례로 */
let queue: Promise<unknown> = Promise.resolve();
function change(fix: (shelf: Shelf) => Shelf): Promise<void> {
  const run = queue.then(async () => {
    const next = fix(await readShelf());
    if (isWeb) webShelf = next;
    else await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  });
  queue = run.catch(() => {});
  return run;
}

function deleteVideoFile(uri: string) {
  if (isWeb || !uri.includes(`/${VIDEO_DIR}/`)) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    /* ignore */
  }
}

export async function getStageVideo(id: string): Promise<StageVideo | null> {
  await queue;
  return (await readShelf())[id] ?? null;
}

/** 바꾸거나(video) 뺀다(null). 이제 아무 대형도 쓰지 않는 파일은 지운다 */
export async function saveStageVideo(id: string, video: StageVideo | null): Promise<void> {
  let dropped: string | null = null;
  await change((shelf) => {
    const { [id]: prev, ...rest } = shelf;
    if (prev && prev.uri !== video?.uri && !videoUsedElsewhere(rest, id, prev.uri)) dropped = prev.uri;
    return video ? { ...rest, [id]: video } : rest;
  });
  if (dropped) deleteVideoFile(dropped);
}

/** 대형을 복사할 때: 파일은 같이 쓴다 (영상은 커서 따로 두지 않는다) */
export async function copyStageVideo(from: string, to: string): Promise<void> {
  await change((shelf) => (shelf[from] ? { ...shelf, [to]: shelf[from] } : shelf));
}

/* ───────── 고르기 ───────── */

type Picked = { uri: string; name: string; aspect: number | null; durationMs: number };

async function pickFromPhotos(): Promise<Picked | null> {
  await preparePhotos().catch(() => {});
  let result;
  try {
    result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], base64: false });
  } catch (error) {
    // 안드로이드의 사진 고르기 화면이 없는 기기: 파일 고르기로 연다 (거기서도 갤러리의 영상을 고를 수 있다)
    if (Platform.OS === "android") return pickFromFiles();
    throw error;
  }
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  return {
    uri: asset.uri,
    name: asset.fileName || "영상",
    aspect: asset.width > 0 && asset.height > 0 ? asset.width / asset.height : null,
    // 웹 빌드는 초로 알려 준다
    durationMs: Math.round((asset.duration ?? 0) * (isWeb ? 1000 : 1)) || 0,
  };
}

async function pickFromFiles(): Promise<Picked | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["video/*"],
    // 안드로이드는 고른 파일에서 바로 앱 저장소로 (pickLocalAudio 와 같은 까닭)
    copyToCacheDirectory: Platform.OS !== "android",
    multiple: false,
  });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, name: asset.name || "영상", aspect: null, durationMs: 0 } : null;
}

/** 임시 폴더에 받아 둔 파일이면 옮기고(두 벌이 되지 않게), 다른 앱의 파일이면 복사한다 */
async function keep(uri: string, name: string): Promise<string> {
  const dir = videoDir();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const ext = (name.match(/\.([a-zA-Z0-9]{2,5})$/) ?? uri.split("?")[0].match(/\.([a-zA-Z0-9]{2,5})$/))?.[1] ?? "mp4";
  const dest = new File(dir, `video_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext.toLowerCase()}`);
  const src = new File(uri);
  try {
    if (uri.startsWith("file:")) await src.move(dest);
    else await src.copy(dest);
  } catch (error) {
    // 저장 공간이 모자라 쓰다 만 파일을 남기지 않는다
    deleteVideoFile(dest.uri);
    throw error;
  }
  return dest.uri;
}

/**
 * 안드로이드: 보이는 그대로의 비율 (세로로 찍어 돌려 보여 주는 영상 포함). 파일에서 골랐으면 아무도 알려 주지 않아 한 장 뽑아 잰다.
 * 파일 주소로는 % 가 든 폴더(Expo Go)에서 실패하므로 content: 주소로 연다. 아이폰은 영상을 띄운 뒤에 잰다 (VideoWindow)
 */
async function measureAspect(uri: string): Promise<number | null> {
  if (Platform.OS !== "android") return null;
  let probe: ReturnType<typeof createVideoPlayer> | null = null;
  try {
    probe = createVideoPlayer({ uri: new File(uri).contentUri });
    const [shot] = await probe.generateThumbnailsAsync(0, { maxWidth: 160, maxHeight: 160 });
    return shot.width > 0 && shot.height > 0 ? shot.width / shot.height : null;
  } catch {
    return null;
  } finally {
    probe?.release();
  }
}

/** 영상을 골라 앱 저장소에 넣는다. onKeep: 다 골라서 넣기 시작할 때 (오래 걸릴 수 있다) */
export async function pickStageVideo(from: VideoSource, onKeep: () => void): Promise<StageVideo | null> {
  const picked = await (from === "photos" ? pickFromPhotos() : pickFromFiles());
  if (!picked) return null;
  onKeep();
  const uri = isWeb ? picked.uri : await keep(picked.uri, picked.name);
  return cleanVideo({ ...picked, uri, aspect: picked.aspect ?? (await measureAspect(uri)) });
}
