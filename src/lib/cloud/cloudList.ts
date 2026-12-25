import { fetchMyTeams, fetchPersonal } from "@/api/choreography";
import { findDoc, parseCloudList, patchDoc, withDoc, withoutDocs, type CloudList, type CloudSummary } from "@/model/cloudList";
import { createSavedStore, useSaved, type SavedStore } from "../storage/savedStore";
import { cloudFiles, isClosed, onDisk } from "./cloudStore";

/**
 * 클라우드 목록. 마지막으로 받은 것을 들고 있어서 화면을 열자마자 보이고, 내가 고친 것은 서버의 답을 기다리지 않고 바뀐다.
 */
const FILE = "list";

/** 사람마다. list 가 null: 아직 한 번도 받지 못했다 */
const stores = new Map<string, SavedStore<{ list: CloudList | null }>>();
function storeOf(userId: string) {
  let store = stores.get(userId);
  if (!store) {
    const files = cloudFiles(userId);
    store = createSavedStore({
      at: {
        read: () => onDisk(userId, FILE, () => files.read(FILE)),
        write: (text) => onDisk(userId, FILE, async () => (isClosed(userId) ? undefined : files.write(FILE, text))),
      },
      read: (raw) => ({ list: parseCloudList(raw) }),
      write: ({ list }) => list,
    });
    stores.set(userId, store);
  }
  return store;
}

/** 목록 (아직 없으면 null). 바뀌면 다시 그린다 */
export const useCloudList = (userId: string): CloudList | null => useSaved(storeOf(userId))?.list ?? null;

/** 목록에 보이던 것 (없거나 아직 읽지 않았으면 null) */
export function peekCloudSummary(userId: string, id: string): CloudSummary | null {
  const list = storeOf(userId).get()?.list;
  return list ? findDoc(list, id) : null;
}

/** 지난번에 받은 목록을 기기에서 읽는다 */
export const loadCloudList = async (userId: string): Promise<CloudList | null> => (await storeOf(userId).load()).list;

function change(userId: string, fix: (list: CloudList) => CloudList) {
  if (isClosed(userId)) return;
  // 기기에 못 적어도 화면의 목록은 바뀌었고, 다음에 서버에서 새로 받는다
  void storeOf(userId)
    .change((now) => {
      const list = now.list && fix(now.list);
      return list === now.list ? now : { list };
    })
    .catch(() => {});
}

/** 새로 만들었거나 복사한 대형을 넣는다 */
export const showInCloudList = (userId: string, doc: CloudSummary) => change(userId, (list) => withDoc(list, doc));
/** 목록에 있는 대형의 보이는 것을 고친다 */
export const patchCloudList = (userId: string, id: string, part: Partial<CloudSummary>) =>
  change(userId, (list) => patchDoc(list, id, part));

/** 몇 번째로 받는 목록인지 */
let turn = 0;
/** 지운 대형 → 이 차례까지 받기 시작한 목록에는 아직 들어 있을 수 있다 */
const gone = new Map<string, number>();
const removals = new Set<Promise<void>>();

/** 서버에서 새로 받는다. 받는 사이 또 받기 시작했으면 그쪽이 새것이라 null */
export async function fetchCloudList(userId: string): Promise<CloudList | null> {
  turn += 1;
  const mine = turn;
  const [personal, { teams, choreographies }] = await Promise.all([fetchPersonal(), fetchMyTeams()]);
  if (mine !== turn || isClosed(userId)) return null;
  for (const [id, last] of gone) if (last < mine) gone.delete(id);
  const list = withoutDocs({ personal, teams, teamDocs: choreographies }, gone);
  await storeOf(userId)
    .change(() => ({ list }))
    .catch(() => {});
  return list;
}

/** 목록에서 먼저 빼고 지운다. 못 지웠으면 되돌려 놓는다 */
export function removeFromCloudList(userId: string, id: string, remove: () => Promise<void>): Promise<void> {
  const list = storeOf(userId).get()?.list;
  const item = list && findDoc(list, id);
  gone.set(id, Infinity);
  change(userId, (now) => withoutDocs(now, gone));
  const job = remove()
    .then(() => void gone.set(id, turn))
    .catch((error) => {
      gone.delete(id);
      if (item) showInCloudList(userId, item);
      throw error;
    })
    .finally(() => removals.delete(job));
  removals.add(job);
  return job;
}

/** 지우던 것이 모두 끝날 때까지 (휴지통을 받기 전에) */
export const removalsDone = async (): Promise<void> => {
  await Promise.allSettled([...removals]);
};

/** 로그아웃 */
export const forgetCloudList = (userId: string) => void stores.delete(userId);
