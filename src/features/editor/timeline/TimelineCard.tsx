import { memo, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Polygon, Rect } from "react-native-svg";
import { useSpot } from "@/features/helper/spots";
import { usePan } from "@/lib/hooks/usePan";
import { colors, radius } from "@/lib/theme";
import { MIN_HOLD_MS, formationLabel, formationShort, formatTime, type stageFloor } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { Dancer, Formation, Positions } from "@/model/types";
import type { HoldResize } from "./useHoldResize";

export const CARD_H = 92;
const LONG_PRESS_MS = 420;
const RESIZE_STEP_MS = 50;
/** 카드가 이보다 좁으면 작은 무대 · 이름을 뺀다 (px) */
const THUMB_FROM = 56;
const NAME_FROM = 64;
/** 짓지 않은 이름이 두 자리 번호까지 다 들어가는 폭 */
const LABEL_FROM = 104;

type Floor = ReturnType<typeof stageFloor>;

/** 카드 안의 작은 무대. dotR: 점 반지름 */
const FormationThumb = memo(function FormationThumb({
  floor,
  dotR,
  dancers,
  positions,
}: {
  floor: Floor;
  dotR: number;
  dancers: Dancer[];
  positions: Positions;
}) {
  return (
    <Svg width="100%" height={52} viewBox={floor.viewBox} preserveAspectRatio="xMidYMid meet">
      {floor.front ? (
        <Rect x={floor.front.x} y={floor.front.y} width={floor.front.w} height={floor.front.h} fill={colors.floor} />
      ) : null}
      <Polygon points={floor.outline} fill={colors.stage} stroke="rgba(255,255,255,0.22)" strokeWidth={0.14} />
      {dancers.map((d) => {
        const p = positions[d.id];
        return p ? <Circle key={d.id} cx={p.x} cy={p.y} r={dotR} fill={d.color} /> : null;
      })}
    </Svg>
  );
});

/** 카드 오른쪽 끝 손잡이: 끌면 머무는 시간이 바뀐다 */
const ResizeHandle = memo(function ResizeHandle({
  index,
  holdMs,
  pxPerMs,
  active,
  resize,
}: {
  index: number;
  holdMs: number;
  pxPerMs: number;
  active: boolean;
  resize: HoldResize;
}) {
  const startRef = useRef(holdMs);
  const pan = usePan({
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderGrant: () => {
      startRef.current = Number(holdMs) || MIN_HOLD_MS;
      resize.start(index);
    },
    onPanResponderMove: (_e, { dx }) => {
      const steps = Math.round((startRef.current + dx / pxPerMs) / RESIZE_STEP_MS);
      resize.move(index, Math.max(MIN_HOLD_MS, steps * RESIZE_STEP_MS));
    },
    onPanResponderRelease: resize.end,
    onPanResponderTerminate: resize.end,
  });
  return (
    <View style={styles.handle} {...pan}>
      <View style={[styles.grip, active && styles.gripActive]} />
    </View>
  );
});

type Props = {
  formation: Formation;
  index: number;
  /** 보이는 번호 (순서를 바꾸는 중이면 바뀔 번호) */
  order: number;
  startMs: number;
  left: number;
  width: number;
  active: boolean;
  /** 꾹 눌러 끌려 다니는 중 */
  lifted: boolean;
  /** 놓으면 몇 번째가 되는지 */
  badge: string | null;
  /** 길이를 끄는 중 */
  resizing: boolean;
  resizable: boolean;
  liftable: boolean;
  pxPerMs: number;
  floor: Floor;
  dotR: number;
  dancers: Dancer[];
  resize: HoldResize;
  onSelect: (index: number) => void;
  onLift: (index: number) => void;
};

/** 대형 카드 한 장: 누르면 그 대형으로, 꾹 누르면 들린다 (useCardReorder) */
export const TimelineCard = memo(function TimelineCard({
  formation,
  index,
  order,
  startMs,
  left,
  width,
  active,
  lifted,
  badge,
  resizing,
  resizable,
  liftable,
  pxPerMs,
  floor,
  dotR,
  dancers,
  resize,
  onSelect,
  onLift,
}: Props) {
  const label = formationLabel(formation, index);
  const spotRef = useSpot(active && liftable ? "card" : null);
  return (
    <Pressable
      ref={spotRef}
      onPress={() => onSelect(index)}
      onLongPress={() => liftable && onLift(index)}
      delayLongPress={LONG_PRESS_MS}
      style={[
        styles.card,
        index % 2 === 1 && styles.cardAlt,
        active && styles.cardActive,
        lifted && styles.cardLifted,
        { left, width },
      ]}
      accessibilityRole="button"
      accessibilityLabel={t("{label}, {time}부터", { label, time: formatTime(startMs) })}
      accessibilityState={{ selected: active }}
    >
      {width >= THUMB_FROM ? (
        <FormationThumb floor={floor} dotR={dotR} dancers={dancers} positions={formation.positions} />
      ) : (
        <View style={styles.noThumb} />
      )}
      <View style={styles.foot}>
        <View style={[styles.num, active && styles.numActive]}>
          <Text style={[styles.numText, active && styles.numTextActive]}>{order}</Text>
        </View>
        {width >= NAME_FROM ? (
          <Text style={styles.name} numberOfLines={1}>
            {width >= LABEL_FROM ? label : formationShort(formation, index)}
          </Text>
        ) : null}
      </View>
      {badge ? (
        <View style={[styles.badge, styles.orderBadge]} pointerEvents="none">
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
      {resizing ? (
        <View style={[styles.badge, styles.holdBadge]} pointerEvents="none">
          <Text style={styles.badgeText}>{(formation.holdMs / 1000).toFixed(2)}s</Text>
        </View>
      ) : null}
      {formation.note ? <View style={styles.memoDot} /> : null}
      {resizable ? (
        <ResizeHandle index={index} holdMs={formation.holdMs} pxPerMs={pxPerMs} active={resizing} resize={resize} />
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    position: "absolute",
    top: 0,
    height: CARD_H,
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
  cardLifted: {
    zIndex: 20,
    borderColor: colors.text,
    borderWidth: 2,
    transform: [{ translateY: -6 }, { scale: 1.04 }],
    opacity: 0.94,
  },
  noThumb: { flex: 1 },
  foot: { flexDirection: "row", alignItems: "center", gap: 5 },
  num: {
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  numActive: { backgroundColor: colors.text },
  numText: { color: colors.textSub, fontSize: 10, fontWeight: "700", fontVariant: ["tabular-nums"] },
  numTextActive: { color: colors.bg },
  name: { color: colors.text, fontSize: 11, fontWeight: "600", flex: 1 },
  memoDot: {
    position: "absolute",
    top: 5,
    right: 12,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.danger,
  },
  badge: { position: "absolute", top: 6, backgroundColor: colors.text, borderRadius: 999, paddingVertical: 2 },
  orderBadge: { alignSelf: "center", paddingHorizontal: 8 },
  holdBadge: { right: 14, paddingHorizontal: 7 },
  badgeText: { color: colors.bg, fontSize: 10, fontWeight: "800", fontVariant: ["tabular-nums"] },
  handle: { position: "absolute", top: 0, right: 0, bottom: 0, width: 14, alignItems: "center", justifyContent: "center" },
  grip: { width: 3, height: 22, borderRadius: 2, backgroundColor: "rgba(236,236,238,0.22)" },
  gripActive: { height: 36, backgroundColor: colors.text },
});
