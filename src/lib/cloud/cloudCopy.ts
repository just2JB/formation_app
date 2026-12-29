import { fetchAudios } from "@/api/assets";
import {
  copyChoreography,
  createBackup,
  createForTeam,
  createPersonal,
  fetchChoreography,
  fetchTeamMembers,
  putChoreography,
  trashChoreography,
  type CloudChoreography,
} from "@/api/choreography";
import { errorMessage, statusOf } from "@/api/client";
import { BEFORE_UPLOAD_LABEL } from "@/model/backups";
import { summarize } from "@/model/choreoShelf";
import { detached } from "@/model/cloudDraft";
import { createInitialDoc, pickDoc } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { ChoreoDoc } from "@/model/types";
import { copyLocalAudio } from "../storage/localAudio";
import { createChoreography, getChoreography } from "../storage/localChoreo";
import { copyStageVideo, getStageVideo, saveStageVideo } from "../storage/localVideo";
import { createSavedStore } from "../storage/savedStore";
import { cloudAudioFile, uploadCloudAudio } from "./cloudAudio";
import { attachInCloud, dropKept, keepNew, readKept, toKept, unsentIds, withServer } from "./cloudChoreo";
import { patchCloudList, removeFromCloudList, showInCloudList } from "./cloudList";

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

/** 기기 대형의 id → 올린 클라우드 대형 */
export const cloudLinks = createSavedStore<Record<string, CloudLink>>({
  at: "yeogi.cloud.links.v1",
  read: (raw) => (raw && typeof raw === "object" ? (raw as Record<string, CloudLink>) : {}),
});

/** 지워진 대형의 연결을 치운다 */
export const dropLinks = (gone: (localId: string, link: CloudLink) => boolean) =>
  cloudLinks.change((links) => {
    const left = Object.entries(links).filter(([localId, link]) => !gone(localId, link));
    return left.length < Object.keys(links).length ? Object.fromEntries(left) : links;
  });

/** 두 계정을 합쳤다: from 으로 올린 대형도 이제 to 의 것이다 */
export const moveLinks = (from: string, to: string) =>
  cloudLinks.change((links) =>
    Object.values(links).some((link) => link.userId === from)
      ? Object.fromEntries(Object.entries(links).map(([id, link]) => [id, link.userId === from ? { ...link, userId: to } : link]))
      : links,
  );

const fileName = (uri: string | null | undefined) => uri?.split("/").pop() ?? null;

/** 열려 있는 편집 화면: 올리는 사이 그 대형을 열었으면 화면의 문서에 붙인다 (서버에 바로 붙이면 화면의 저장과 부딪힌다) */
const editors = new Map<string, (audioAssetId: string) => void>();
export function whileEditing(id: string, attach: (audioAssetId: string) => void): () => void {
  editors.set(id, attach);
  return () => {
    if (editors.get(id) === attach) editors.delete(id);
  };
}

let screens = 0;
/** 클라우드 대형의 화면이 열려 있는 동안. 여는 중부터 센다: 연 사람이 정해진 뒤에 계정이 바뀌면 저장하지 못한다 */
export function whileCloudOpen(): () => void {
  screens += 1;
  return () => {
    screens -= 1;
  };
}
export const isCloudOpen = () => screens > 0;

/** 방금 서버에 만든 대형: 목록에 바로 보이고, 기다리지 않고 열리게 기기에도 남긴다 */
async function welcome(userId: string, created: CloudChoreography): Promise<string> {
  showInCloudList(userId, { ...summarize(created), teamId: created.teamId ?? undefined });
  await keepNew(userId, created, true);
  return created._id;
}

/** 다 올린 음원을 대형에 붙인다 */
export async function attachAudio(userId: string, id: string, audioAssetId: string): Promise<void> {
  const attach = editors.get(id);
  if (attach) attach(audioAssetId);
  else await attachInCloud(userId, id, audioAssetId);
}

/** 대형은 옮겼지만 음원은 못 옮겼을 때 알릴 말 */
export type CopyResult = { id: string; audioProblem: string | null };

/**
 * 기기 대형을 클라우드에 올린다. over 를 주면 새로 만들지 않고 그 클라우드 대형을 이 내용으로 바꾼다
 * (바꾸기 전 모습은 백업으로 남긴다).
 */
