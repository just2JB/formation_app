import type { KeptDoc } from "@/lib/cloud/cloudChoreo";
import type { ChoreoDoc, LinkedAudio } from "@/model/types";

export type EditorMode = "edit" | "play";

/** 메모 버튼 (메모가 있으면 빨간 점). 보기만 하는 사람에게는 메모가 있을 때만 있다 */
export type MemoButton = { filled: boolean; onOpen: () => void } | null;

export type OpenedCloud = Pick<KeptDoc, "version" | "canEdit" | "edited"> & {
  /** 연 사람. 편집하는 사이 로그인이 풀려도, 고친 것은 이 사람의 것으로 남긴다 */
  owner: string;
  /** 팀 대형이면 그 팀. 기기 사본만 봤으면 서버와 맞춘 뒤에 안다 */
  teamId: string | null;
  /** 방금 서버에서 받은 것인지 */
  fresh: boolean;
};

/** 다 열린 대형. 편집기는 이것을 받아 바로 그린다 */
export type OpenedDoc = {
  doc: ChoreoDoc;
  audio: LinkedAudio;
  /** 기기 대형이면 null */
  cloud: OpenedCloud | null;
};

export type BackupItem = {
  id: string;
  kind: "auto" | "manual";
  label: string;
  createdAt: number;
  dancerCount: number;
  formationCount: number;
  /** 남긴 사람 (여럿이 쓰는 클라우드 대형) */
  by?: string;
};

/** 백업을 두는 곳: 기기(localChoreo) 또는 클라우드(useCloudDoc) */
export type BackupSource<T extends BackupItem = BackupItem> = {
  list: () => Promise<T[]>;
  /** 지금 저장된 모습을 이름 붙여 남긴다 */
  save: (label: string) => Promise<void>;
  remove: (item: T) => Promise<void>;
  /** 그때로 되돌리고 화면까지 바꾼다 */
  restore: (item: T) => Promise<void>;
};
