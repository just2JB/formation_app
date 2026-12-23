import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  copyChoreography,
  createBackup,
  createForTeam,
  createPersonal,
  fetchChoreography,
  fetchTeamMembers,
  putChoreography,
  trashChoreography,
} from "@/api/choreography";
import { errorMessage, statusOf } from "@/api/client";
import { fetchAudios } from "@/api/assets";
import { detached } from "@/model/cloudDraft";
import { createInitialDoc, pickDoc } from "@/model/formationModel";
import { cloudAudioFile, uploadCloudAudio } from "./cloudAudio";
import { attachInCloud, dropKept, readKept, toKept, unsentIds, withServer, type CloudDoc } from "./cloudChoreo";
import { copyLocalAudio } from "./localAudio";
import { createChoreography, getChoreography } from "./localChoreo";
import { copyStageVideo, getStageVideo, saveStageVideo } from "./localVideo";

/**
 * 기기 ↔ 클라우드. 올리거나 받으면 한 벌이 더 생기고, 원래 것은 그대로 남는다.
 * 영상은 올리지 않는다: 같은 기기에서는 클라우드 대형에서도 그 영상을 볼 수 있게 연결만 해 둔다.
 */

/** 기기 대형을 어느 클라우드 대형으로 올렸는지 (다시 올릴 때 덮어쓸 수 있게) */
export type CloudLink = {
  cloudId: string;
  userId: string;
  /** 올린 음원 파일 이름과 그 음원 id: 음원이 그대로면 다시 올리지 않는다 */
  audioFile: string | null;
  audioAssetId: string | null;
};

const LINKS_KEY = "yeogi.cloud.links.v1";

export async function readLinks(): Promise<Record<string, CloudLink>> {
  try {
    const links: unknown = JSON.parse((await AsyncStorage.getItem(LINKS_KEY)) ?? "{}");
    return links && typeof links === "object" ? (links as Record<string, CloudLink>) : {};
  } catch {
    return {};
  }
}

async function writeLink(localId: string, link: CloudLink) {
  await AsyncStorage.setItem(LINKS_KEY, JSON.stringify({ ...(await readLinks()), [localId]: link }));
}

/** 지워진 대형의 연결을 치운다 */
export async function dropLinks(gone: (localId: string, link: CloudLink) => boolean): Promise<void> {
  const links = Object.entries(await readLinks());
  const left = links.filter(([localId, link]) => !gone(localId, link));
  if (left.length < links.length) await AsyncStorage.setItem(LINKS_KEY, JSON.stringify(Object.fromEntries(left)));
}

const fileName = (uri: string | null | undefined) => uri?.split("/").pop() ?? null;

/** 열려 있는 편집 화면: 올리는 사이 그 대형을 열었으면 화면의 문서에 붙인다 (서버에 바로 붙이면 화면의 저장과 부딪힌다) */
const editors = new Map<string, (audioAssetId: string) => boolean>();
export function whileEditing(id: string, attach: (audioAssetId: string) => boolean): () => void {
  editors.set(id, attach);
  return () => {
    if (editors.get(id) === attach) editors.delete(id);
  };
}

/** 다 올린 음원을 대형에 붙인다 */
export async function attachAudio(userId: string, id: string, audioAssetId: string): Promise<void> {
  if (!editors.get(id)?.(audioAssetId)) await attachInCloud(userId, id, audioAssetId);
}

/** 대형은 옮겼지만 음원은 못 옮겼을 때 알릴 말 */
export type CopyResult = { id: string; audioProblem: string | null };

/**
 * 기기 대형을 클라우드에 올린다. over 를 주면 새로 만들지 않고 그 클라우드 대형을 이 내용으로 바꾼다
 * (바꾸기 전 모습은 백업으로 남긴다).
 */
