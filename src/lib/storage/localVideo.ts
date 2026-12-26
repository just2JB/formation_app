import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { t } from "@/model/i18n";
import { cleanVideo, videoUsedElsewhere } from "@/model/stageVideo";
import { dropFile, keepMedia, mediaExt, newMediaName, pickMediaFile, pickVideoFromPhotos, type MediaSource } from "../media/pickMedia";
import { videoAspect } from "../media/videoShot";
import { dirSize } from "./dirSize";
import { createSavedStore } from "./savedStore";

/** 대형에 붙인 영상. 문서(되돌리기 · 백업 · 내보내기)와 따로 둔다: 파일이 커서 버전마다 복사할 수 없다 */
export type StageVideo = NonNullable<ReturnType<typeof cleanVideo>>;

const VIDEO_DIR = "yeogi-video";
const isWeb = Platform.OS === "web";

const videoDir = () => new Directory(Paths.document, VIDEO_DIR);

/** 대형에 붙인 영상이 차지하는 크기 */
export const stageVideoBytes = () => dirSize(videoDir());

/** iOS 는 앱을 업데이트하면 앱 폴더 주소가 바뀐다 → 지금 폴더 기준으로 (localAudioFileUri 와 같은 까닭) */
function homeUri(uri: string): string {
  const name = uri.split(`/${VIDEO_DIR}/`)[1];
  return name ? new File(videoDir(), decodeURIComponent(name)).uri : uri;
}

/** 대형의 id → 붙인 영상 */
export const stageVideos = createSavedStore<Record<string, StageVideo>>({
  at: "yeogi.local.videos.v1",
  read: (raw) =>
    Object.fromEntries(
      Object.entries(raw ?? {}).flatMap(([id, one]) => {
        const video = cleanVideo(one);
        return video ? [[id, { ...video, uri: homeUri(video.uri) }]] : [];
      }),
    ),
  keep: !isWeb,
});

function dropVideoFile(uri: string | null) {
  if (uri?.includes(`/${VIDEO_DIR}/`)) dropFile(uri);
}

export const getStageVideo = async (id: string): Promise<StageVideo | null> => (await stageVideos.load())[id] ?? null;

/** 바꾸거나(video) 뺀다(null). 이제 아무 대형도 쓰지 않는 파일은 지운다 */
export async function saveStageVideo(id: string, video: StageVideo | null): Promise<void> {
  let dropped: string | null = null;
  await stageVideos.change((shelf) => {
    const { [id]: prev, ...rest } = shelf;
    if (prev && prev.uri !== video?.uri && !videoUsedElsewhere(rest, id, prev.uri)) dropped = prev.uri;
    if (video) return { ...rest, [id]: video };
    return prev ? rest : shelf;
  });
  dropVideoFile(dropped);
}

/** 대형을 복사할 때: 파일은 같이 쓴다 (영상은 커서 따로 두지 않는다) */
export async function copyStageVideo(from: string, to: string): Promise<void> {
  await stageVideos.change((shelf) => (shelf[from] ? { ...shelf, [to]: shelf[from] } : shelf));
}

/** 영상을 골라 앱 저장소에 넣는다. onKeep: 다 골라서 넣기 시작할 때 (오래 걸릴 수 있다) */
export async function pickStageVideo(from: MediaSource, onKeep: () => void): Promise<StageVideo | null> {
  const picked = await (from === "photos" ? pickVideoFromPhotos() : pickMediaFile(["video/*"], t("영상")));
  if (!picked) return null;
  onKeep();
  const uri = isWeb ? picked.uri : (await keepMedia(picked.uri, videoDir(), newMediaName("video", mediaExt(picked.name, picked.uri) ?? "mp4"))).uri;
  // 파일에서 골랐으면 비율을 아무도 알려 주지 않는다. 아이폰은 영상을 띄운 뒤에 잰다 (VideoWindow)
  const aspect = picked.aspect ?? (Platform.OS === "android" ? await videoAspect(uri) : null);
  return cleanVideo({ ...picked, uri, aspect });
}
