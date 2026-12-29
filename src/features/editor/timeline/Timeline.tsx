import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useCallback, useMemo, useRef, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { useBoxSize } from "@/lib/hooks/useBoxSize";
import { useEvent } from "@/lib/hooks/useEvent";
import { colors, radius } from "@/lib/theme";
import { stageFloor } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { LoopRange } from "@/model/loop";
import type { Ticker } from "@/model/ticker";
import type { Dancer, Formation, FormationTime, StageSpec, TempoGrid } from "@/model/types";
import { CARD_H, TimelineCard } from "./TimelineCard";
import { TimelineRuler, type TempoMark } from "./TimelineRuler";
import { TimelineTools } from "./TimelineTools";
import { useCardReorder } from "./useCardReorder";
import { useHoldResize } from "./useHoldResize";
import { useTimelineScroll } from "./useTimelineScroll";
import { useTimelineZoom } from "./useTimelineZoom";

/** 대형 카드 사이 틈 (px) */
const CARD_GAP = 4;
/** 아주 짧은 대형도 누를 수 있는 폭 (px) */
const CARD_MIN = 24;
/** 추가 단추가 화면에 들어오게 할 때: 마지막 대형이 끝나기 이만큼 전 (px) */
const ADD_NEAR = 72;
/** 마지막 대형 뒤에 추가 단추가 들어갈 자리 (px) */
const ADD_ROOM = 76;

type Props = {
  stage: StageSpec;
  dancers: Dancer[];
  formations: Formation[];
  times: FormationTime[];
  endMs: number;
  /** 재생 위치. 타임라인을 다시 그리지 않고 스크롤만 옮기도록 직접 구독한다 */
  time: Ticker;
  playing: boolean;
  /** 배속 */
  rate: number;
  selectedIndex: number;
  canEdit: boolean;
  loop: LoopRange;
  tempoMarks: TempoMark[];
  beatGrid: TempoGrid | null;
  onSeek: (ms: number) => void;
  onSelect: (index: number) => void;
  /** 대형 추가 단추 (누른 단추 자리: 화면 기준) */
  onAdd: (anchor: { left: number; top: number; width: number }) => void;
  /** 대형을 더 넣을 수 없다 */
  addDisabled: boolean;
  /** 카드를 꾹 눌렀다 떼면. x · y: 뗀 자리 (화면 기준) */
  onCardMenu: (index: number, x: number, y: number) => void;
  onReorder: (from: number, to: number) => void;
  /** 카드 오른쪽 끝 손잡이로 머무는 시간 바꾸기 */
  onHoldPreviewStart: () => void;
  onHoldPreview: (index: number, holdMs: number) => void;
  onHoldPreviewEnd: () => void;
};

/**
 * 대형 타임라인 (가로 스크롤). 가운데 세로선이 지금이고, 밀면 재생 위치가 따라 움직인다 (useTimelineScroll).
 * 카드 너비 = 머무는 시간. 꾹 눌러 옮기기 · 메뉴 (useCardReorder), 오른쪽 끝을 끌어 길이 바꾸기 (useHoldResize).
 * 재생하는 동안에는 스크롤만 옮기고 카드와 눈금은 다시 그리지 않는다.
 */
