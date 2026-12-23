import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  fetchChoreography,
  fetchMyTeams,
  fetchPersonal,
  putChoreography,
  type CloudChoreography,
  type CloudSummary,
  type TeamSummary,
} from "@/api/choreography";
import { addSent, contentMark } from "@/model/cloudDraft";
import { pickDoc } from "@/model/formationModel";
import type { Choreography } from "./localChoreo";
import { SaveError, toSaveError } from "./saveError";
import { createTextStore } from "./textStore";

/** 편집하는 내용만 (id · 버전 · 시각 빼고) */
export type CloudDoc = Omit<Choreography, "_id" | "updatedAt" | "localAudioUri" | "localAudioName">;

/** 기기에 남겨 두는 클라우드 대형: 연결이 끊겨도 열고 고칠 수 있게 */
export type KeptDoc = {
  doc: CloudDoc;
  /** 이 내용의 바탕이 된 서버 버전 */
  version: number;
  canEdit: boolean;
  /** 서버에 아직 보내지 못한 변경이 있다 */
  edited: boolean;
  /** 보냈는데 답을 못 받은 내용의 지문들: 서버에 그것이 있으면 다른 사람이 아니라 내가 저장한 것이다 */
  sent: string[];
};

export type CloudList = { personal: CloudSummary[]; teams: TeamSummary[]; teamDocs: CloudSummary[] };

/** 사람마다 따로: 다른 계정으로 바꿔 로그인해도 섞이지 않는다 */
const storeOf = (userId: string) =>
  createTextStore({ folder: ["yeogi-cloud", userId], webKey: `yeogi.cloud.v1.${userId}.` });
const LIST_ID = "list";
const keyOf = (userId: string, id: string) => `${userId}/${id}`;

/** 로그아웃한 사람: 가는 중이던 요청이 늦게 끝나도 지운 것을 다시 적지 않는다 */
const closed = new Set<string>();
/** 로그인할 때 */
export const openCloudDocs = (userId: string) => void closed.delete(userId);

export function toKept(choreography: CloudChoreography, canEdit: boolean): KeptDoc {
  return { doc: pickDoc(choreography) as CloudDoc, version: choreography.version, canEdit, edited: false, sent: [] };
}

/* ───────── 차례로 하기 ───────── */

type Lines = Map<string, Promise<unknown>>;

/** 같은 대형의 일은 앞의 것이 끝난 뒤에 */
function inLine<T>(lines: Lines, key: string, job: () => Promise<T>): Promise<T> {
  const run = (lines.get(key) ?? Promise.resolve()).then(job);
  const tail = run
    .catch(() => {})
    .then(() => {
      if (lines.get(key) === tail) lines.delete(key);
    });
  lines.set(key, tail);
  return run;
}

/** 기기 사본을 읽고 고치는 줄 (금방 끝난다) */
const disk: Lines = new Map();
/** 서버와 버전을 맞추는 줄: 느린 서버에서는 오래 걸린다. 그동안 고친 것은 disk 줄로 기기에 남는다 */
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
    const raw = await storeOf(userId).read(id);
    memory.set(key, raw ? (JSON.parse(raw) as KeptDoc) : null);
  }
  return memory.get(key) ?? null;
}

/** 없으면 null. 있는데 읽을 수 없으면 오류를 던진다 */
export const readKept = (userId: string, id: string) =>
  inLine(disk, keyOf(userId, id), () => load(userId, id));

/** 기기 사본을 고친다. stored: 기기에도 썼는지 */
export function changeKept(
  userId: string,
  id: string,
  change: (now: KeptDoc | null) => KeptDoc,
): Promise<{ kept: KeptDoc; stored: boolean }> {
  const key = keyOf(userId, id);
  return inLine(disk, key, async () => {
    const now = await load(userId, id).catch(() => null);
    const kept = change(now);
    if (closed.has(userId) || (kept === now && !unstored.has(key))) return { kept, stored: true };
    memory.set(key, kept);
    try {
      // 목록에 먼저 적는다: 기기에만 있는 변경을 놓치지 않게
      if (kept.edited) await markUnsent(userId, id, true);
      await storeOf(userId).write(id, JSON.stringify(kept));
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
export async function keepDraft(userId: string, id: string, doc: CloudDoc, base: Pick<KeptDoc, "version" | "canEdit">): Promise<boolean> {
  const { stored } = await changeKept(userId, id, (now) =>
    now?.doc === doc ? now : { version: base.version, canEdit: base.canEdit, sent: [], ...now, doc, edited: true },
  );
  return stored;
}

export function dropKept(userId: string, id: string): Promise<void> {
  return inLine(disk, keyOf(userId, id), async () => {
    memory.set(keyOf(userId, id), null);
    await storeOf(userId).drop(id);
    await markUnsent(userId, id, false);
  });
}

/* ───────── 아직 보내지 못한 변경 ───────── */

const unsentKey = (userId: string) => `yeogi.cloud.unsent.v1.${userId}`;

export async function unsentIds(userId: string): Promise<string[]> {
  try {
    const list: unknown = JSON.parse((await AsyncStorage.getItem(unsentKey(userId))) ?? "[]");
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
}

const marks: Lines = new Map();
const markUnsent = (userId: string, id: string, on: boolean) =>
  inLine(marks, userId, async () => {
    const list = await unsentIds(userId);
    if (list.includes(id) === on) return;
    await AsyncStorage.setItem(unsentKey(userId), JSON.stringify(on ? [...list, id] : list.filter((x) => x !== id)));
  });

/** 홈에서: 지난번에 못 보낸 변경을 보낸다. 다른 사람이 먼저 고친 것은 그대로 두고, 그 대형을 열 때 고르게 한다 */
export async function sendUnsent(userId: string): Promise<void> {
  // 방금 떠난 편집 화면이 적는 중일 수 있다
  await Promise.all(disk.values());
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
  if (closed.has(userId)) throw new SaveError("signin");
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

/* ───────── 목록 ───────── */

/** 지난번에 받은 목록 (연결이 끊겼을 때 · 새로 받는 동안) */
export async function readCloudList(userId: string): Promise<CloudList | null> {
  try {
    const raw = await storeOf(userId).read(LIST_ID);
    return raw ? (JSON.parse(raw) as CloudList) : null;
  } catch {
    return null;
  }
}

export async function fetchCloudList(userId: string): Promise<CloudList> {
  const [personal, mine] = await Promise.all([fetchPersonal(), fetchMyTeams()]);
  const list = { personal, teams: mine.teams, teamDocs: mine.choreographies };
  if (!closed.has(userId)) {
    await inLine(disk, keyOf(userId, LIST_ID), () => storeOf(userId).write(LIST_ID, JSON.stringify(list))).catch(() => {});
  }
  return list;
}

/** 로그아웃: 기기에 남은 이 사람의 클라우드 대형을 지운다 */
export async function clearCloudDocs(userId: string): Promise<void> {
  closed.add(userId);
  // 쓰던 것이 끝난 뒤에 지운다
  await Promise.all([...disk.values(), ...marks.values()]);
  for (const key of memory.keys()) {
    if (!key.startsWith(`${userId}/`)) continue;
    memory.delete(key);
    unstored.delete(key);
  }
  await storeOf(userId).clear();
  await AsyncStorage.removeItem(unsentKey(userId));
}
