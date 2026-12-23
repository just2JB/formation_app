import Ionicons from "@expo/vector-icons/Ionicons";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import Svg, { Circle, Polygon, Rect } from "react-native-svg";
import { useTimelineWheel } from "@/lib/pointerInput";
import { colors, radius } from "@/lib/theme";
import { useBoxSize } from "@/lib/useBoxSize";
import { useTicker } from "@/lib/useTicker";
import type { LoopRange } from "@/model/loop";
import type { Ticker } from "@/model/ticker";
import {
  MIN_HOLD_MS,
  formationLabel,
  formationTimes,
  formatTime,
  gridCount,
  gridIndexAt,
  gridTime,
  moveFormation,
  stageFloor,
} from "@/model/formationModel";
import type { Dancer, Point, StageSpec } from "./Stage";

export const PX_PER_MS = 0.04; // 1초 = 40px (웹과 동일)
const ZOOM_MIN = 0.008;
const ZOOM_MAX = 0.24;
const ZOOM_STEP = 1.4;
const CARD_GAP = 4;
const RESIZE_STEP_MS = 50;
const LONG_PRESS_MS = 420;
const TICK_STEPS_SEC = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];

const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

type FormationItem = {
  id: string;
  name: string;
  holdMs: number;
  note?: string;
  positions: Record<string, Point>;
};

type TempoMark = { atMs: number; bpm: number };
type BeatSection = { at: number; bpm: number; len: number; offset: number; first: number; base: number };
type StageFloorData = {
  viewBox: string;
  outline: string;
  front?: { x: number; y: number; w: number; h: number } | null;
};

type ReorderState = {
  from: number;
  to: number;
  dx: number;
};

type Props = {
  stage: StageSpec;
  dancers: Dancer[];
  formations: FormationItem[];
  times: { start: number; arrive: number; end: number }[];
  endMs: number;
  /** 재생 위치. 타임라인을 다시 그리지 않고 스크롤만 옮기도록 직접 구독한다 */
  time: Ticker;
  playing?: boolean;
  selectedIndex: number;
  canEdit: boolean;
  loop?: LoopRange;
  tempoMarks?: TempoMark[];
  beatGrid?: BeatSection[] | null;
  onSeek: (ms: number) => void;
  onSelect: (index: number) => void;
  /** 대형 추가 버튼 (누른 버튼 자리: 화면 기준) */
  onAdd?: (anchor: { left: number; top: number; width: number }) => void;
  /** 대형을 더 넣을 수 없다 */
  addDisabled?: boolean;
  /** 카드를 꾹 눌렀다 떼면. x · y: 뗀 자리 (화면 기준) */
  onCardMenu?: (index: number, x: number, y: number) => void;
  /** 카드 꾹 눌러 드래그로 순서 변경 */
  onReorder?: (from: number, to: number) => void;
  /** 카드 오른쪽 끝 손잡이 드래그로 머무는 시간(holdMs) 조절 */
  onHoldPreviewStart?: () => void;
  onHoldPreview?: (index: number, holdMs: number) => void;
  onHoldPreviewEnd?: () => void;
};

const FormationThumb = memo(function FormationThumb({
  floor,
  dotR,
  dancers,
  positions,
}: {
  floor: StageFloorData;
  dotR: number;
  dancers: Dancer[];
  positions: Record<string, Point>;
}) {
  return (
    <Svg width="100%" height={52} viewBox={floor.viewBox} preserveAspectRatio="xMidYMid meet">
      {floor.front ? (
        <Rect x={floor.front.x} y={floor.front.y} width={floor.front.w} height={floor.front.h} fill={colors.floor} />
      ) : null}
      <Polygon points={floor.outline} fill={colors.stage} stroke="rgba(255,255,255,0.22)" strokeWidth={0.14} />
      {dancers.map((d) => {
        const p = positions[d.id];
        if (!p) return null;
        return <Circle key={d.id} cx={p.x} cy={p.y} r={dotR} fill={d.color} />;
      })}
    </Svg>
  );
});

