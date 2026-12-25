import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { createVideoPlayer, type VideoPlayer, type VideoThumbnail } from "expo-video";
import { Platform } from "react-native";

/** 한 장 뽑을 때만 쓰는 재생기 */
async function openProbe(uri: string): Promise<VideoPlayer> {
  // 안드로이드: 파일 주소로는 % 가 든 폴더(Expo Go)에서 실패하므로 content: 주소로 연다
  if (Platform.OS === "android") return createVideoPlayer({ uri: new File(uri).contentUri });
  // 아이폰: 다 열린 뒤에 뽑아야 한다
  const probe = createVideoPlayer(null);
  await probe.replaceAsync({ uri });
  return probe;
}

async function withShot<T>(uri: string, atSec: number, max: number, take: (shot: VideoThumbnail) => Promise<T> | T): Promise<T | null> {
  if (Platform.OS === "web") return null;
  let probe: VideoPlayer | null = null;
  try {
    probe = await openProbe(uri);
    const [shot] = await probe.generateThumbnailsAsync(atSec, { maxWidth: max, maxHeight: max });
    return shot && shot.width > 0 && shot.height > 0 ? await take(shot) : null;
  } catch {
    return null;
  } finally {
    probe?.release();
  }
}

/** 보이는 그대로의 비율 (세로로 찍어 돌려 보여 주는 영상 포함). 알 수 없으면 null */
export const videoAspect = (uri: string) => withShot(uri, 0, 160, (shot) => shot.width / shot.height);

/** 목록에 보일 장면: 임시 폴더의 JPG 주소와 비율. 뽑을 수 없으면 null */
export const videoShot = (uri: string, atSec: number) =>
  withShot(uri, atSec, 480, async (shot) => {
    const context = ImageManipulator.manipulate(shot);
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });
    context.release();
    image.release();
    return { uri: saved.uri, aspect: shot.width / shot.height };
  });
