import AsyncStorage from "@react-native-async-storage/async-storage";
import { makeId, pickDoc } from "@/model/formationModel";
import { deleteLocalAudioFile } from "./localAudio";

const STORAGE_KEY = "yeogi.local.choreographies.v1";

export type Preview = {
  w: number;
  h: number;
  dots: { x: number; y: number; c: string | null }[];
};

export type ChoreoSummary = {
  _id: string;
  title: string;
  dancerCount: number;
  formationCount: number;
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
    center?: string | null;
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

function buildPreview(item: Choreography): Preview {
  const w = item.stage?.width || 10;
  const h = item.stage?.depth || 8;
  const first = item.formations?.[0];
  const colorById = new Map(item.dancers.map((d) => [d.id, d.color]));
  const dots = first
    ? Object.entries(first.positions).map(([id, p]) => ({
        x: p.x,
        y: p.y,
        c: colorById.get(id) ?? null,
      }))
    : [];
  return { w, h, dots };
}

async function readAll(): Promise<Choreography[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Choreography[]) : [];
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
    .map((item) => ({
      _id: item._id,
      title: item.title,
      dancerCount: item.dancers.length,
      formationCount: item.formations.length,
      updatedAt: item.updatedAt,
      preview: buildPreview(item),
    }));
}

export async function getChoreography(id: string): Promise<Choreography | null> {
  const items = await readAll();
  return items.find((item) => item._id === id) ?? null;
}

export async function createChoreography(payload: Record<string, unknown>): Promise<Choreography> {
  const items = await readAll();
  const doc = pickDoc(payload) as Omit<Choreography, "_id" | "updatedAt">;
  const created: Choreography = {
    ...doc,
    localAudioUri: null,
    localAudioName: null,
    _id: makeId("local"),
    updatedAt: new Date().toISOString(),
  };
  await writeAll([created, ...items]);
  return created;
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
  if (prev?.localAudioUri && prev.localAudioUri !== nextAudioUri) {
    deleteLocalAudioFile(prev.localAudioUri);
  }

  const nextItem: Choreography = {
    ...doc,
    localAudioUri: nextAudioUri,
    localAudioName: nextAudioName,
    _id: id,
    updatedAt,
  };

  const nextItems = idx === -1 ? [nextItem, ...items] : items.map((item, i) => (i === idx ? nextItem : item));
  await writeAll(nextItems);
  return { updatedAt };
}

export async function deleteChoreography(id: string): Promise<void> {
  const items = await readAll();
  const target = items.find((item) => item._id === id);
  if (target?.localAudioUri) deleteLocalAudioFile(target.localAudioUri);
  await writeAll(items.filter((item) => item._id !== id));
}
