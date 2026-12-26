import axios from "axios";
import { Directory, File, Paths, UploadType } from "expo-file-system";
import { Platform } from "react-native";
import { completeUpload, createUploadIntent, fetchAudioUrl } from "@/api/assets";
import { CLOUD_AUDIO_MAX, audioExt, uploadName } from "@/model/cloudDraft";
import { t } from "@/model/i18n";
import { dirSize } from "../storage/dirSize";

/**
 * 클라우드 대형의 음원. 한 번 받으면 기기에 두고 쓴다: 연결이 끊겨도 재생되고,
 * 파형 · BPM 찾기 · 메트로놈이 기기 음원과 똑같이 된다. 임시 폴더라 저장 공간이 모자라면 기기가 비운다.
 */
const DIR = "yeogi-cloud-audio";
/** 받는 중인 파일 이름의 앞머리 */
const PART = "part_";
const isWeb = Platform.OS === "web";
const audioDir = () => new Directory(Paths.cache, DIR);

/** 웹 빌드: 받은 음원의 blob: 주소 */
const webFiles = new Map<string, string>();

function findFile(assetId: string): string | null {
  if (isWeb) return webFiles.get(assetId) ?? null;
  const dir = audioDir();
  if (!dir.exists) return null;
  return dir.list().find((item) => item instanceof File && item.name.startsWith(`${assetId}.`))?.uri ?? null;
}

async function download(assetId: string): Promise<string> {
  const started = era;
  const url = await fetchAudioUrl(assetId);
  if (started !== era) throw new Error(t("로그아웃했어요."));
  if (isWeb) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(t("음원을 받지 못했어요."));
    webFiles.set(assetId, URL.createObjectURL(await res.blob()));
    return webFiles.get(assetId)!;
  }
  const dir = audioDir();
  dir.create({ intermediates: true, idempotent: true });
  // 다 받은 뒤에 이름을 붙인다: 받다 만 파일을 다 받은 것으로 보지 않게
  const part = new File(dir, `${PART}${assetId}`);
  if (part.exists) part.delete();
  try {
    await File.downloadFileAsync(url, part);
    if (started !== era) throw new Error(t("로그아웃했어요."));
    const done = new File(dir, `${assetId}.${audioExt(url)}`);
    await part.move(done);
    return done.uri;
  } catch (error) {
    if (part.exists) part.delete();
    throw error;
  }
}

const downloads = new Map<string, Promise<string>>();
/** 로그아웃할 때마다 오른다: 그 전에 시작한 받기 · 올리기가 파일을 남기지 않게 */
let era = 0;

/** 음원 파일의 기기 주소. 없으면 받아 온다 (동시에 불러도 한 번만) */
export function cloudAudioFile(assetId: string): Promise<string> {
  const have = findFile(assetId);
  if (have) return Promise.resolve(have);
  let running = downloads.get(assetId);
  if (!running) {
    running = download(assetId).finally(() => downloads.delete(assetId));
    downloads.set(assetId, running);
  }
  return running;
}

/** 방금 올린 파일을 다시 받지 않게 한 벌 둔다 */
async function keepUploaded(assetId: string, uri: string, fileName: string) {
  if (isWeb) {
    webFiles.set(assetId, uri);
    return;
  }
  const dir = audioDir();
  dir.create({ intermediates: true, idempotent: true });
  await new File(uri).copy(new File(dir, `${assetId}.${audioExt(fileName)}`));
}

async function put(url: string, uri: string, headers: Record<string, string>, onProgress: (ratio: number) => void) {
  if (isWeb) {
    // 저장소로 가는 요청: 로그인 토큰 · 쿠키를 붙이지 않게 우리 서버용 api 를 쓰지 않는다
    await axios.put(url, await (await fetch(uri)).blob(), {
      headers,
      onUploadProgress: (e) => e.total && onProgress(e.loaded / e.total),
    });
    return;
  }
  const { status } = await new File(uri).upload(url, {
    httpMethod: "PUT",
    uploadType: UploadType.BINARY_CONTENT,
    sessionType: "foreground",
    headers,
    onProgress: ({ bytesSent, totalBytes }) => totalBytes > 0 && onProgress(bytesSent / totalBytes),
  });
  if (status < 200 || status >= 300) throw new Error(t("음원을 올리지 못했어요."));
}

/** 기기의 음원을 이 클라우드 대형에 올린다. 돌려주는 값: 대형에 붙일 음원 id */
export async function uploadCloudAudio(
  choreoId: string,
  { uri, name }: { uri: string; name: string },
  onProgress: (ratio: number) => void = () => {},
): Promise<string> {
  const fileName = uploadName(name, uri);
  if (!fileName) throw new Error(t("클라우드에는 mp3, m4a, aac, wav, ogg, flac 음원만 올릴 수 있어요."));
  const size = isWeb ? (await (await fetch(uri)).blob()).size : new File(uri).size;
  if (!size) throw new Error(t("음원 파일이 없어요."));
  if (size > CLOUD_AUDIO_MAX) throw new Error(t("클라우드에는 50MB 까지의 음원만 올릴 수 있어요."));
  const started = era;
  const intent = await createUploadIntent(choreoId, fileName, size);
  await put(intent.uploadUrl, uri, intent.headers, onProgress);
  await completeUpload(intent.assetId);
  // 못 두면 다음에 받으면 된다
  if (started === era) await keepUploaded(intent.assetId, uri, fileName).catch(() => {});
  return intent.assetId;
}

/** 받아 둔 음원이 차지하는 크기 */
export const cloudAudioBytes = () => dirSize(audioDir());

/** 저장 공간 비우기: 다음에 열 때 다시 받는다. 받는 중인 파일은 둔다 */
export function emptyCloudAudio(): void {
  const dir = audioDir();
  if (isWeb || !dir.exists) return;
  for (const item of dir.list()) if (!item.name.startsWith(PART)) item.delete();
}

/** 받아 둔 음원을 모두 지운다 (로그아웃) */
export function clearCloudAudio(): void {
  era += 1;
  if (isWeb) {
    webFiles.clear();
    return;
  }
  const dir = audioDir();
  if (dir.exists) dir.delete();
}
