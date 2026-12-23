import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { cleanVideo, videoUsedElsewhere } from "@/model/stageVideo";
import { dirSize } from "./dirSize";
import { dropFile, keepMedia, mediaExt, newMediaName, pickMediaFile, pickVideoFromPhotos, type MediaSource } from "./pickMedia";
import { videoAspect } from "./videoShot";

/** 대형에 붙인 영상. 문서(되돌리기 · 백업 · 내보내기)와 따로 둔다: 파일이 커서 버전마다 복사할 수 없다 */
export type StageVideo = NonNullable<ReturnType<typeof cleanVideo>>;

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

function dropVideoFile(uri: string | null) {
  if (uri?.includes(`/${VIDEO_DIR}/`)) dropFile(uri);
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
  dropVideoFile(dropped);
}

/** 대형을 복사할 때: 파일은 같이 쓴다 (영상은 커서 따로 두지 않는다) */
export async function copyStageVideo(from: string, to: string): Promise<void> {
  await change((shelf) => (shelf[from] ? { ...shelf, [to]: shelf[from] } : shelf));
}

/** 영상을 골라 앱 저장소에 넣는다. onKeep: 다 골라서 넣기 시작할 때 (오래 걸릴 수 있다) */
export async function pickStageVideo(from: MediaSource, onKeep: () => void): Promise<StageVideo | null> {
  const picked = await (from === "photos" ? pickVideoFromPhotos() : pickMediaFile(["video/*"], "영상"));
  if (!picked) return null;
  onKeep();
  const uri = isWeb ? picked.uri : (await keepMedia(picked.uri, videoDir(), newMediaName("video", mediaExt(picked.name, picked.uri) ?? "mp4"))).uri;
  // 파일에서 골랐으면 비율을 아무도 알려 주지 않는다. 아이폰은 영상을 띄운 뒤에 잰다 (VideoWindow)
  const aspect = picked.aspect ?? (Platform.OS === "android" ? await videoAspect(uri) : null);
  return cleanVideo({ ...picked, uri, aspect });
}