const ResizeHandle = memo(function ResizeHandle({
  index,
  holdMs,
  pxPerMs,
  onStart,
  onMove,
  onEnd,
}: {
  index: number;
  holdMs: number;
  pxPerMs: number;
  onStart: (index: number, holdMs: number) => void;
  onMove: (index: number, nextHoldMs: number) => void;
  onEnd: () => void;
}) {
  const [active, setActive] = useState(false);
  const metaRef = useRef({ index, holdMs, pxPerMs, startHold: holdMs, onStart, onMove, onEnd });
  metaRef.current.index = index;
  metaRef.current.holdMs = holdMs;
  metaRef.current.pxPerMs = pxPerMs;
  metaRef.current.onStart = onStart;
  metaRef.current.onMove = onMove;
  metaRef.current.onEnd = onEnd;

  // 한 번만 만든다 (useRef(PanResponder.create(...)) 는 그릴 때마다 새로 만들고 버린다: 재생 중 매 프레임)
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const m = metaRef.current;
        m.startHold = Number(m.holdMs) || MIN_HOLD_MS;
        setActive(true);
        m.onStart(m.index, m.startHold);
      },
      onPanResponderMove: (_e, g) => {
        const m = metaRef.current;
        const raw = m.startHold + g.dx / m.pxPerMs;
        const snapped = Math.max(MIN_HOLD_MS, Math.round(raw / RESIZE_STEP_MS) * RESIZE_STEP_MS);
        m.onMove(m.index, snapped);
      },
      onPanResponderRelease: () => {
        setActive(false);
        metaRef.current.onEnd();
      },
      onPanResponderTerminate: () => {
        setActive(false);
        metaRef.current.onEnd();
      },
    }),
  );

  return (
    <View style={styles.resizeHandle} {...pan.panHandlers}>
      <View style={[styles.resizeGrip, active && styles.resizeGripActive]} />
    </View>
  );
});

const TimelineCard = memo(function TimelineCard({
  formation,
  index,
  shownIndex,
  left,
  width,
  active,
  dragging,
  resizing,
  reorderBadge,
  canEdit,
  canResize,
  pxPerMs,
  floor,
  dotR,
  dancers,
  onSelect,
  onArmReorder,
  onResizeStart,
  onResizeMove,
  onResizeEnd,
}: {
  formation: FormationItem;
  index: number;
  shownIndex: number;
  left: number;
  width: number;
  active: boolean;
  dragging: boolean;
  resizing: boolean;
  reorderBadge: string | null;
  canEdit: boolean;
  canResize: boolean;
  pxPerMs: number;
  floor: StageFloorData;
  dotR: number;
  dancers: Dancer[];
  onSelect: (index: number) => void;
  onArmReorder: (index: number) => void;
  onResizeStart: (index: number, holdMs: number) => void;
  onResizeMove: (index: number, nextHoldMs: number) => void;
  onResizeEnd: () => void;
}) {
  const alt = index % 2 === 1;
  return (
    <Pressable
      onPress={() => onSelect(index)}
      onLongPress={() => canEdit && onArmReorder(index)}
      delayLongPress={LONG_PRESS_MS}
      style={[
        styles.card,
        alt && styles.cardAlt,
        active && styles.cardActive,
        dragging && styles.cardDragging,
        { left, width },
      ]}
    >
      {width >= 56 ? (
        <FormationThumb floor={floor} dotR={dotR} dancers={dancers} positions={formation.positions} />
      ) : (
        <View style={{ flex: 1 }} />
      )}
      <View style={styles.cardFoot}>
        <View style={[styles.cardNum, active && styles.cardNumActive]}>
          <Text style={[styles.cardNumText, active && styles.cardNumTextActive]}>{shownIndex + 1}</Text>
        </View>
        {width >= 64 ? (
          <Text style={styles.cardName} numberOfLines={1}>
            {formationLabel(formation, index)}
          </Text>
        ) : null}
      </View>

      {reorderBadge ? (
        <View style={styles.reorderBadge} pointerEvents="none">
          <Text style={styles.reorderBadgeText}>{reorderBadge}</Text>
        </View>
      ) : null}

      {resizing ? (
        <View style={styles.resizeBadge} pointerEvents="none">
          <Text style={styles.resizeBadgeText}>{(formation.holdMs / 1000).toFixed(2)}s</Text>
        </View>
      ) : null}

      {formation.note ? <View style={styles.memoDot} /> : null}

      {canResize ? (
        <ResizeHandle
          index={index}
          holdMs={formation.holdMs}
          pxPerMs={pxPerMs}
          onStart={onResizeStart}
          onMove={onResizeMove}
          onEnd={onResizeEnd}
        />
      ) : null}
    </Pressable>
  );
});

