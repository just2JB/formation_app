import type { ChoreoSummary as LocalSummary, Choreography as LocalChoreography } from "@/lib/localChoreo";
import { api } from "./client";

export type CloudSummary = LocalSummary & { updatedByName?: string; teamId?: string };
export type TeamSummary = { _id: string; name: string; teamColor: string | null; canEdit: boolean };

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

/** 서버에서 통째로 복사해 내 개인 대형으로 (음원도 한 벌) */
export async function copyToPersonal(id: string, title: string) {
  const { data } = await api.post<{ choreography: CloudChoreography }>(`${BASE}/${id}/copy`, { title });
  return data.choreography;
}

/** 휴지통으로 (서버가 보관 기간 뒤에 지운다) */
export async function trashChoreography(id: string) {
  await api.delete(`${BASE}/${id}`);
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
