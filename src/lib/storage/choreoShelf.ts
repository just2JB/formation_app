import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import {
  matchIndex,
  parseIndex,
  parseOldShelf,
  putSummary,
  sortRecent,
  summarize,
  type ChoreoSummary,
} from "@/model/choreoShelf";
import { t } from "@/model/i18n";
import { doneIds, oldDocToItem, oldDocsToCopy } from "@/model/oldStore";
import type { Choreography } from "@/model/types";
import { inLine, latestOnly, type Lines } from "./inLine";
import { localAudioFileUri } from "./localAudio";
import { readKeys } from "./readKeys";
import { createTextStore } from "./textStore";

/**
 * 기기 대형을 두는 곳. 대형마다 파일이 하나씩이라, 하나를 고칠 때 다른 대형은 다시 쓰지 않는다.
 * 목록은 한 번 읽으면 들고 있다가 바뀔 때마다 화면에 알린다: 화면을 옮겨 다닐 때 다시 읽지 않는다.
 */
const files = createTextStore({ folder: ["yeogi-choreo"], webKey: "yeogi.local.choreo.v2." });
/** 목록에 보일 요약만 모은 표 */
const INDEX_ID = "index";

/** 예전에는 모든 대형을 이 키 하나에 모아 적었다 */
const OLD_SHELF_KEY = "yeogi.local.choreographies.v1";
/** "로그인 없이 쓰기" 첫 버전의 저장 자리와, 거기서 이미 가져온 id 목록 */
const FIRST_INDEX_KEY = "yeogi.local.index.v1";
const firstDocKey = (id: string) => `yeogi.local.doc.v1.${id}`;
const FIRST_DONE_KEY = "yeogi.local.oldCopied.v1";

/* ───────── 목록 ───────── */

let list: ChoreoSummary[] | null = null;
const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
const readList = () => list;

/** 기기 대형 목록. 최근에 고친 것부터 (아직 읽지 않았으면 null) */
export const useDeviceList = () => useSyncExternalStore(subscribe, readList, readList);

/** 목록에 보이던 것 (없거나 아직 읽지 않았으면 null) */
export const peekSummary = (id: string): ChoreoSummary | null => list?.find((s) => s._id === id) ?? null;

const saveIndex = latestOnly(() => files.write(INDEX_ID, JSON.stringify(list ?? [])));

function show(next: ChoreoSummary[]) {
  list = next;
  listeners.forEach((fn) => fn());
}
function change(next: ChoreoSummary[]) {
  show(next);
  // 표를 못 적어도, 다음에 켤 때 저장된 대형을 보고 다시 맞춘다
  saveIndex().catch(() => {});
}

let loading: Promise<ChoreoSummary[]> | null = null;

/** 목록을 읽는다 (이미 읽었으면 바로 끝난다). 실패하면 다음에 부를 때 다시 한다 */
export async function loadShelf(): Promise<ChoreoSummary[]> {
  if (list) return list;
  loading ??= load().finally(() => {
    loading = null;
  });
  return loading;
}

async function load(): Promise<ChoreoSummary[]> {
  const [rawIndex, ids, [rawShelf, rawFirst, rawDone]] = await Promise.all([
    files.read(INDEX_ID),
    files.ids(),
    readKeys([OLD_SHELF_KEY, FIRST_INDEX_KEY, FIRST_DONE_KEY]),
  ]);
  const have = new Set(ids);
  have.delete(INDEX_ID);
  const came = [
    ...(await moveOldShelf(rawShelf, have)),
    // 첫 버전의 대형은 못 가져와도 다음에 켤 때 다시 한다
    ...(await copyFirstDocs(rawFirst, rawDone, have).catch(() => [])),
  ];
  const index = parseIndex(rawIndex);
  const { kept, missing } = matchIndex([...came.map(summarize), ...index], have);
  const found = await Promise.all(missing.map((id) => readItem(id).then((item) => (item ? [summarize(item)] : [])).catch(() => [])));
  const next = sortRecent([...kept, ...found.flat()]);
  if (came.length > 0 || missing.length > 0 || kept.length < index.length) change(next);
  else show(next);
  return next;
}