export async function uploadChoreography(userId: string, localId: string, over?: CloudLink): Promise<CopyResult> {
  const item = await getChoreography(localId);
  if (!item) throw new Error("대형을 찾지 못했어요.");
  const doc = detached(pickDoc(item)) as CloudDoc;
  const audioFile = fileName(item.localAudioUri);
  let id: string;
  if (over) {
    id = over.cloudId;
    if ((await unsentIds(userId)).includes(id)) {
      throw new Error("클라우드 대형에 아직 보내지 못한 변경이 있어요. 그 대형을 먼저 열어 저장해 주세요.");
    }
    await withServer(userId, id, async () => {
      const latest = await fetchChoreography(id).catch((error) => {
        if (statusOf(error) === 404) throw new Error("클라우드에서 지워진 대형이에요. 새로 올려 주세요.");
        throw error;
      });
      if (audioFile && audioFile === over.audioFile && over.audioAssetId) {
        // 클라우드에서 그 음원을 지웠으면 다시 올린다
        const { assets } = await fetchAudios(id);
        if (assets.some((a) => a._id === over.audioAssetId)) doc.audioAssetId = over.audioAssetId;
      }
      await createBackup(id, "기기에서 덮어쓰기 전");
      await putChoreography(id, doc, latest.choreography.version);
      await dropKept(userId, id).catch(() => {});
    });
  } else {
    const created = await createPersonal(doc);
    id = created._id;
  }
  if (!(await getStageVideo(id))) await copyStageVideo(localId, id).catch(() => {});

  let audioProblem: string | null = null;
  if (item.localAudioUri && !doc.audioAssetId) {
    try {
      doc.audioAssetId = await uploadCloudAudio(id, { uri: item.localAudioUri, name: item.localAudioName ?? "음원" });
      await attachAudio(userId, id, doc.audioAssetId);
    } catch (error) {
      audioProblem = errorMessage(error, "음원을 올리지 못했어요.");
      doc.audioAssetId = null;
    }
  }
  await writeLink(localId, {
    cloudId: id,
    userId,
    audioFile: doc.audioAssetId ? audioFile : null,
    audioAssetId: doc.audioAssetId,
  }).catch(() => {});
  return { id, audioProblem };
}

async function latestDoc(userId: string, cloudId: string): Promise<CloudDoc> {
  const kept = await readKept(userId, cloudId).catch(() => null);
  if (kept?.edited) return kept.doc;
  try {
    const { choreography, canEdit } = await fetchChoreography(cloudId);
    return toKept(choreography, canEdit).doc;
  } catch (error) {
    if (kept) return kept.doc;
    throw error;
  }
}

/**
 * 클라우드 대형을 기기 대형으로 한 벌 받는다 (음원 포함). 연결이 끊겼으면 기기에 남은 모습으로.
 * shown: 편집 화면에서 부르면 지금 화면의 문서 (아직 저장하지 않은 것까지)
 */
export async function saveToDevice(userId: string, cloudId: string, title: string, shown?: CloudDoc): Promise<CopyResult> {
  const doc = shown ?? (await latestDoc(userId, cloudId));
  let audio: { localAudioUri: string; localAudioName: string } | undefined;
  let audioProblem: string | null = null;
  if (doc.audioAssetId) {
    try {
      const uri = await copyLocalAudio(await cloudAudioFile(doc.audioAssetId));
      const { assets } = await fetchAudios(cloudId).catch(() => ({ assets: [] }));
      audio = { localAudioUri: uri, localAudioName: assets.find((a) => a._id === doc.audioAssetId)?.title || "음원" };
    } catch (error) {
      audioProblem = errorMessage(error, "음원을 받지 못했어요.");
    }
  }
  const created = await createChoreography({ ...detached(doc), title }, audio);
  await copyStageVideo(cloudId, created._id).catch(() => {});
  return { id: created._id, audioProblem };
}

/** 클라우드 안에서 복사: 내 개인 대형이나 팀(teamId) 대형이 하나 더 생긴다 */
export async function copyInCloud(cloudId: string, title: string, teamId?: string): Promise<void> {
  const created = await copyChoreography(cloudId, title, teamId);
  await copyStageVideo(cloudId, created._id).catch(() => {});
}

/** 팀 대형을 새로 만든다. 인원은 팀원으로 채운다 (웹 TeamFormationsAll handleCreate) */
export async function createTeamChoreography(teamId: string, title: string): Promise<string> {
  const people = (await fetchTeamMembers(teamId)).map((m) => ({ name: m.username, memberId: m._id }));
  return (await createForTeam(teamId, createInitialDoc(title, people)))._id;
}

/** 휴지통으로 옮긴다. 이 기기에 남은 사본과 영상 연결은 지운다 */
export async function deleteInCloud(userId: string, cloudId: string): Promise<void> {
  await withServer(userId, cloudId, async () => {
    await trashChoreography(cloudId);
    await dropKept(userId, cloudId).catch(() => {});
  });
  await saveStageVideo(cloudId, null).catch(() => {});
  await dropLinks((_, link) => link.cloudId === cloudId).catch(() => {});
}

/** 휴지통으로 옮기기 전에 알릴 말 */
export const trashNote = (hasVideo: boolean) =>
  `클라우드의 휴지통으로 옮겨요. 휴지통에서 되살릴 수 있고, 보관 기간이 지나면 완전히 지워져요.${
    hasVideo ? " 이 기기에서 넣은 영상은 되살려도 돌아오지 않아요." : ""
  }`;
