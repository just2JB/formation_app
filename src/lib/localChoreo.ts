import { BEFORE_RESTORE_LABEL, autoBackupDue, canSaveVersion, cleanBackupLabel, unusedAudio } from "@/model/backups";
import type { ChoreoSummary } from "@/model/choreoShelf";
import { makeId, pickDoc } from "@/model/formationModel";
import { dropItem, inShelf, loadShelf, openItem, peekItem, putItem, readItem } from "./choreoShelf";
import { copyLocalAudio, deleteLocalAudioFile } from "./localAudio";
import { addBackup, listBackups, readBackup, removeAllBackups, removeBackup, type BackupEntry } from "./localBackups";
import { copyStageVideo, saveStageVideo } from "./localVideo";

/** 기기에 저장한 대형: 만들기 · 저장 · 복사 · 버전 · 지우기. 두는 자리는 choreoShelf.ts */
export type Choreography = {
  _id: string;
  title: string;
  stage: {
    width: number;
    depth: number;
    grid?: number;
    front?: number;
    back?: number;
    left?: number;
    right?: number;
    thrust?: { width: number; depth: number; offset: number } | null;
    marks?: { id: string; x: number; y: number; shape: string; color: string; rot?: number; size?: number }[];
  };
  dancers: { id: string; name: string; color: string }[];
  formations: {
    id: string;
    name: string;
    holdMs: number;
    note?: string;
    centerId?: string | null;
    positions: Record<string, { x: number; y: number; facing?: number; level?: number }>;
    curves?: Record<string, { dx: number; dy: number; dx2?: number; dy2?: number }>;
  }[];
  audioAssetId: string | null;
  localAudioUri?: string | null;
  localAudioName?: string | null;
  bpm: number | null;
  beatOffsetMs: number;
  tempoChanges: { atMs: number; bpm: number; offsetMs: number }[];
  updatedAt: string;
};

/** 목록에 보일 것만. 최근에 고친 것부터 */
export const listChoreographies = (): Promise<ChoreoSummary[]> => loadShelf();

export const getChoreography = (id: string): Promise<Choreography | null> => inShelf(id, () => openItem(id));

/** 이미 읽어 둔 대형이면 기다리지 않고 준다 (아니면 null → getChoreography) */
export const peekChoreography = peekItem;

type LocalAudio = { localAudioUri: string | null; localAudioName: string | null };
const NO_AUDIO: LocalAudio = { localAudioUri: null, localAudioName: null };

export async function createChoreography(payload: Record<string, unknown>, audio = NO_AUDIO): Promise<Choreography> {
  const doc = pickDoc(payload) as Omit<Choreography, "_id" | "updatedAt">;
  const created: Choreography = {
    ...doc,
    ...audio,
    _id: makeId("local"),
    updatedAt: new Date().toISOString(),
  };
  await inShelf(created._id, () => putItem(created));
  return created;
}

/** 통째로 복사 (인원 · 대형 · 동선 · 음원 · 영상까지) */
export async function copyChoreography(id: string, title: string): Promise<Choreography> {
  const item = await getChoreography(id);
  if (!item) throw new Error("대형을 찾지 못했어요.");
  // 음원 파일을 못 읽어도 대형은 복사한다
  const uri = item.localAudioUri ? await copyLocalAudio(item.localAudioUri).catch(() => null) : null;
  const copy = await createChoreography(
    { ...item, title },
    uri ? { localAudioUri: uri, localAudioName: item.localAudioName ?? null } : NO_AUDIO,
  );
  await copyStageVideo(id, copy._id).catch(() => {});
  return copy;
}

export function saveChoreography(
  id: string,
  payload: Record<string, unknown> & { localAudioUri?: string | null; localAudioName?: string | null },
): Promise<{ updatedAt: string }> {
  return inShelf(id, async () => {
    // 앞의 것을 읽을 수 없어도 지금 것은 저장한다
    const prev = await readItem(id).catch(() => null);
    const { localAudioUri = prev?.localAudioUri ?? null, localAudioName = prev?.localAudioName ?? null } = payload;
    const updatedAt = new Date().toISOString();
    const doc = pickDoc(payload) as Omit<Choreography, "_id" | "updatedAt">;
    await putItem({ ...doc, localAudioUri, localAudioName, _id: id, updatedAt });
    // 백업이 실패해도 저장은 된 것이므로 결과는 그대로 (웹 서버와 같은 순서)
    if (prev) await backUpBefore(prev, localAudioUri).catch(() => {});
    return { updatedAt };
  });
}

/** 저장한 뒤: 10분에 한 번 바뀌기 전 모습을 남기고, 이제 아무도 안 쓰는 음원을 지운다 */
async function backUpBefore(prev: Choreography, nextAudioUri: string | null) {
  const removed = autoBackupDue(await listBackups(prev._id), Date.now())
    ? await addBackup(prev._id, "auto", "", prev)
    : [];
  await dropUnusedAudio(prev._id, [prev.localAudioUri, ...removed.map((b) => b.audioUri)], nextAudioUri);
}

async function dropUnusedAudio(id: string, candidates: (string | null | undefined)[], currentUri: string | null) {
  const maybe = candidates.filter((uri) => uri && uri !== currentUri);
  if (maybe.length === 0) return;
  for (const uri of unusedAudio(maybe, await listBackups(id), currentUri)) deleteLocalAudioFile(uri);
}

/** 지금 저장된 모습을 이름 붙여 남긴다 */
export async function saveVersion(id: string, label: string): Promise<void> {
  const item = await getChoreography(id);
  if (!item) throw new Error("대형을 찾지 못했어요.");
  if (!canSaveVersion(await listBackups(id))) {
    throw new Error("저장한 버전은 50개까지예요. 안 쓰는 버전을 지워 주세요.");
  }
  await addBackup(id, "manual", cleanBackupLabel(label), item);
}

export async function deleteVersion(id: string, entry: BackupEntry): Promise<void> {
  await removeBackup(id, entry);
  await dropUnusedAudio(id, [entry.audioUri], (await getChoreography(id))?.localAudioUri ?? null);
}

/** 백업한 때로 되돌린다. 지금 모습은 먼저 자동 백업으로 남긴다 */
export function restoreVersion(id: string, entry: BackupEntry): Promise<Choreography> {
  return inShelf(id, async () => {
    const [current, saved] = await Promise.all([readItem(id), readBackup(entry)]);
    if (!current || !saved) throw new Error("백업을 찾을 수 없어요.");
    const restored: Choreography = {
      ...(pickDoc(saved) as Omit<Choreography, "_id" | "updatedAt">),
      localAudioUri: entry.audioUri,
      localAudioName: entry.audioName,
      _id: id,
      updatedAt: new Date().toISOString(),
    };
    const removed = await addBackup(id, "auto", BEFORE_RESTORE_LABEL, current);
    await putItem(restored);
    // 되돌린 문서가 쓰는 음원은 남기고 지워야 하니 저장한 뒤에
    await dropUnusedAudio(id, removed.map((b) => b.audioUri), restored.localAudioUri ?? null).catch(() => {});
    return restored;
  });
}

export function deleteChoreography(id: string): Promise<void> {
  return inShelf(id, async () => {
    const target = await readItem(id).catch(() => null);
    await dropItem(id);
    await saveStageVideo(id, null).catch(() => {});
    const backups = await removeAllBackups(id).catch(() => []);
    for (const uri of unusedAudio([target?.localAudioUri, ...backups.map((b) => b.audioUri)], [], null)) {
      deleteLocalAudioFile(uri);
    }
  });
}
