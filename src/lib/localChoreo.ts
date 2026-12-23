import AsyncStorage from "@react-native-async-storage/async-storage";
import { BEFORE_RESTORE_LABEL, autoBackupDue, canSaveVersion, cleanBackupLabel, unusedAudio } from "@/model/backups";
import { makeId, pickDoc, totalDurationMs } from "@/model/formationModel";
import { doneIds, oldDocToItem, oldDocsToCopy } from "@/model/oldStore";
import { copyLocalAudio, deleteLocalAudioFile, localAudioFileUri } from "./localAudio";
import { copyStageVideo, saveStageVideo } from "./localVideo";
import { addBackup, listBackups, readBackup, removeAllBackups, removeBackup, type BackupEntry } from "./localBackups";

const STORAGE_KEY = "yeogi.local.choreographies.v1";
/** "로그인 없이 쓰기" 첫 버전의 저장 자리와, 거기서 이미 가져온 id 목록 */
const OLD_INDEX_KEY = "yeogi.local.index.v1";
const oldDocKey = (id: string) => `yeogi.local.doc.v1.${id}`;
const OLD_DONE_KEY = "yeogi.local.oldCopied.v1";

export type Spot = { x: number; y: number };
export type Preview = {
  w: number;
  h: number;
  /** to: 다음 대형에서 설 자리 */
  dots: (Spot & { c: string | null; to?: Spot | null })[];
};

export type ChoreoSummary = {
  _id: string;
  title: string;
  dancerCount: number;
  formationCount: number;
  /** 처음부터 끝까지 재생하는 데 걸리는 시간. 클라우드의 옛 서버는 알려 주지 않는다 */
  durationMs?: number;
  updatedAt: string;
  preview: Preview;
};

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

function buildPreview(item: Pick<Choreography, "stage" | "dancers" | "formations">): Preview {
  const w = item.stage?.width || 10;
  const h = item.stage?.depth || 8;
  const [first, next] = item.formations ?? [];
  const colorById = new Map(item.dancers.map((d) => [d.id, d.color]));
  const dots = Object.entries(first?.positions ?? {}).map(([id, p]) => {
    const to = next?.positions[id];
    return { x: p.x, y: p.y, c: colorById.get(id) ?? null, to: to ? { x: to.x, y: to.y } : null };
  });
  return { w, h, dots };
}

/** 첫 버전에서 만든 대형을 한 번 복사해 온다. 원래 것은 지우지 않는다 */
async function copyOldDocs(): Promise<void> {
  const rawDone = await AsyncStorage.getItem(OLD_DONE_KEY);
  const todo = oldDocsToCopy(await AsyncStorage.getItem(OLD_INDEX_KEY), rawDone);
  if (todo.length === 0) return;
  const items = await readStored();
  const have = new Set(items.map((item) => item._id));
  const copied: Choreography[] = [];
  // 읽을 수 없는 문서는 가져온 것으로 치지 않는다
  const done = doneIds(rawDone);
  for (const old of todo) {
    const item = have.has(old.id) ? null : (oldDocToItem(old, await AsyncStorage.getItem(oldDocKey(old.id))) as Choreography | null);
    if (item) copied.push(item);
    if (item || have.has(old.id)) done.push(old.id);
  }
  if (copied.length > 0) await writeAll([...items, ...copied]);
  await AsyncStorage.setItem(OLD_DONE_KEY, JSON.stringify(done));
}

let oldDocsCopied: Promise<void> | null = null;

async function readAll(): Promise<Choreography[]> {
  // 앱을 켜고 처음 읽을 때 한 번. 안 되면 있는 것만 보여 주고 다음에 켤 때 다시 한다
  oldDocsCopied ??= copyOldDocs().catch(() => {});
  await oldDocsCopied;
  return readStored();
}

async function readStored(): Promise<Choreography[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Choreography[]).map((item) =>
      item.localAudioUri ? { ...item, localAudioUri: localAudioFileUri(item.localAudioUri) } : item,
    );
  } catch {
    return [];
  }
}

