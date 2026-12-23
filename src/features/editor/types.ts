import type { CurveBend, Dancer, Point, StageSpec } from "@/components/Stage";
import type { KeptDoc } from "@/lib/cloudChoreo";
import type { TempoChange } from "@/lib/useTempoEditor";

export type EditorMode = "edit" | "play";

export type Formation = {
  id: string;
  name: string;
  holdMs: number;
  note?: string;
  centerId?: string | null;
  positions: Record<string, Point>;
  curves?: Record<string, CurveBend>;
};

/** 편집하는 문서 (기기 대형 · 클라우드 대형이 같다) */
export type Doc = {
  title: string;
  audioAssetId: string | null;
  bpm: number | null;
  beatOffsetMs: number;
  tempoChanges: TempoChange[];
  stage: StageSpec;
  dancers: Dancer[];
  formations: Formation[];
};

/** 기기 대형에 연결한 음원 파일 */
export type LinkedAudio = { localAudioUri: string | null; localAudioName: string | null };
export const NO_AUDIO: LinkedAudio = { localAudioUri: null, localAudioName: null };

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
  doc: Doc;
  audio: LinkedAudio;
  /** 기기 대형이면 null */
  cloud: OpenedCloud | null;
};
