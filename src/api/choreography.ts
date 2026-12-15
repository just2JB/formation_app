import { api } from "./client";

export type Preview = { w: number; h: number; dots: { x: number; y: number; c: string | null }[] };

export type ChoreoSummary = {
  _id: string;
  title: string;
  dancerCount: number;
  formationCount: number;
  updatedAt: string;
  updatedByName: string;
  teamId?: string;
  shareKey?: string | null;
  preview?: Preview;
};

export type TeamSummary = { _id: string; name: string; teamColor: string | null; canEdit: boolean };

export type Choreography = {
  _id: string;
  teamId: string | null;
  personal: boolean;
  title: string;
  stage: unknown;
  dancers: unknown[];
  formations: unknown[];
  audioAssetId: string | null;
  bpm: number | null;
  beatOffsetMs: number;
  tempoChanges: unknown[];
  version: number;
  updatedAt: string;
};

export async function fetchMyTeams() {
  const { data } = await api.get<{ teams: TeamSummary[]; choreographies: ChoreoSummary[] }>(
    "/api/choreography/my-teams",
  );
  return data;
}

export async function fetchPersonal() {
  const { data } = await api.get<{ choreographies: ChoreoSummary[] }>("/api/choreography/personal");
  return data.choreographies;
}

export async function fetchChoreography(id: string) {
  const { data } = await api.get<{ choreography: Choreography; canEdit: boolean }>(`/api/choreography/${id}`);
  return data;
}

/** version 이 서버와 다르면 409 (다른 사람이 먼저 저장) */
export async function saveChoreography(id: string, payload: Record<string, unknown> & { version: number }) {
  const { data } = await api.put<{ version: number; updatedAt: string }>(`/api/choreography/${id}`, payload);
  return data;
}

export async function createPersonal(payload: Record<string, unknown>) {
  const { data } = await api.post<{ choreography: Choreography }>("/api/choreography/personal", payload);
  return data.choreography;
}

export async function createTeamChoreography(teamId: string, payload: Record<string, unknown>) {
  const { data } = await api.post<{ choreography: Choreography }>(`/api/choreography/team/${teamId}`, payload);
  return data.choreography;
}

/** 휴지통으로 (서버가 보관 기간 뒤에 지운다) */
export async function deleteChoreography(id: string) {
  await api.delete(`/api/choreography/${id}`);
}

/** 지금 서버에 저장된 모습을 이름 붙여 보관 */
export async function createBackup(id: string, label: string) {
  const { data } = await api.post(`/api/choreography/${id}/backups`, { label });
  return data.backup;
}

/** 재생용 음원 주소 (1시간 유효) */
export async function fetchAudioUrl(assetId: string) {
  const { data } = await api.get<{ url: string }>(`/api/assets/${assetId}/url`);
  return data.url;
}

type TeamMember = { _id: string; username?: string; Identification?: string; email?: string };

/** 팀원 이름으로 새 대형 인원을 채운다 (웹과 같게) */
export async function fetchTeamPeople(teamId: string) {
  const { data } = await api.get<{ team?: { members?: TeamMember[] } }>(`/api/team/${teamId}`);
  const members = Array.isArray(data?.team?.members) ? data.team!.members! : [];
  return members.map((m) => ({
    name: m.username || m.Identification || m.email || "이름 없음",
    memberId: String(m._id),
  }));
}
