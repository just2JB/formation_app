import AsyncStorage from "@react-native-async-storage/async-storage";
import { pushBackup } from "@/model/backups";
import { makeId } from "@/model/formationModel";
import { localAudioFileUri } from "./localAudio";
import { createTextStore } from "./textStore";

/** 백업 한 벌의 내용 */
const contents = createTextStore({ folder: ["yeogi-backups"], webKey: "yeogi.local.backup.v1." });

/** 목록에 보이는 것만. 내용은 contents 에 따로 있다 */
export type BackupEntry = {
  id: string;
  kind: "auto" | "manual";
  label: string;
  createdAt: number;
  dancerCount: number;
  formationCount: number;
  audioUri: string | null;
  audioName: string | null;
};

type Source = {
  dancers: unknown[];
  formations: unknown[];
  localAudioUri?: string | null;
  localAudioName?: string | null;
};

const listKey = (choreoId: string) => `yeogi.local.backups.v1.${choreoId}`;

export async function listBackups(choreoId: string): Promise<BackupEntry[]> {
  const raw = await AsyncStorage.getItem(listKey(choreoId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as BackupEntry[]).map((b) => (b.audioUri ? { ...b, audioUri: localAudioFileUri(b.audioUri) } : b));
  } catch {
    return [];
  }
}

async function writeList(choreoId: string, list: BackupEntry[]) {
  await AsyncStorage.setItem(listKey(choreoId), JSON.stringify(list));
}

/** 한 벌 남긴다. 돌려주는 값: 넘쳐서 빠진 자동 백업 */
export async function addBackup(
  choreoId: string,
  kind: BackupEntry["kind"],
  label: string,
  doc: Source,
): Promise<BackupEntry[]> {
  const entry: BackupEntry = {
    id: makeId("backup"),
    kind,
    label,
    createdAt: Date.now(),
    dancerCount: doc.dancers.length,
    formationCount: doc.formations.length,
    audioUri: doc.localAudioUri ?? null,
    audioName: doc.localAudioName ?? null,
  };
  // 내용을 먼저 쓴다: 목록에만 있고 내용이 없는 백업이 생기지 않게
  await contents.write(entry.id, JSON.stringify(doc));
  try {
    const { list, removed } = pushBackup(await listBackups(choreoId), entry) as {
      list: BackupEntry[];
      removed: BackupEntry[];
    };
    await writeList(choreoId, list);
    await dropContents(removed);
    return removed;
  } catch (err) {
    await dropContents([entry]);
    throw err;
  }
}

/** 백업의 내용. 없거나 깨졌으면 null */
export async function readBackup(entry: BackupEntry): Promise<Record<string, unknown> | null> {
  const raw = await contents.read(entry.id);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function removeBackup(choreoId: string, entry: BackupEntry): Promise<void> {
  const list = await listBackups(choreoId);
  await writeList(choreoId, list.filter((b) => b.id !== entry.id));
  await dropContents([entry]);
}

/** 대형을 지울 때: 목록과 내용을 모두 지운다. 돌려주는 값: 지운 백업 */
export async function removeAllBackups(choreoId: string): Promise<BackupEntry[]> {
  const list = await listBackups(choreoId);
  await AsyncStorage.removeItem(listKey(choreoId));
  await dropContents(list);
  return list;
}

async function dropContents(entries: BackupEntry[]) {
  // 목록에서는 이미 빠졌으니, 못 지워도 자리만 조금 차지한다
  await Promise.all(entries.map((b) => contents.drop(b.id).catch(() => {})));
}