async function writeAll(items: Choreography[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

export async function listChoreographies(): Promise<ChoreoSummary[]> {
  const items = await readAll();
  return items
    .slice()
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map(summarize);
}

/** 목록 카드에 보일 것만 */
export function summarize(item: Pick<Choreography, "_id" | "title" | "stage" | "dancers" | "formations" | "updatedAt">): ChoreoSummary {
  return {
    _id: item._id,
    title: item.title,
    dancerCount: item.dancers.length,
    formationCount: item.formations.length,
    durationMs: totalDurationMs(item),
    updatedAt: item.updatedAt,
    preview: buildPreview(item),
  };
}

export async function getChoreography(id: string): Promise<Choreography | null> {
  const items = await readAll();
  return items.find((item) => item._id === id) ?? null;
}

type LocalAudio = { localAudioUri: string | null; localAudioName: string | null };
const NO_AUDIO: LocalAudio = { localAudioUri: null, localAudioName: null };

export async function createChoreography(payload: Record<string, unknown>, audio = NO_AUDIO): Promise<Choreography> {
  const items = await readAll();
  const doc = pickDoc(payload) as Omit<Choreography, "_id" | "updatedAt">;
  const created: Choreography = {
    ...doc,
    ...audio,
    _id: makeId("local"),
    updatedAt: new Date().toISOString(),
  };
  await writeAll([created, ...items]);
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

export async function saveChoreography(
  id: string,
  payload: Record<string, unknown> & { localAudioUri?: string | null; localAudioName?: string | null },
): Promise<{ updatedAt: string }> {
  const items = await readAll();
  const idx = items.findIndex((item) => item._id === id);
  const prev = idx === -1 ? null : items[idx];
  const doc = pickDoc(payload) as Omit<Choreography, "_id" | "updatedAt">;
  const updatedAt = new Date().toISOString();

  const nextAudioUri = payload.localAudioUri !== undefined ? payload.localAudioUri : prev?.localAudioUri ?? null;
  const nextAudioName = payload.localAudioName !== undefined ? payload.localAudioName : prev?.localAudioName ?? null;

  const nextItem: Choreography = {
    ...doc,
    localAudioUri: nextAudioUri,
    localAudioName: nextAudioName,
    _id: id,
    updatedAt,
  };

  const nextItems = idx === -1 ? [nextItem, ...items] : items.map((item, i) => (i === idx ? nextItem : item));
  await writeAll(nextItems);
  // 백업이 실패해도 저장은 된 것이므로 결과는 그대로 (웹 서버와 같은 순서)
  if (prev) await backUpBefore(prev, nextAudioUri).catch(() => {});
  return { updatedAt };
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
export async function restoreVersion(id: string, entry: BackupEntry): Promise<Choreography> {
  const items = await readAll();
  const current = items.find((item) => item._id === id);
  const saved = await readBackup(entry);
  if (!current || !saved) throw new Error("백업을 찾을 수 없어요.");
  const restored: Choreography = {
    ...(pickDoc(saved) as Omit<Choreography, "_id" | "updatedAt">),
    localAudioUri: entry.audioUri,
    localAudioName: entry.audioName,
    _id: id,
    updatedAt: new Date().toISOString(),
  };
  const removed = await addBackup(id, "auto", BEFORE_RESTORE_LABEL, current);
  await writeAll(items.map((item) => (item._id === id ? restored : item)));
  // 되돌린 문서가 쓰는 음원은 남기고 지워야 하니 저장한 뒤에
  await dropUnusedAudio(id, removed.map((b) => b.audioUri), restored.localAudioUri ?? null).catch(() => {});
  return restored;
}

export async function deleteChoreography(id: string): Promise<void> {
  const items = await readAll();
  const target = items.find((item) => item._id === id);
  await writeAll(items.filter((item) => item._id !== id));
  await saveStageVideo(id, null).catch(() => {});
  const backups = await removeAllBackups(id).catch(() => []);
  for (const uri of unusedAudio([target?.localAudioUri, ...backups.map((b) => b.audioUri)], [], null)) {
    deleteLocalAudioFile(uri);
  }
}
