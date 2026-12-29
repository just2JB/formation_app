import { fetchChoreography, putChoreography, type CloudChoreography } from "@/api/choreography";
import { summarize } from "@/model/choreoShelf";
import { addSent, contentMark } from "@/model/cloudDraft";
import { allDocs, type CloudList } from "@/model/cloudList";
import { pickDoc } from "@/model/formationModel";
import type { ChoreoDoc } from "@/model/types";
import { inLine, type Lines } from "../storage/inLine";
import { createSavedStore, useSaved, type SavedStore } from "../storage/savedStore";
import { forgetCloudList, patchCloudList } from "./cloudList";
import { closeCloud, cloudFiles, diskDone, isClosed, keyOf, onDisk } from "./cloudStore";
import { SaveError, toSaveError } from "./saveError";

/** 기기에 남겨 두는 클라우드 대형: 연결이 끊겨도 열고 고칠 수 있게 */
export type KeptDoc = {
  doc: ChoreoDoc;
  /** 이 내용의 바탕이 된 서버 버전 */
  version: number;
  canEdit: boolean;
  /** 서버에 아직 보내지 못한 변경이 있다 */
  edited: boolean;
  /** 보냈는데 답을 못 받은 내용의 지문들: 서버에 그것이 있으면 다른 사람이 아니라 내가 저장한 것이다 */
  sent: string[];
};

export function toKept(choreography: CloudChoreography, canEdit: boolean): KeptDoc {
  return { doc: pickDoc(choreography) as ChoreoDoc, version: choreography.version, canEdit, edited: false, sent: [] };
}

/** 서버와 버전을 맞추는 줄: 느린 서버에서는 오래 걸린다. 그동안 고친 것은 기기에 남는다 (onDisk) */
const server: Lines = new Map();

/** 이 대형을 서버와 맞추는 일을 차례로 한다. 저장이 가는 중에 읽은 버전으로 판단하지 않게 */
export const withServer = <T>(userId: string, id: string, job: () => Promise<T>) => inLine(server, keyOf(userId, id), job);

/* ───────── 기기 사본 ───────── */

/** 기기에 쓰지 못해도(저장 공간 부족) 서버에는 보낼 수 있게 메모리에도 둔다 */
const memory = new Map<string, KeptDoc | null>();
const unstored = new Set<string>();

async function load(userId: string, id: string): Promise<KeptDoc | null> {
  const key = keyOf(userId, id);
  if (!memory.has(key)) {
    const raw = await cloudFiles(userId).read(id);
    memory.set(key, raw ? (JSON.parse(raw) as KeptDoc) : null);
  }
  return memory.get(key) ?? null;
}

/** 없으면 null. 있는데 읽을 수 없으면 오류를 던진다 */
export const readKept = (userId: string, id: string) => onDisk(userId, id, () => load(userId, id));

/** 이미 읽어 둔 사본이면 기다리지 않고 준다 */
export const peekKept = (userId: string, id: string): KeptDoc | null => memory.get(keyOf(userId, id)) ?? null;

/** 기기 사본을 고친다. stored: 기기에도 썼는지 */
export function changeKept(
  userId: string,
  id: string,
  change: (now: KeptDoc | null) => KeptDoc,
): Promise<{ kept: KeptDoc; stored: boolean }> {
  const key = keyOf(userId, id);
  return onDisk(userId, id, async () => {
    const now = await load(userId, id).catch(() => null);
    const kept = change(now);
    if (isClosed(userId) || (kept === now && !unstored.has(key))) return { kept, stored: true };
    memory.set(key, kept);
    try {
      // 목록에 먼저 적는다: 기기에만 있는 변경을 놓치지 않게
      if (kept.edited) await markUnsent(userId, id, true);
      await cloudFiles(userId).write(id, JSON.stringify(kept));
      if (!kept.edited) await markUnsent(userId, id, false);
      unstored.delete(key);
      return { kept, stored: true };
    } catch {
      unstored.add(key);
      return { kept, stored: false };
    }
  });
}

/** 고친 것을 기기에 남긴다. base: 사본이 없을 때 쓸 바탕 */
export async function keepDraft(userId: string, id: string, doc: ChoreoDoc, base: Pick<KeptDoc, "version" | "canEdit">): Promise<boolean> {
  const { stored } = await changeKept(userId, id, (now) =>
    now?.doc === doc ? now : { version: base.version, canEdit: base.canEdit, sent: [], ...now, doc, edited: true },
  );
  // 목록으로 돌아가면 고친 모습이 바로 보이게
  patchCloudList(userId, id, summarize({ ...doc, _id: id, updatedAt: new Date().toISOString() }));
  return stored;
}

export function dropKept(userId: string, id: string): Promise<void> {
  return onDisk(userId, id, async () => {
    memory.set(keyOf(userId, id), null);
    await cloudFiles(userId).drop(id);
    await markUnsent(userId, id, false);
  });
}

/* ───────── 아직 보내지 못한 변경 ───────── */

const unsentStores = new Map<string, SavedStore<string[]>>();
function unsentOf(userId: string) {
  let store = unsentStores.get(userId);
  if (!store) {
    store = createSavedStore<string[]>({
      at: `yeogi.cloud.unsent.v1.${userId}`,
      read: (raw) => (Array.isArray(raw) ? raw.map(String) : []),
    });
    unsentStores.set(userId, store);
  }
  return store;
}

export const unsentIds = (userId: string): Promise<string[]> => unsentOf(userId).load().catch(() => []);
const NONE: string[] = [];
/** 서버에 아직 보내지 못한 변경이 있는 대형들. 바뀌면 다시 그린다 */
export const useUnsent = (userId: string): string[] => useSaved(unsentOf(userId)) ?? NONE;

