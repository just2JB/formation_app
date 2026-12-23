import type { ChoreoSummary as LocalSummary, Choreography as LocalChoreography } from "@/lib/localChoreo";
import { api } from "./client";

export type CloudSummary = LocalSummary & {
  updatedByName?: string;
  teamId?: string;
  /** 링크로 공유 중이면 그 주소 (내 대형만) */
  shareUrl?: string | null;
};
export type TeamSummary = { _id: string; name: string; teamColor: string | null; canEdit: boolean };
export type TeamMember = { _id: string; username: string };

/** 서버의 대형 하나. 기기 대형과 같은 문서에 버전 · 팀이 더 있다 */
export type CloudChoreography = Omit<LocalChoreography, "localAudioUri" | "localAudioName"> & {
  teamId: string | null;
  version: number;
};

const BASE = "/api/choreography";

export async function fetchMyTeams() {
  const { data } = await api.get<{ teams: TeamSummary[]; choreographies: CloudSummary[] }>(`${BASE}/my-teams`);
  return data;
}

export async function fetchPersonal() {
  const { data } = await api.get<{ choreographies: CloudSummary[] }>(`${BASE}/personal`);
  return data.choreographies;
}

export async function fetchChoreography(id: string) {
  const { data } = await api.get<{ choreography: CloudChoreography; canEdit: boolean }>(`${BASE}/${id}`);
  return data;
}

/** version 이 서버와 다르면 409 (다른 사람이 먼저 저장) */
export async function putChoreography(id: string, doc: object, version: number) {
  const { data } = await api.put<{ version: number; updatedAt: string }>(`${BASE}/${id}`, { ...doc, version });
  return data;
}

/** 내 개인 대형으로 만든다. 음원은 만든 뒤에 붙인다 (서버가 만들 때는 받지 않는다) */
export async function createPersonal(doc: object) {
  const { data } = await api.post<{ choreography: CloudChoreography }>(`${BASE}/personal`, doc);
  return data.choreography;
}

export async function createForTeam(teamId: string, doc: object) {
  const { data } = await api.post<{ choreography: CloudChoreography }>(`${BASE}/team/${teamId}`, doc);
  return data.choreography;
}

export async function fetchTeamMembers(teamId: string) {
  const { data } = await api.get<{ team: { members: TeamMember[] } }>(`${BASE}/team/${teamId}/info`);
  return data.team.members;
}

/** 서버에서 통째로 복사한다 (음원도 한 벌). teamId 가 없으면 내 개인 대형으로 */
export async function copyChoreography(id: string, title: string, teamId?: string) {
  const { data } = await api.post<{ choreography: CloudChoreography }>(`${BASE}/${id}/copy`, { title, teamId });
  return data.choreography;
}

/** 링크로 보기 공유를 켜고 끈다. 켜면 웹에서 여는 주소를 준다 */
export async function shareChoreography(id: string, enabled: boolean) {
  const { data } = await api.put<{ shareUrl: string | null }>(`${BASE}/${id}/share`, { enabled });
  return data.shareUrl;
}

/** 휴지통으로 (서버가 보관 기간 뒤에 지운다) */
export async function trashChoreography(id: string) {
  await api.delete(`${BASE}/${id}`);
}

/* ───────── 휴지통 ───────── */

export type TrashedItem = {
  _id: string;
  title: string;
  formationCount: number;
  deletedAt: string;
  purgeAt: string;
  deletedByName: string;
};
export type Trash = {
  personal: { days: number; items: TrashedItem[] };
  /** 편집할 수 있는 팀만 */
  teams: { _id: string; name: string; teamColor: string | null; days: number; canSetDays: boolean; items: TrashedItem[] }[];
  dayOptions: number[];
};

export async function fetchTrash() {
  const { data } = await api.get<Trash>(`${BASE}/trash`);
  return data;
}

/** 보관 기간을 바꾼다. teamId 가 없으면 내 휴지통. 이미 지운 대형에도 새 기간이 쓰인다 */
export async function setTrashDays(days: number, teamId?: string) {
  await api.put(`${BASE}/trash/days`, { days, teamId });
}

export async function restoreChoreography(id: string) {
  await api.post(`${BASE}/${id}/restore`);
}

export async function purgeChoreography(id: string) {
  await api.delete(`${BASE}/${id}/purge`);
}

/* ───────── 댓글 ───────── */

export type FormationComment = {
  _id: string;
  /** 어느 대형에 남겼는지 (안무 안의 대형 id) */
  formationId: string;
  text: string;
  createdAt: string;
  authorName: string;
  mine: boolean;
  canDelete: boolean;
};

export async function fetchComments(id: string) {
  const { data } = await api.get<{ comments: FormationComment[] }>(`${BASE}/${id}/comments`);
  return data.comments;
}

export async function addComment(id: string, formationId: string, text: string) {
  const { data } = await api.post<{ comment: FormationComment }>(`${BASE}/${id}/comments`, { formationId, text });
  return data.comment;
}

export async function deleteComment(id: string, commentId: string) {
  await api.delete(`${BASE}/${id}/comments/${commentId}`);
}

/* ───────── 백업 ───────── */

export type CloudBackup = {
  _id: string;
  kind: "auto" | "manual";
  label: string;
  createdAt: string;
  createdByName: string;
  dancerCount: number;
  formationCount: number;
};

export async function fetchBackups(id: string) {
  const { data } = await api.get<{ backups: CloudBackup[] }>(`${BASE}/${id}/backups`);
  return data.backups;
}

/** 지금 서버에 저장된 모습을 이름 붙여 보관 */
export async function createBackup(id: string, label: string) {
  await api.post(`${BASE}/${id}/backups`, { label });
}

export async function deleteBackup(id: string, backupId: string) {
  await api.delete(`${BASE}/${id}/backups/${backupId}`);
}

export async function restoreBackup(id: string, backupId: string, version: number) {
  const { data } = await api.post<{ choreography: CloudChoreography }>(`${BASE}/${id}/backups/${backupId}/restore`, {
    version,
  });
  return data.choreography;
}
