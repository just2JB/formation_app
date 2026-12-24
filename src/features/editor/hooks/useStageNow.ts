import { useCallback, useMemo, useState } from "react";
import { useEvent } from "@/lib/hooks/useEvent";
import { useTicker } from "@/lib/hooks/useTicker";
import { formationLabel, formationTimes, stateAt, totalDurationMs } from "@/model/formationModel";
import { createStageFrames, spotKey, spotOf, stageTrails } from "@/model/stageFrames";
import type { ChoreoDoc } from "@/model/types";
import type { Playback } from "../playback/usePlayback";
import { useStageMotion } from "./useStageMotion";
import type { ViewOptions } from "./useViewOptions";

export type FormationTime = { start: number; arrive: number; end: number };

type Options = {
  doc: ChoreoDoc;
  /** 대형마다의 시간 (formationTimes) */
  times: FormationTime[];
  play: Playback;
  view: ViewOptions;
  editMode: boolean;
};

export type StageNow = ReturnType<typeof useStageNow>;

/**
 * 지금 무대: 고르거나 재생 중인 대형, 보일 자리(frames)와 앞뒤 동선(trails), 다른 대형으로 옮겨 가기.
 * 화면은 대형이 바뀌거나 이동이 시작 · 끝날 때만 다시 그린다. 그 사이는 무대가 frames 를 구독해 점만 옮긴다.
 */
export function useStageNow({ doc, times, play, view, editMode }: Options) {
  const { time, playing, seek, scrub: scrubTo } = play;
  const { formations } = doc;
  const last = formations.length - 1;
  const { motion, jumpFrom, tweenFrom, stopMotion } = useStageMotion();
  const jump = motion?.kind === "jump" ? motion : null;

  /** 재생 위치의 대형 */
  const spotAt = useTicker(time, (t) => spotKey(doc, t, times));
  const live = useMemo(() => spotOf(spotAt), [spotAt]);
  /** 고른 대형. 재생하는 동안은 재생 위치를 따라가, 멈추면 그 대형을 고치게 된다 */
  const [picked, setPicked] = useState(0);
  if (playing && live.index !== picked) setPicked(live.index);

  const editIndex = Math.min(picked, last);
  const { moving } = live;
  const follow = playing || !editMode;
  const index = follow || moving ? live.index : editIndex;
  const formation = formations[index] ?? formations[editIndex];
  /** 한 대형에 멈춰 있다 (이동 중도, 누른 대형으로 옮겨 가는 중도 아니다) */
  const settled = !moving && !jump;

  const frames = useMemo(
    () => createStageFrames({ doc, times, time, index: editIndex, follow, motion }),
    [doc, times, time, editIndex, follow, motion],
  );

  const clamp = (i: number, end = last) => Math.min(Math.max(0, i), end);
  /** 대형을 넣고 빼고 옮긴 뒤 그 대형으로: 다 모인 때로 가야 그 대형 모습이 보인다. next: 방금 바꾼 문서 */
  const goTo = useEvent((target: number, next: ChoreoDoc = doc) => {
    const to = clamp(target, next.formations.length - 1);
    setPicked(to);
    seek(formationTimes(next)[to].arrive);
  });
  /** 대형 고르기 (카드 · 화살표): 동선을 보여 주며 옮겨 간다 */
  const select = useEvent((target: number) => {
    const to = clamp(target);
    if (to === index && settled) return;
    if (playing) stopMotion();
    else {
      // 바로 옆 대형으로 넘어갈 때는 휜 동선을 그대로 따라간다 (뒤로 갈 때는 지금 대형의 것을 거꾸로)
      const along = to === index + 1 ? to : to === index - 1 ? index : null;
      jumpFrom(frames.get().positions, settled && along != null ? (formations[along].curves ?? null) : null);
    }
    setPicked(to);
    seek(times[to].arrive);
  });
  const selectPrevious = useEvent(() => select(index - 1));
  /** 이동 중이면 도착할 대형으로 */
  const selectNext = useEvent(() => select(moving ? index : index + 1));
  /** 재생 위치를 끌어 옮긴다. 재생 중이면 새 위치에서 이어 튼다 */
  const scrub = useEvent((ms: number) => {
    stopMotion();
    scrubTo(ms);
    if (!playing) setPicked(stateAt(doc, ms, times).index);
  });
  /** 다음에 고치는 자리로 부드럽게 옮겨 간다 (고치기 바로 전에 부른다) */
  const animateNext = useEvent(() => {
    if (!playing) tweenFrom(frames.get().positions);
  });
  /** 문서를 통째로 바꿨다 (백업 · 서버의 최신본): 보던 자리에 머문다 */
  const reload = useCallback(
    (next: ChoreoDoc) => {
      stopMotion();
      setPicked((i) => Math.min(i, next.formations.length - 1));
      seek(Math.min(time.get(), totalDurationMs(next)));
    },
    [seek, stopMotion, time],
  );

  return {
    /** 화면에 보이는 대형 (재생 · 이동 중이면 그때의 대형) */
    index,
    formation,
    label: formationLabel(formation, index) as string,
    note: formation.note ?? "",
    count: formations.length,
    /** 고치는 대형 */
    editIndex,
    moving,
    settled,
    /** 다음 대형으로 움직이기 시작하는 때. 이동 중이거나 마지막 대형이면 없음 */
    leaveMs: moving || index === last ? null : times[index].end,
    frames,
    trails: stageTrails({ formations, spot: { ...live, index }, jump, showGhost: view.ghost, showNext: view.next }),
    goTo,
    select,
    selectPrevious,
    selectNext,
    /** 카드 메뉴를 연 대형을 고친다 (재생 위치는 그대로) */
    pick: setPicked,
    scrub,
    animateNext,
    stopMotion,
    reload,
  };
}