const TimelineRuler = memo(function TimelineRuler({
  endMs,
  lastEndMs,
  pxPerMs,
  loop,
  tempoMarks,
  beatGrid,
}: {
  endMs: number;
  lastEndMs: number;
  pxPerMs: number;
  loop?: LoopRange;
  tempoMarks: TempoMark[];
  beatGrid?: BeatSection[] | null;
}) {
  // 웹 FormationTimeline.jsx 동적 눈금 간격 그대로 (확대/축소에 맞춰 자동 조절)
  const ticks = useMemo(() => {
    const pxPerSec = 1000 * pxPerMs;
    const minorSec = TICK_STEPS_SEC.find((s) => s * pxPerSec >= 8) ?? 60;
    const labelSec =
      TICK_STEPS_SEC.find((s) => s * pxPerSec >= 56 && Number.isInteger(Math.round((s / minorSec) * 1e6) / 1e6)) ??
      300;
    const labelMs = Math.round(labelSec * 1000);
    const maxMs = Math.max(endMs, lastEndMs, 1000);
    const count = Math.floor(maxMs / (minorSec * 1000));
    const result: { ms: number; major: boolean; label: string }[] = [];
    for (let i = 0; i <= count; i += 1) {
      const ms = Math.round(i * minorSec * 1000);
      const major = ms % labelMs === 0;
      result.push({ ms, major, label: major ? formatTime(ms).replace(/\.0$/, "") : "" });
    }
    return result;
  }, [endMs, lastEndMs, pxPerMs]);

  // 웹 FormationTimeline.jsx beatTicks 그대로: 1박 길게, 5박 짧게
  const beatTicks = useMemo(() => {
    if (!beatGrid || beatGrid.length === 0) return [];
    const maxMs = Math.max(endMs, lastEndMs);
    const minGap = 6;
    const minLen = Math.min(...beatGrid.map((s) => s.len));
    const showFive = 4 * minLen * pxPerMs >= minGap;
    const showOne = 8 * minLen * pxPerMs >= minGap;
    if (!showOne && !showFive) return [];
    const out: { key: number; left: number; one: boolean }[] = [];
    let i = Math.max(0, gridIndexAt(0, beatGrid));
    for (let guard = 0; guard < 12000; guard += 1, i += 1) {
      const ms = gridTime(i, beatGrid);
      if (ms > maxMs) break;
      if (ms < 0) continue;
      const { beat } = gridCount(i, beatGrid) as { beat: number };
      if (beat !== 1 && beat !== 5) continue;
      if (beat === 5 ? !showFive : !showOne) continue;
      out.push({ key: i, left: ms * pxPerMs, one: beat === 1 });
    }
    return out;
  }, [beatGrid, endMs, lastEndMs, pxPerMs]);

  const hasLoopBand = Boolean(loop && (loop.start != null || loop.end != null));

  return (
    <View style={styles.ruler}>
      {hasLoopBand && loop ? (
        <View
          style={[
            styles.loopBand,
            loop.on && styles.loopBandOn,
            {
              left: (loop.start ?? loop.end ?? 0) * pxPerMs,
              width:
                loop.start != null && loop.end != null
                  ? Math.max(3, (loop.end - loop.start) * pxPerMs)
                  : 3,
            },
          ]}
        />
      ) : null}

      {ticks.map((tk) => (
        <View key={tk.ms} style={[styles.tick, tk.major && styles.tickMajor, { left: tk.ms * pxPerMs }]}>
          {tk.major ? <Text style={styles.tickText} numberOfLines={1}>{tk.label}</Text> : null}
        </View>
      ))}

      {beatTicks.map((bt) => (
        <View key={`b${bt.key}`} style={[styles.beatTick, bt.one && styles.beatTickOne, { left: bt.left }]} />
      ))}

      {tempoMarks.map((tm) => (
        <View key={tm.atMs} style={[styles.tempoFlag, { left: tm.atMs * pxPerMs }]}>
          <Text style={styles.tempoText}>{tm.bpm}</Text>
        </View>
      ))}
    </View>
  );
});

