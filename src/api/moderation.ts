import { api } from "./client";

const COMMENT = (id: string, commentId: string) => `/api/choreography/${id}/comments/${commentId}`;
const BLOCKS = "/api/formation-moderation/blocks";

/** 신고한 댓글은 나에게 바로 안 보이고, 운영자가 확인한다 */
export async function reportComment(id: string, commentId: string) {
  await api.post(`${COMMENT(id, commentId)}/report`);
}

/** 이 댓글을 쓴 사람 차단: 그 사람의 댓글이 어느 대형에서도 보이지 않는다 */
export async function blockAuthor(id: string, commentId: string) {
  await api.post(`${COMMENT(id, commentId)}/block`);
}

export type Blocked = { _id: string; name: string };

export async function fetchBlocks() {
  const { data } = await api.get<{ blocks: Blocked[] }>(BLOCKS);
  return data.blocks;
}

export async function unblock(blockId: string) {
  await api.delete(`${BLOCKS}/${blockId}`);
}