export const Timeline = memo(function Timeline({
  stage,
  dancers,
  formations,
  times,
  endMs,
  time,
  playing,
  rate,
  selectedIndex,
  canEdit,
  loop,
  tempoMarks,
  beatGrid,
  onSeek,
  onSelect,
  onAdd,
  addDisabled,
  onCardMenu,
  onReorder,
  onHoldPreviewStart,
  onHoldPreview,
  onHoldPreviewEnd,
}: Props) {
  const { size, box } = useBoxSize();
  const half = Math.round(size.w / 2);
  const zoom = useTimelineZoom();
  const { pxPerMs } = zoom;
  const cards = useCardReorder({ formations, times, pxPerMs, onReorder, onMenu: onCardMenu });
  const { reorder, placed } = cards;
  const { resizing, resize } = useHoldResize({ onStart: onHoldPreviewStart, onPreview: onHoldPreview, onEnd: onHoldPreviewEnd });
  const frozen = reorder != null || resizing != null;
  const { scrollRef, scroll } = useTimelineScroll({
    time,
    playing,
    rate,
    endMs,
    pxPerMs,
    width: size.w,
    frozen,
    onSeek,
    zoomBy: zoom.zoomBy,
  });
  const addRef = useRef<ComponentRef<typeof View>>(null);

  const floor = useMemo(() => stageFloor(stage), [stage]);
  const lastEndMs = times[times.length - 1]?.end ?? 0;
  const lastEnd = lastEndMs * pxPerMs;
  const bringAdd = useEvent(() => onSeek(Math.max(0, lastEndMs - ADD_NEAR / pxPerMs)));
  const addSpotRef = useSpot("add", bringAdd);
  const setAdd = useCallback(
    (node: ComponentRef<typeof View> | null) => {
      addRef.current = node;
      addSpotRef(node);
    },
    [addSpotRef],
  );
  const length = Math.max(Math.max(endMs, 1000) * pxPerMs, lastEnd + (canEdit ? ADD_ROOM : 0), 120);
  /** 든 카드를 놓으면 들어갈 자리 */
  const slot = reorder ? placed?.get(formations[reorder.from]?.id)?.time : null;

  return (
    <View
      {...box}
      {...cards.pan}
      style={styles.wrap}
      onTouchStart={zoom.pinchStart}
      onTouchMove={zoom.pinchMove}
      onTouchEnd={(e) => {
        zoom.pinchEnd(e);
        cards.onTouchEnd(e);
      }}
      onTouchCancel={(e) => {
        zoom.pinchEnd(e);
        cards.onTouchCancel();
      }}
    >
      <ScrollView
        ref={scrollRef}
        {...scroll}
        horizontal
        keyboardShouldPersistTaps="handled"
        scrollEnabled={!frozen}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        contentContainerStyle={{ paddingHorizontal: half }}
      >
        <View style={{ width: length }}>
          <TimelineRuler
            lengthMs={Math.max(endMs, lastEndMs, 1000)}
            pxPerMs={pxPerMs}
            loop={loop}
            tempoMarks={tempoMarks}
            beatGrid={beatGrid}
            onSeek={onSeek}
          />
          <View style={styles.track}>
            {slot ? (
              <View
                style={[
                  styles.slot,
                  { left: slot.start * pxPerMs, width: Math.max(20, (slot.end - slot.start) * pxPerMs - CARD_GAP) },
                ]}
              />
            ) : null}
            {formations.map((formation, index) => {
              // 순서를 바꾸는 중이면 나머지 카드는 바뀔 자리로 미리 비켜 준다
              const spot = placed?.get(formation.id) ?? { index, time: times[index] };
              if (!spot.time) return null;
              const lifted = reorder?.from === index;
              const wide = (spot.time.end - spot.time.start) * pxPerMs;
              const gap = wide > CARD_GAP * 3 ? CARD_GAP : 0;
              const start = lifted ? times[index].start * pxPerMs + reorder.dx : spot.time.start * pxPerMs;
              return (
                <TimelineCard
                  key={formation.id}
                  formation={formation}
                  index={index}
                  order={spot.index + 1}
                  startMs={spot.time.start}
                  left={start + gap / 2}
                  width={Math.max(CARD_MIN, wide - gap)}
                  active={index === selectedIndex}
                  lifted={lifted}
                  badge={lifted ? (reorder.to === reorder.from ? t("그대로") : t("→ {n}번째", { n: reorder.to + 1 })) : null}
                  resizing={resizing === index}
                  resizable={canEdit && !reorder}
                  liftable={canEdit}
                  pxPerMs={pxPerMs}
                  floor={floor}
                  dotR={Math.max(stage.width, stage.depth) * 0.04}
                  dancers={dancers}
                  resize={resize}
                  onSelect={onSelect}
                  onLift={cards.lift}
                />
              );
            })}
            {canEdit ? (
              <Pressable
                ref={setAdd}
                style={({ pressed }) => [
                  styles.add,
                  { left: lastEnd + 8 },
                  pressed && styles.addPressed,
                  addDisabled && styles.addOff,
                ]}
                disabled={addDisabled}
                onPress={() => addRef.current?.measure((_x, _y, width, _h, left, top) => onAdd({ left, top, width }))}
                accessibilityRole="button"
                accessibilityLabel={t("대형 추가 (복제 · 프리셋)")}
              >
                <Ionicons name="add" size={22} color={colors.textSub} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </ScrollView>
      {/* 가운데 재생선 */}
      <View pointerEvents="none" style={[styles.playhead, { left: half - 1 }]} />
      <TimelineTools zoom={zoom} time={time} lastEndMs={lastEndMs} onSeek={onSeek} />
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
  track: { position: "relative", height: CARD_H, marginBottom: 8 },
  slot: {
    position: "absolute",
    top: 0,
    height: CARD_H,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.text,
    backgroundColor: "rgba(242,242,243,0.06)",
  },
  add: {
    position: "absolute",
    top: 0,
    width: 56,
    height: CARD_H,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  addPressed: { backgroundColor: colors.surface2 },
  addOff: { opacity: 0.4 },
  playhead: { position: "absolute", top: 0, bottom: 0, width: 2, backgroundColor: colors.text },
});