/**
 * 웹 FormationTimeline.jsx + 05-timeline.css 이식:
 * - 카드 우측 손잡이 드래그: 머무는 시간(holdMs) 50ms 단위 조절
 * - 카드 꾹 눌러 드래그: 순서 변경 (놓으면 이동, 제자리에 떼면 메뉴)
 * - 두 손가락 핀치 / 우측 ± 버튼: 타임라인 확대·축소 (동적 눈금 간격)
 * - 썸네일/카드/눈금은 React.memo 분리 + scrollTo 32ms 쓰로틀 (Expo Go 렉 방지)
 */
export const Timeline = memo(function Timeline({
  stage,
  dancers,
  formations,
  times,
  endMs,
  time,
  playing = false,
  selectedIndex,
  canEdit,
  loop,
  tempoMarks = [],
  beatGrid = null,
  onSeek,
  onSelect,
  onAdd,
  addDisabled = false,
  onCardMenu,
  onReorder,
  onHoldPreviewStart,
  onHoldPreview,
  onHoldPreviewEnd,
}: Props) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const { size, box } = useBoxSize();
  const viewW = size.w;
  const [pxPerMs, setPxPerMs] = useState(PX_PER_MS);
  const [reorder, setReorder] = useState<ReorderState | null>(null);
  const [resizingIndex, setResizingIndex] = useState<number | null>(null);

  const halfW = Math.round(viewW / 2);
  const draggingScrollRef = useRef(false);
  const scrollXRef = useRef(0);
  const programmaticXRef = useRef<number | null>(null);
  const lastScrollXRef = useRef(-999);
  const lastScrollAtRef = useRef(0);
  const pinchRef = useRef<{ dist: number; startZoom: number } | null>(null);
  const reorderRef = useRef<{ from: number; dragged: boolean; to: number } | null>(null);

  const addRef = useRef<ComponentRef<typeof View>>(null);
  useTimelineWheel(scrollRef, {
    zoomBy: (factor) => setPxPerMs((z) => clampZoom(z * factor)),
    scrollTo: (x) => onSeek(Math.min(endMs, Math.max(0, x / pxPerMs))),
  });

  const contentWidth = Math.max(endMs, 1000) * pxPerMs;
  const lastEndMs = times[times.length - 1]?.end ?? 0;
  const floor = useMemo(() => stageFloor(stage) as StageFloorData, [stage]);
  const dotR = Math.max(stage.width, stage.depth) * 0.04;

  const stateRef = useRef({
    times,
    pxPerMs,
    onReorder,
    onCardMenu,
    onHoldPreviewStart,
    onHoldPreview,
    onHoldPreviewEnd,
  });
  stateRef.current = {
    times,
    pxPerMs,
    onReorder,
    onCardMenu,
    onHoldPreviewStart,
    onHoldPreview,
    onHoldPreviewEnd,
  };

  // 재생 위치가 바깥(재생·선택·줌 변경)에서 바뀌면 스크롤 위치를 가운데 선에 맞춤
  useEffect(() => {
    if (reorder || resizingIndex != null || viewW <= 0) return undefined;
    const sync = () => {
      if (draggingScrollRef.current) return;
      const targetX = Math.max(0, time.get() * pxPerMs);
      if (Math.abs(targetX - lastScrollXRef.current) < 2) return;
      const now = Date.now();
      if (playing && now - lastScrollAtRef.current < 32) return;
      lastScrollXRef.current = targetX;
      lastScrollAtRef.current = now;
      scrollXRef.current = targetX;
      programmaticXRef.current = targetX;
      scrollRef.current?.scrollTo({ x: targetX, animated: false });
    };
    sync();
    return time.subscribe(sync);
  }, [time, viewW, pxPerMs, playing, reorder, resizingIndex]);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    scrollXRef.current = x;
    if (!draggingScrollRef.current) {
      if (programmaticXRef.current != null && Math.abs(x - programmaticXRef.current) <= 3) {
        programmaticXRef.current = null;
        return;
      }
      return;
    }
    lastScrollXRef.current = x;
    const nextMs = Math.min(endMs, Math.max(0, x / pxPerMs));
    onSeek(nextMs);
  };

  // 두 손가락 핀치 줌
  const handleTouchStart = (e: GestureResponderEvent) => {
    const touches = e.nativeEvent.touches;
    if (touches && touches.length === 2) {
      const dist = Math.max(10, Math.abs(touches[0].pageX - touches[1].pageX));
      pinchRef.current = { dist, startZoom: pxPerMs };
    }
  };
  const handleTouchMove = (e: GestureResponderEvent) => {
    const touches = e.nativeEvent.touches;
    if (pinchRef.current && touches && touches.length === 2) {
      const dist = Math.max(10, Math.abs(touches[0].pageX - touches[1].pageX));
      setPxPerMs(clampZoom((pinchRef.current.startZoom * dist) / pinchRef.current.dist));
    }
  };
  const handleTouchEnd = (e: GestureResponderEvent) => {
    const touches = e.nativeEvent.touches;
    if (!touches || touches.length < 2) pinchRef.current = null;
  };

  // 카드 꾹 누르기 → 드래그 순서 변경 / 제자리 떼기 → 카드 메뉴
  const armReorder = useCallback((index: number) => {
    reorderRef.current = { from: index, to: index, dragged: false };
    setReorder({ from: index, to: index, dx: 0 });
  }, []);

  const dropIndexForDx = (from: number, dx: number) => {
    const { times: curTimes, pxPerMs: z } = stateRef.current;
    const tFrom = curTimes[from];
    if (!tFrom) return from;
    const draggedCenter = ((tFrom.start + tFrom.end) / 2) * z + dx;
    let to = 0;
    for (let i = 0; i < curTimes.length; i += 1) {
      if (i === from) continue;
      const center = ((curTimes[i].start + curTimes[i].end) / 2) * z;
      if (draggedCenter > center) to += 1;
    }
    return to;
  };

  // 한 번만 만든다 (useRef(PanResponder.create(...)) 는 그릴 때마다 새로 만들고 버린다: 재생 중 매 프레임)
  const [reorderPan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: () => Boolean(reorderRef.current),
      onMoveShouldSetPanResponderCapture: () => Boolean(reorderRef.current),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => {
        const r = reorderRef.current;
        if (!r) return;
        if (Math.abs(g.dx) > 8) r.dragged = true;
        const to = dropIndexForDx(r.from, g.dx);
        r.to = to;
        setReorder({ from: r.from, to, dx: g.dx });
      },
      onPanResponderRelease: (e) => {
        const r = reorderRef.current;
        reorderRef.current = null;
        setReorder(null);
        if (!r) return;
        if (r.dragged) {
          if (r.to !== r.from) stateRef.current.onReorder?.(r.from, r.to);
        } else {
          stateRef.current.onCardMenu?.(r.from, e.nativeEvent.pageX, e.nativeEvent.pageY);
        }
      },
      onPanResponderTerminate: () => {
        reorderRef.current = null;
        setReorder(null);
      },
    }),
  );

  // 길게 눌렀다가 움직이지 않고 바로 뗐을 때(onMove가 안 불린 경우) 메뉴 열기
  const handleTrackTouchEnd = (e: GestureResponderEvent) => {
    const r = reorderRef.current;
    if (r && !r.dragged) {
      reorderRef.current = null;
      setReorder(null);
      stateRef.current.onCardMenu?.(r.from, e.nativeEvent.pageX, e.nativeEvent.pageY);
    }
  };

  const handleResizeStart = useCallback((index: number) => {
    setResizingIndex(index);
    stateRef.current.onHoldPreviewStart?.();
  }, []);
  const handleResizeMove = useCallback((index: number, nextHoldMs: number) => {
    stateRef.current.onHoldPreview?.(index, nextHoldMs);
  }, []);
  const handleResizeEnd = useCallback(() => {
    setResizingIndex(null);
    stateRef.current.onHoldPreviewEnd?.();
  }, []);

  // 순서 변경 중 미리보기 배치 계산 (웹 FormationTimeline.jsx preview 그대로)
  const reorderPreview = useMemo(() => {
    if (!reorder) return null;
    const moved = moveFormation({ stage, dancers, formations }, reorder.from, reorder.to) as {
      formations: FormationItem[];
    };
    const previewTimes = formationTimes(moved) as { start: number; arrive: number; end: number }[];
    const byId = new Map(moved.formations.map((f, i) => [f.id, { index: i, time: previewTimes[i] }]));
    return { byId, slot: byId.get(formations[reorder.from]?.id) ?? null };
  }, [reorder, stage, dancers, formations]);

  const trackTotalW = Math.max(contentWidth, lastEndMs * pxPerMs + (canEdit ? 76 : 0));
  const atEnd = useTicker(time, (t) => t >= lastEndMs - 1) || times.length === 0;
  const scrollLocked = Boolean(reorder) || resizingIndex != null;

  return (
    <View
      {...box}
      style={styles.wrap}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={(e) => {
        handleTouchEnd(e);
        handleTrackTouchEnd(e);
      }}
      onTouchCancel={handleTouchEnd}
      {...reorderPan.panHandlers}
    >
      <ScrollView
        ref={scrollRef}
        horizontal
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!scrollLocked}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScrollBeginDrag={() => {
          draggingScrollRef.current = true;
        }}
        onScrollEndDrag={() => {
          draggingScrollRef.current = false;
        }}
        // 손을 뗀 뒤 미끄러지는 동안에도 재생 위치가 따라간다 (웹 handleScroll)
        onMomentumScrollBegin={() => {
          draggingScrollRef.current = true;
        }}
        onMomentumScrollEnd={() => {
          draggingScrollRef.current = false;
        }}
        onScroll={handleScroll}
        contentContainerStyle={{ paddingHorizontal: halfW }}
      >
        <View style={{ width: Math.max(trackTotalW, 120) }}>
          <TimelineRuler
            endMs={endMs}
            lastEndMs={lastEndMs}
            pxPerMs={pxPerMs}
            loop={loop}
            tempoMarks={tempoMarks}
            beatGrid={beatGrid}
          />

          {/* 대형 썸네일 카드 트랙 (92px) */}
          <View style={styles.track}>
            {reorderPreview?.slot ? (
              <View
                style={[
                  styles.dropSlot,
                  {
                    left: reorderPreview.slot.time.start * pxPerMs,
                    width: Math.max(20, (reorderPreview.slot.time.end - reorderPreview.slot.time.start) * pxPerMs - CARD_GAP),
                  },
                ]}
              />
            ) : null}

            {formations.map((f, i) => {
              const placed = reorderPreview ? reorderPreview.byId.get(f.id) : null;
              const t = placed ? placed.time : times[i];
              if (!t) return null;
              const shownIndex = placed ? placed.index : i;
              const dragging = reorder?.from === i;
              const rawWidth = (t.end - t.start) * pxPerMs;
              const gap = rawWidth > CARD_GAP * 3 ? CARD_GAP : 0;
              const left =
                (dragging && times[i] ? times[i].start * pxPerMs + (reorder?.dx ?? 0) : t.start * pxPerMs) + gap / 2;
              const width = Math.max(24, rawWidth - gap);
              const badge = dragging
                ? reorder!.to === reorder!.from
                  ? "그대로"
                  : `→ ${reorder!.to + 1}번째`
                : null;
              return (
                <TimelineCard
                  key={f.id}
                  formation={f}
                  index={i}
                  shownIndex={shownIndex}
                  left={left}
                  width={width}
                  active={i === selectedIndex}
                  dragging={dragging}
                  resizing={resizingIndex === i}
                  reorderBadge={badge}
                  canEdit={canEdit}
                  canResize={canEdit && !reorder && Boolean(onHoldPreview)}
                  pxPerMs={pxPerMs}
                  floor={floor}
                  dotR={dotR}
                  dancers={dancers}
                  onSelect={onSelect}
                  onArmReorder={armReorder}
                  onResizeStart={handleResizeStart}
                  onResizeMove={handleResizeMove}
                  onResizeEnd={handleResizeEnd}
                />
              );
            })}

            {canEdit && onAdd ? (
              <Pressable
                ref={addRef}
                style={({ pressed }) => [
                  styles.addCard,
                  { left: lastEndMs * pxPerMs + 8 },
                  pressed && { backgroundColor: colors.surface2 },
                  addDisabled && { opacity: 0.4 },
                ]}
                disabled={addDisabled}
                onPress={() => addRef.current?.measure((_x, _y, width, _h, left, top) => onAdd({ left, top, width }))}
                accessibilityRole="button"
                accessibilityLabel="대형 추가 (복제 · 프리셋)"
              >
                <Ionicons name="add" size={22} color={colors.textSub} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </ScrollView>

      {/* 가운데 고정 재생선 (playhead) */}
      <View pointerEvents="none" style={[styles.playhead, { left: halfW - 1 }]} />

      {/* 우측 타임라인 줌(−/+) + 마지막 대형 끝으로 (웹 .fmTlZoom 확장) */}
      <View style={styles.tlZoomWrap} pointerEvents="box-none">
        <Pressable
          style={[styles.tlZoomBtn, pxPerMs <= ZOOM_MIN + 1e-4 && { opacity: 0.3 }]}
          disabled={pxPerMs <= ZOOM_MIN + 1e-4}
          onPress={() => setPxPerMs((z) => clampZoom(z / ZOOM_STEP))}
        >
          <Ionicons name="remove" size={13} color={colors.text} />
        </Pressable>
        <Pressable
          style={[styles.tlZoomBtn, pxPerMs >= ZOOM_MAX - 1e-4 && { opacity: 0.3 }]}
          disabled={pxPerMs >= ZOOM_MAX - 1e-4}
          onPress={() => setPxPerMs((z) => clampZoom(z * ZOOM_STEP))}
        >
          <Ionicons name="add" size={13} color={colors.text} />
        </Pressable>
        <Pressable
          style={[styles.tlZoomBtn, atEnd && { opacity: 0.3 }]}
          disabled={atEnd}
          onPress={() => onSeek(lastEndMs)}
        >
          <Ionicons name="play-skip-forward" size={13} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    position: "relative",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.surface2,
    backgroundColor: colors.bg,
  },
  ruler: { position: "relative", height: 24, marginBottom: 2 },
  tick: {
    position: "absolute",
    bottom: 0,
    width: 1,
    height: 4,
    backgroundColor: "rgba(236,236,238,0.18)",
  },
  tickMajor: { height: 7, backgroundColor: "rgba(236,236,238,0.35)" },
  // 너비를 정해 둔다: 안드로이드는 1px 눈금 칸 너비에 맞춰 글자를 접어 버린다
  tickText: {
    position: "absolute",
    left: 4,
    bottom: 8,
    width: 48,
    maxWidth: 48, // 웹 빌드: 한 줄 글자는 너비가 부모(1px)를 못 넘게 잡혀서 풀어 준다
    color: colors.textSub,
    fontSize: 10,
    fontVariant: ["tabular-nums"],
  },
  beatTick: {
    position: "absolute",
    bottom: 0,
    width: 1,
    height: 5,
    backgroundColor: "rgba(22,163,74,0.45)",
  },
  beatTickOne: {
    height: 11,
    width: 1.5,
    backgroundColor: colors.ok,
  },
  loopBand: {
    position: "absolute",
    top: 2,
    bottom: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: "rgba(56,189,248,0.55)",
    backgroundColor: "rgba(56,189,248,0.12)",
    borderRadius: 3,
  },
  loopBandOn: {
    borderColor: colors.loop,
    backgroundColor: "rgba(56,189,248,0.28)",
  },
  tempoFlag: {
    position: "absolute",
    top: 2,
    borderLeftWidth: 2,
    borderColor: colors.tempo,
    backgroundColor: "rgba(167,139,250,0.22)",
    paddingHorizontal: 4,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  tempoText: { color: colors.text, fontSize: 9, fontWeight: "700", fontVariant: ["tabular-nums"] },
  track: { position: "relative", height: 92, marginBottom: 8 },
  dropSlot: {
    position: "absolute",
    top: 0,
    height: 92,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.text,
    backgroundColor: "rgba(242,242,243,0.06)",
  },
  card: {
    position: "absolute",
    top: 0,
    height: 92,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 5,
    paddingRight: 10,
    justifyContent: "space-between",
    overflow: "hidden",
  },
  cardAlt: { backgroundColor: colors.surface2 },
  cardActive: { borderColor: colors.text, borderWidth: 1.5 },
  cardDragging: {
    zIndex: 20,
    borderColor: colors.text,
    borderWidth: 2,
    transform: [{ translateY: -6 }, { scale: 1.04 }],
    opacity: 0.94,
  },
  cardFoot: { flexDirection: "row", alignItems: "center", gap: 5 },
  cardNum: {
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  cardNumActive: { backgroundColor: colors.text },
  cardNumText: { color: colors.textSub, fontSize: 10, fontWeight: "700", fontVariant: ["tabular-nums"] },
  cardNumTextActive: { color: colors.bg },
  cardName: { color: colors.text, fontSize: 11, fontWeight: "600", flex: 1 },
  memoDot: {
    position: "absolute",
    top: 5,
    right: 12,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.danger,
  },
  reorderBadge: {
    position: "absolute",
    top: 6,
    alignSelf: "center",
    backgroundColor: colors.text,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  reorderBadgeText: { color: colors.bg, fontSize: 10, fontWeight: "800" },
  resizeBadge: {
    position: "absolute",
    top: 6,
    right: 14,
    backgroundColor: colors.text,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  resizeBadgeText: { color: colors.bg, fontSize: 10, fontWeight: "800", fontVariant: ["tabular-nums"] },
  resizeHandle: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    width: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  resizeGrip: {
    width: 3,
    height: 22,
    borderRadius: 2,
    backgroundColor: "rgba(236,236,238,0.22)",
  },
  resizeGripActive: {
    height: 36,
    backgroundColor: colors.text,
  },
  addCard: {
    position: "absolute",
    top: 0,
    width: 56,
    height: 92,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  playhead: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: colors.text,
  },
  tlZoomWrap: {
    position: "absolute",
    right: 8,
    top: 3,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    padding: 2,
    borderRadius: 999,
    backgroundColor: "rgba(24,24,26,0.92)",
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  tlZoomBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});
