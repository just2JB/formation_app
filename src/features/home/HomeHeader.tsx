import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { Gum } from "@/components/Gum";
import { HelperSeat } from "@/features/helper/HelperSeat";
import { headerTitle, PageHeader } from "@/components/PageHeader";
import { useSpot } from "@/features/helper/spots";
import { useGum } from "@/lib/hooks/useGum";
import { useSquish } from "@/lib/hooks/useSquish";
import { colors } from "@/lib/theme";
import { k, t, type Words } from "@/model/i18n";

export type HomeTab = "device" | "cloud";
export type HomeTabs = { tab: HomeTab; onTab: (next: HomeTab) => void };

const TABS: { key: HomeTab; label: Words }[] = [
  { key: "device", label: k("기기") },
  { key: "cloud", label: k("클라우드") },
];
const GAP = 16;
/** 고른 쪽 아래에 찍는 점. 옮길 때는 떡처럼 늘어난다 */
const DOT = 6;

/** 탭을 바꾸면 이 줄도 새로 그려진다: 앞에서 고른 탭과 글자 폭을 적어 두었다가 거기에서부터 움직인다 */
const last: { index: number | null; widths: number[] } = { index: null, widths: TABS.map(() => 0) };

/** 그대로면 같은 배열을 준다 */
function noteWidth(i: number, width: number) {
  if (last.widths[i] !== width) last.widths = last.widths.map((old, k) => (k === i ? width : old));
  return last.widths;
}

type Props = HomeTabs & { doing?: string | null; /** 젤리가 앉는 자리 */ seat?: boolean; children?: ReactNode };

/** 대형 탭의 맨 위 줄: 기기 · 클라우드를 제목처럼 크게 두고, 오른쪽에 할 일 */
export function HomeHeader({ tab, onTab, doing, seat = true, children }: Props) {
  return (
    <PageHeader doing={doing} title={<Titles tab={tab} onTab={onTab} />}>
      {seat ? <HelperSeat spot="seat-home" style={styles.seat} /> : null}
      {children}
    </PageHeader>
  );
}

function Titles({ tab, onTab }: HomeTabs) {
  const index = TABS.findIndex(({ key }) => key === tab);
  const [from] = useState(last.index ?? index);
  const [widths, setWidths] = useState(last.widths);
  useEffect(() => {
    last.index = index;
  }, [index]);

  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {TABS.map(({ key, label }, i) => (
        <Title key={key} spot={key === "device" ? "tab-device" : null} label={t(label)} on={i === index} fresh={from !== index} onPress={() => onTab(key)} onWidth={(width) => setWidths(noteWidth(i, width))} />
      ))}
      {widths.every(Boolean) ? <Dot widths={widths} index={index} from={from} /> : null}
    </View>
  );
}

type TitleProps = {
  spot: "tab-device" | null;
  label: string;
  on: boolean;
  /** 방금 탭을 바꿔서 새로 그려진 것인지 */
  fresh: boolean;
  onPress: () => void;
  onWidth: (width: number) => void;
};

function Title({ spot, label, on, fresh, onPress, onWidth }: TitleProps) {
  const { style, press, release, bounce } = useSquish("chip");
  const spotRef = useSpot(spot);
  useEffect(() => {
    if (on && fresh) bounce();
  }, [on, fresh, bounce]);
  return (
    <Pressable
      ref={spotRef}
      onLayout={(e) => onWidth(e.nativeEvent.layout.width)}
      onPressIn={press}
      onPressOut={release}
      onPress={() => {
        if (!on) onPress();
      }}
      hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
      accessibilityRole="tab"
      accessibilityLabel={t("{label} 대형", { label })}
      accessibilityState={{ selected: on }}
      aria-selected={on}
    >
      <Animated.View style={style}>
        <Text style={[headerTitle, !on && styles.off]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

function Dot({ widths, index, from }: { widths: number[]; index: number; from: number }) {
  const spots = useMemo(
    () =>
      widths.map((width, i) => {
        const middle = widths.slice(0, i).reduce((sum, one) => sum + one + GAP, 0) + width / 2;
        return { start: middle - DOT / 2, end: middle + DOT / 2 };
      }),
    [widths],
  );
  const { start, end } = useGum(spots, index, 2, from);
  return <Gum start={start} end={end} length={DOT} thick={DOT} corner={DOT / 2} color={colors.text} ground={colors.bg} style={styles.dot} />;
}

const styles = StyleSheet.create({
  seat: { marginHorizontal: 6 },
  tabs: { flexDirection: "row", alignItems: "center", gap: GAP },
  off: { color: colors.textMuted },
  dot: { position: "absolute", left: 0, top: "100%", marginTop: 2 },
});
