/** 대형 문서의 모양. 계산은 formationModel.js, 서버에 두는 모양도 같다 */

export type XY = { x: number; y: number };

/** 한 사람의 자리. facing: 보는 방향(도) · level: 몸 높이 */
export type Point = XY & { facing?: number; level?: number };
export type Positions = Record<string, Point>;

/** 이동 경로를 휘는 점. 두 번째 점은 있을 때만 */
export type CurveBend = { dx: number; dy: number; dx2?: number; dy2?: number };
export type Curves = Record<string, CurveBend>;

export type Dancer = {
  id: string;
  name: string;
  color: string;
  /** 팀 대형에서 팀원으로 넣은 사람이면 그 팀원 */
  memberId?: string | null;
};

/** 무대에 놓는 표시 (소품 · 자리) */
export type StageMark = XY & {
  id: string;
  shape: string;
  color: string;
  rot?: number;
  size?: number;
};

export type StageSpec = {
  width: number;
  depth: number;
  grid?: number;
  front?: number;
  back?: number;
  left?: number;
  right?: number;
  thrust?: { width: number; depth: number; offset: number } | null;
  marks?: StageMark[];
};

export type Formation = {
  id: string;
  name: string;
  /** 앞 대형에서 옮겨 오는 시간까지 넣은 길이 */
  holdMs: number;
  note?: string;
  centerId?: string | null;
  positions: Positions;
  curves?: Curves;
};

/** 대형 하나의 시간 (formationTimes 가 만든다). arrive: 앞 대형에서 다 옮겨 와 자리에 선 때 */
export type FormationTime = { start: number; arrive: number; end: number };

/** 곡 중간에 템포가 바뀌는 자리 */
export type TempoChange = { atMs: number; bpm: number; offsetMs: number };

/** 구간마다 나눈 박자표 (tempoGrid 가 만든다) */
export type TempoGridSection = { at: number; bpm: number; len: number; offset: number; first: number; base: number };
export type TempoGrid = TempoGridSection[];

/** 편집하는 내용 (기기 대형 · 클라우드 대형이 같다) */
export type ChoreoDoc = {
  title: string;
  /** 클라우드에 올린 음원. 기기 대형은 LinkedAudio */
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

/** 저장한 대형 하나 */
export type StoredChoreo = ChoreoDoc & { _id: string; updatedAt: string };
/** 기기에 저장한 대형 */
export type Choreography = StoredChoreo & Partial<LinkedAudio>;
