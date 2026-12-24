import { inLine, type Lines } from "../storage/inLine";
import { createTextStore } from "../storage/textStore";

/** 클라우드 대형의 기기 사본을 두는 곳. 사람마다 따로: 다른 계정으로 바꿔 로그인해도 섞이지 않는다 */
export const cloudFiles = (userId: string) =>
  createTextStore({ folder: ["yeogi-cloud", userId], webKey: `yeogi.cloud.v1.${userId}.` });

export const keyOf = (userId: string, id: string) => `${userId}/${id}`;

const disk: Lines = new Map();
/** 기기 사본을 읽고 고치는 일을 차례로 한다 (금방 끝난다) */
export const onDisk = <T>(userId: string, id: string, job: () => Promise<T>) => inLine(disk, keyOf(userId, id), job);
/** 적던 것이 모두 끝날 때까지 */
export const diskDone = () => Promise.all(disk.values());

/** 로그아웃한 사람: 가는 중이던 요청이 늦게 끝나도 지운 것을 다시 적지 않는다 */
const closed = new Set<string>();
export const isClosed = (userId: string) => closed.has(userId);
export const closeCloud = (userId: string) => void closed.add(userId);
/** 로그인할 때 */
export const openCloud = (userId: string) => void closed.delete(userId);