const markUnsent = (userId: string, id: string, on: boolean) =>
  unsentOf(userId).change((list) => {
    if (list.includes(id) === on) return list;
    return on ? [...list, id] : list.filter((x) => x !== id);
  });

/** 홈에서: 지난번에 못 보낸 변경을 보낸다. 다른 사람이 먼저 고친 것은 그대로 두고, 그 대형을 열 때 고르게 한다 */
export async function sendUnsent(userId: string): Promise<void> {
  // 방금 떠난 편집 화면이 적는 중일 수 있다
  await diskDone();
  for (const id of await unsentIds(userId)) {
    try {
      await sendKept(userId, id);
    } catch (error) {
      const { kind } = toSaveError(error);
      // 나머지도 못 보낸다
      if (kind === "offline" || kind === "signin") return;
    }
  }
}

/**
 * 두 계정을 합쳤다: 이 기기에서 from 으로 고치고 아직 보내지 못한 것을 to 의 것으로 옮긴다.
 * 로그인이 풀려도 사본은 남아 있다. 여기서 옮기지 않으면 from 으로는 다시 로그인할 수 없어 보낼 길이 없다
 */
export async function moveUnsent(from: string, to: string): Promise<void> {
  let moved = true;
  for (const id of await unsentIds(from)) {
    const kept = await readKept(from, id).catch(() => null);
    if (kept?.edited) moved = (await changeKept(to, id, (now) => (now?.edited ? now : kept))).stored && moved;
  }
  // 저장 공간이 없어 옮겨 적지 못했으면 원래 것을 남긴다
  if (moved) await clearCloudDocs(from);
}

/* ───────── 저장 ───────── */

const wrap = (error: unknown) => {
  throw toSaveError(error);
};

/** 기기에 남은 변경을 서버에 보낸다. 보낼 것이 없으면 그대로 둔다. 실패하면 SaveError */
export const sendKept = (userId: string, id: string) => withServer(userId, id, () => sendNow(userId, id));

async function sendNow(userId: string, id: string): Promise<KeptDoc | null> {
  const now = await readKept(userId, id);
  if (!now?.edited) {
    if (!now) await markUnsent(userId, id, false);
    return now;
  }
  if (isClosed(userId)) throw new SaveError("signin");
  // 답을 못 받을 때를 위해, 보내기 전에 무엇을 보내는지 적어 둔다
  const { kept: from } = await changeKept(userId, id, (kept) => {
    const last = kept ?? now;
    const sent = addSent(last.sent, last.doc);
    return sent === last.sent ? last : { ...last, sent };
  });
  const put = async (version: number) => (await putChoreography(id, from.doc, version)).version;
  let version: number;
  try {
    version = await put(from.version);
  } catch (error) {
    const failed = toSaveError(error);
    if (failed.kind !== "conflict") throw failed;
    // 앞서 보낸 것이 저장은 됐는데 답을 못 받았을 수 있다
    const { choreography } = await fetchChoreography(id).catch(wrap);
    const theirs = contentMark(pickDoc(choreography));
    if (theirs === contentMark(from.doc)) version = choreography.version;
    else if (from.sent.includes(theirs)) version = await put(choreography.version).catch(wrap);
    else throw failed;
  }
  // 보내는 사이 더 고쳤으면 그 변경은 남기고 바탕만 올린다
  const { kept } = await changeKept(userId, id, (last) => {
    const latest = last ?? from;
    return { ...latest, version, sent: [], edited: latest.doc !== from.doc };
  });
  return kept;
}

/** 편집 화면이 열려 있지 않은 대형에 올린 음원을 붙인다 */
export const attachInCloud = (userId: string, id: string, audioAssetId: string) =>
  withServer(userId, id, async () => {
    const kept = await readKept(userId, id).catch(() => null);
    if (kept) {
      await changeKept(userId, id, (now) => {
        const last = now ?? kept;
        return { ...last, doc: { ...last.doc, audioAssetId }, edited: true };
      });
      await sendNow(userId, id);
      return;
    }
    const { choreography } = await fetchChoreography(id);
    await putChoreography(id, { ...pickDoc(choreography), audioAssetId }, choreography.version);
  });

/** 최근 대형은 미리 받아 둔다: 처음 여는 대형도 기다리지 않고, 연결이 끊겨도 열린다 */
const AHEAD = 3;
export async function fetchAhead(userId: string, list: CloudList): Promise<void> {
  for (const { _id } of allDocs(list).slice(0, AHEAD)) {
    if (await readKept(userId, _id).catch(() => null)) continue;
    await withServer(userId, _id, async () => {
      const { choreography, canEdit } = await fetchChoreography(_id);
      await keepNew(userId, choreography, canEdit);
    });
  }
}

/** 서버에서 처음 받은 것을 기기에 남긴다 (이미 있으면 그대로) */
export const keepNew = (userId: string, choreography: CloudChoreography, canEdit: boolean) =>
  changeKept(userId, choreography._id, (now) => now ?? toKept(choreography, canEdit));

/** 로그아웃: 기기에 남은 이 사람의 클라우드 대형을 지운다 */
export async function clearCloudDocs(userId: string): Promise<void> {
  closeCloud(userId);
  // 쓰던 것이 끝난 뒤에 지운다
  await diskDone();
  for (const key of memory.keys()) {
    if (!key.startsWith(`${userId}/`)) continue;
    memory.delete(key);
    unstored.delete(key);
  }
  forgetCloudList(userId);
  await cloudFiles(userId).clear();
  await unsentOf(userId).change(() => []);
}