export async function uploadChoreography(userId: string, localId: string, over?: CloudLink): Promise<CopyResult> {
  const item = await getChoreography(localId);
  if (!item) throw new Error(t("대형을 찾지 못했어요."));
  const doc = detached(pickDoc(item)) as ChoreoDoc;
  const audioFile = fileName(item.localAudioUri);
  let id: string;
  if (over) {
    id = over.cloudId;
    if ((await unsentIds(userId)).includes(id)) {
      throw new Error(t("클라우드 대형에 아직 보내지 못한 변경이 있어요. 그 대형을 먼저 열어 저장해 주세요."));
    }
    await withServer(userId, id, async () => {
      const latest = await fetchChoreography(id).catch((error) => {
        if (statusOf(error) === 404) throw new Error(t("클라우드에서 지워진 대형이에요. 새로 올려 주세요."));
        throw error;
      });
      if (audioFile && audioFile === over.audioFile && over.audioAssetId) {
        // 클라우드에서 그 음원을 지웠으면 다시 올린다
        const { assets } = await fetchAudios(id);
        if (assets.some((a) => a._id === over.audioAssetId)) doc.audioAssetId = over.audioAssetId;
      }
      await createBackup(id, String(BEFORE_UPLOAD_LABEL));
      const { updatedAt } = await putChoreography(id, doc, latest.choreography.version);
      await dropKept(userId, id).catch(() => {});
      patchCloudList(userId, id, summarize({ ...doc, _id: id, updatedAt }));
    });
  } else {
    id = await welcome(userId, await createPersonal(doc));
  }
  if (!(await getStageVideo(id))) await copyStageVideo(localId, id).catch(() => {});

  let audioProblem: string | null = null;
  if (item.localAudioUri && !doc.audioAssetId) {
    try {
      doc.audioAssetId = await uploadCloudAudio(id, { uri: item.localAudioUri, name: item.localAudioName ?? t("음원") });
      await attachAudio(userId, id, doc.audioAssetId);
    } catch (error) {
      audioProblem = errorMessage(error, t("음원을 올리지 못했어요."));
      doc.audioAssetId = null;
    }
  }
  const link = { cloudId: id, userId, audioFile: doc.audioAssetId ? audioFile : null, audioAssetId: doc.audioAssetId };
  await cloudLinks.change((links) => ({ ...links, [localId]: link })).catch(() => {});
  return { id, audioProblem };
}

async function latestDoc(userId: string, cloudId: string): Promise<ChoreoDoc> {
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
export async function saveToDevice(userId: string, cloudId: string, title: string, shown?: ChoreoDoc): Promise<CopyResult> {
  const doc = shown ?? (await latestDoc(userId, cloudId));
  let audio: { localAudioUri: string; localAudioName: string } | undefined;
  let audioProblem: string | null = null;
  if (doc.audioAssetId) {
    try {
      const uri = await copyLocalAudio(await cloudAudioFile(doc.audioAssetId));
      const { assets } = await fetchAudios(cloudId).catch(() => ({ assets: [] }));
      audio = { localAudioUri: uri, localAudioName: assets.find((a) => a._id === doc.audioAssetId)?.title || t("음원") };
    } catch (error) {
      audioProblem = errorMessage(error, t("음원을 받지 못했어요."));
    }
  }
  const created = await createChoreography({ ...detached(doc), title }, audio);
  await copyStageVideo(cloudId, created._id).catch(() => {});
  return { id: created._id, audioProblem };
}

/** 클라우드 안에서 복사: 내 개인 대형이나 팀(teamId) 대형이 하나 더 생긴다 */
export async function copyInCloud(userId: string, cloudId: string, title: string, teamId?: string): Promise<void> {
  const id = await welcome(userId, await copyChoreography(cloudId, title, teamId));
  await copyStageVideo(cloudId, id).catch(() => {});
}

/** 팀 대형을 새로 만든다. 인원은 팀원으로 채운다 (웹 TeamFormationsAll handleCreate) */
export async function createTeamChoreography(userId: string, teamId: string, title: string): Promise<string> {
  const people = (await fetchTeamMembers(teamId)).map((m) => ({ name: m.username, memberId: m._id }));
  return welcome(userId, await createForTeam(teamId, createInitialDoc(title, people)));
}

/** 휴지통으로 옮긴다. 이 기기에 남은 사본과 영상 연결은 지운다 */
export async function deleteInCloud(userId: string, cloudId: string): Promise<void> {
  await removeFromCloudList(userId, cloudId, () =>
    withServer(userId, cloudId, async () => {
      await trashChoreography(cloudId);
      await dropKept(userId, cloudId).catch(() => {});
    }),
  );
  await saveStageVideo(cloudId, null).catch(() => {});
  await dropLinks((_, link) => link.cloudId === cloudId).catch(() => {});
}

/** 휴지통으로 옮기기 전에 알릴 말 */
export const trashNote = (hasVideo: boolean) =>
  [t("휴지통으로 옮겨요."), hasVideo && t("이 기기에서 넣은 영상은 되살려도 돌아오지 않아요.")].filter(Boolean).join(" ");