/** 한 자리에 모아 적던 대형을 하나씩 옮긴다. 옮긴 것을 다시 읽어 확인한 뒤에만 예전 것을 지운다 */
async function moveOldShelf(raw: string | null, have: Set<string>): Promise<Choreography[]> {
  if (!raw) return [];
  const items: Choreography[] | null = parseOldShelf(raw);
  // 읽을 수 없으면 건드리지 않는다
  if (!items) return [];
  const moved: Choreography[] = [];
  for (const item of items) {
    // 지난번에 옮기다 말았으면 이미 옮긴 것은 그대로 둔다
    if (have.has(item._id)) continue;
    const text = JSON.stringify(item);
    await files.write(item._id, text);
    if ((await files.read(item._id)) !== text) throw new Error(t("대형을 옮기지 못했어요."));
    have.add(item._id);
    moved.push(item);
  }
  await AsyncStorage.removeItem(OLD_SHELF_KEY);
  return moved;
}

/** 첫 버전에서 만든 대형을 한 번 복사해 온다. 원래 것은 지우지 않는다 */
async function copyFirstDocs(rawIndex: string | null, rawDone: string | null, have: Set<string>): Promise<Choreography[]> {
  const todo = oldDocsToCopy(rawIndex, rawDone);
  if (todo.length === 0) return [];
  const copied: Choreography[] = [];
  // 읽을 수 없는 문서는 가져온 것으로 치지 않는다
  const done = doneIds(rawDone);
  for (const old of todo) {
    if (!have.has(old.id)) {
      const item = oldDocToItem(old, await AsyncStorage.getItem(firstDocKey(old.id))) as Choreography | null;
      if (!item) continue;
      await files.write(item._id, JSON.stringify(item));
      have.add(item._id);
      copied.push(item);
    }
    done.push(old.id);
  }
  await AsyncStorage.setItem(FIRST_DONE_KEY, JSON.stringify(done));
  return copied;
}

/* ───────── 대형 하나 ───────── */

/** 이번에 연 대형들: 목록에서 다시 열 때 기다리지 않게 들고 있는다 */
const opened = new Map<string, Choreography>();
const OPENED_MAX = 12;
function remember(item: Choreography) {
  opened.delete(item._id);
  opened.set(item._id, item);
  const [oldest] = opened.keys();
  if (opened.size > OPENED_MAX) opened.delete(oldest);
}

const lines: Lines = new Map();
/** 이 대형을 읽고 고치는 일을 차례로 한다 */
export const inShelf = <T>(id: string, job: () => Promise<T>): Promise<T> =>
  inLine(lines, id, async () => {
    await loadShelf();
    return job();
  });

/** 이미 읽어 둔 대형 (없거나 고치는 중이면 null) */
export const peekItem = (id: string): Choreography | null => (lines.has(id) ? null : (opened.get(id) ?? null));

/** 없으면 null. inShelf 안에서 부른다 */
export async function readItem(id: string): Promise<Choreography | null> {
  const held = opened.get(id);
  if (held) return held;
  const raw = id === INDEX_ID ? null : await files.read(id);
  if (!raw) return null;
  const item = JSON.parse(raw) as Choreography;
  // 앱을 업데이트하면 앱 폴더의 주소가 바뀐다 (iOS)
  return item.localAudioUri ? { ...item, localAudioUri: localAudioFileUri(item.localAudioUri) } : item;
}

/** 읽어서 들고 있는다. 표가 뒤처졌으면(적기 전에 앱이 꺼졌다) 같이 맞춘다 */
export async function openItem(id: string): Promise<Choreography | null> {
  const item = await readItem(id);
  if (!item) return null;
  remember(item);
  const summary = list?.find((s) => s._id === id);
  if (summary?.updatedAt !== item.updatedAt) change(putSummary(list ?? [], summarize(item)));
  return item;
}

/** 새로 만들거나 바꿔 적는다 */
export async function putItem(item: Choreography): Promise<void> {
  await files.write(item._id, JSON.stringify(item));
  remember(item);
  change(putSummary(list ?? [], summarize(item)));
}

export async function dropItem(id: string): Promise<void> {
  await files.drop(id);
  opened.delete(id);
  change((list ?? []).filter((s) => s._id !== id));
}
