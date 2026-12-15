import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Preview } from "@/api/choreography";
import { makeId } from "@/model/formationModel";

/**
 * 로그인 없이 쓰는 동안 대형은 이 폰에만 저장한다.
 * 목록(요약)은 한 키에, 대형 문서는 대형마다 따로 둔다.
 */
const INDEX_KEY = "yeogi.local.index.v1";
const docKey = (id: string) => `yeogi.local.doc.v1.${id}`;

export type LocalSummary = {
  _id: string;
  title: string;
  dancerCount: number;
  formationCount: number;
  updatedAt: string;
  preview?: Preview;
};

type Dot = { x: number; y: number };
type AnyDoc = {
  title: string;
  stage?: { width?: number; depth?: number };
  dancers?: { id: string; color?: string }[];
  formations?: { positions?: Record<string, Dot> }[];
};

function previewOf(doc: AnyDoc): Preview {
  const w = Number(doc.stage?.width) || 10;
  const h = Number(doc.stage?.depth) || 8;
  const positions = doc.formations?.[0]?.positions ?? {};
  const round = (v: number) => Math.round(v * 100) / 100;
  const dots = (doc.dancers ?? [])
    .map((d) => {
      const p = positions[d.id];
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
      return { x: round(p.x), y: round(p.y), c: d.color ?? null };
    })
    .filter((d): d is { x: number; y: number; c: string | null } => d !== null);
  return { w, h, dots };
}

function summaryOf(id: string, doc: AnyDoc): LocalSummary {
  return {
    _id: id,
    title: doc.title,
    dancerCount: doc.dancers?.length ?? 0,
    formationCount: doc.formations?.length ?? 0,
    updatedAt: new Date().toISOString(),
    preview: previewOf(doc),
  };
}

async function readIndex(): Promise<LocalSummary[]> {
  const raw = await AsyncStorage.getItem(INDEX_KEY);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
/** 목록이 바뀌면 알려 준다 (편집 화면을 나가며 저장한 것이 목록에 바로 보이게) */
export function onLocalChange(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function writeIndex(list: LocalSummary[]) {
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(list));
  listeners.forEach((l) => l());
}

/** 최근에 고친 순 */
export async function listLocal() {
  const list = await readIndex();
  return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getLocal<T = AnyDoc>(id: string): Promise<T | null> {
  const raw = await AsyncStorage.getItem(docKey(id));
  return raw ? (JSON.parse(raw) as T) : null;
}

export async function createLocal(doc: AnyDoc) {
  const id = makeId("local");
  await AsyncStorage.setItem(docKey(id), JSON.stringify(doc));
  await writeIndex([...(await readIndex()), summaryOf(id, doc)]);
  return id;
}

// 저장이 겹치면 목록이 서로 덮어쓰지 않게 한 줄로 세운다
let queue: Promise<unknown> = Promise.resolve();

export function saveLocal(id: string, doc: AnyDoc) {
  const run = queue.then(async () => {
    await AsyncStorage.setItem(docKey(id), JSON.stringify(doc));
    const list = await readIndex();
    const next = list.some((s) => s._id === id)
      ? list.map((s) => (s._id === id ? summaryOf(id, doc) : s))
      : [...list, summaryOf(id, doc)];
    await writeIndex(next);
  });
  queue = run.catch(() => {});
  return run;
}

export async function deleteLocal(id: string) {
  await queue;
  await AsyncStorage.removeItem(docKey(id));
  await writeIndex((await readIndex()).filter((s) => s._id !== id));
}

/** 통째로 복사 */
export async function duplicateLocal(id: string, title: string) {
  const doc = await getLocal(id);
  if (!doc) return null;
  return createLocal({ ...doc, title });
}
