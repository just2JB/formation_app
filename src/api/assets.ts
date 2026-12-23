import { api } from "./client";

/** 대형에 올려 둔 음원 하나 */
export type AudioAsset = {
  _id: string;
  title: string;
  originalName: string;
  size: number;
  canDelete: boolean;
};

export type AudioList = { assets: AudioAsset[]; storageReady: boolean };

export async function fetchAudios(choreoId: string): Promise<AudioList> {
  const { data } = await api.get<AudioList>(`/api/assets/choreography/${choreoId}`);
  return { assets: data.assets, storageReady: data.storageReady !== false };
}

export type UploadIntent = { assetId: string; uploadUrl: string; headers: Record<string, string> };

/** 올릴 주소를 받는다. 파일은 서버를 거치지 않고 그 주소(저장소)로 바로 보낸다 */
export async function createUploadIntent(choreographyId: string, fileName: string, size: number): Promise<UploadIntent> {
  const title = fileName.replace(/\.[^.]+$/, "");
  const { data } = await api.post<UploadIntent>("/api/assets/upload-intents", { choreographyId, fileName, size, title });
  return data;
}

/** 다 보낸 뒤 서버가 파일을 확인한다. 끝나야 대형에 붙일 수 있다 */
export async function completeUpload(assetId: string): Promise<void> {
  await api.post(`/api/assets/${assetId}/complete`, {});
}

/** 듣기 주소 (1시간 유효) */
export async function fetchAudioUrl(assetId: string): Promise<string> {
  const { data } = await api.get<{ url: string }>(`/api/assets/${assetId}/url`);
  return data.url;
}

export async function deleteAudio(assetId: string): Promise<void> {
  await api.delete(`/api/assets/${assetId}`);
}
