import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useMemo, type ReactNode } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { useGum } from "@/lib/hooks/useGum";
import { BAR_H, RAIL_W, useRail } from "@/lib/hooks/usePageLayout";
import { useSquish } from "@/lib/hooks/useSquish";
import { colors } from "@/lib/theme";
import type { SpotName } from "@/model/helperTopics";
import { Gum } from "./Gum";

/** 젤리가 가리킬 때의 이름 */
const TAB_SPOTS: Record<string, SpotName> = { index: "tab-home", player: "tab-player", settings: "tab-settings" };
/** 고른 탭의 그림 뒤에 놓는 표시. squeeze: 옮겨 가서 멈출 때 찌그러지는 길이 */
const PILL = { width: 56, height: 32 };
const LYING = { length: PILL.width, thick: PILL.height, corner: 16, squeeze: 15 };
const STANDING = { length: PILL.height, thick: PILL.width, corner: 12, squeeze: 6 };
/** 막대 끝에서 표시까지 */
const TOP = 3;
/** 옆에 세웠을 때: 화면 끝에서 첫 표시까지, 탭 하나의 높이. 첫 그림이 화면 제목과 나란하다 */
const RAIL_TOP = 14;
const RAIL_STEP = 68;

/** 앱의 큰 갈래. 폰은 아래에, 태블릿과 폰 가로는 왼쪽에 세운다. 고른 표시는 떡처럼 늘어나며 옮겨 간다 */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const rail = useRail();
  const { width } = useWindowDimensions();
  const { routes, index } = state;
  const cell = rail ? RAIL_STEP : (width - insets.left - insets.right) / routes.length;
  /** 세웠을 때는 표시를 눕혀 둔 채 통째로 돌린다: 길이가 높이가 된다 */
  const { squeeze, ...pill } = rail ? STANDING : LYING;
  const spots = useMemo(
    () =>
      Array.from({ length: routes.length }, (_, i) => {
        const start = rail ? i * cell : (i + 0.5) * cell - pill.length / 2;
        return { start, end: start + pill.length };
      }),
    [routes.length, rail, cell, pill.length],
  );
  const { start, end, go } = useGum(spots, index, squeeze);
  const span = cell * routes.length;

  return (
    <View
      role="tablist"
      style={[
        styles.bar,
        rail
          ? [styles.rail, { width: RAIL_W + insets.left, paddingLeft: insets.left, paddingTop: insets.top + RAIL_TOP }]
          : [styles.bottom, { height: BAR_H + insets.bottom, paddingTop: TOP, paddingLeft: insets.left, paddingRight: insets.right }],
      ]}
    >
      <View
        style={
          rail
            ? [styles.track, { top: insets.top + RAIL_TOP + (span - pill.thick) / 2, left: insets.left + (RAIL_W - span) / 2, width: span, transform: [{ rotate: "90deg" }] }]
            : [styles.track, { top: TOP, left: insets.left, width: span }]
        }
      >
        <Gum start={start} end={end} {...pill} color={colors.surface3} ground={colors.bg} />
      </View>
      {routes.map((route, i) => {
        const focused = i === index;
        const { options } = descriptors[route.key];
        return (
          <Tab
            key={route.key}
            spot={TAB_SPOTS[route.name]}
            label={options.title ?? route.name}
            focused={focused}
            size={cell}
            rail={rail}
            icon={options.tabBarIcon?.({ focused, color: focused ? colors.text : colors.textSub, size: PILL.height })}
            onPress={() => {
              const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (focused || event.defaultPrevented) return;
              go(i);
              // 새 화면을 그리느라 바빠지기 전에 표시부터 움직이게
              requestAnimationFrame(() => navigateToTab(route.key));
            }}
          />
        );
      })}
    </View>
  );
}

type TabProps = {
  spot: SpotName;
  label: string;
  focused: boolean;
  icon: ReactNode;
  rail: boolean;
  /** 막대를 따라 잰 크기 */
  size: number;
  onPress: () => void;
};

function Tab({ spot, label, focused, icon, rail, size, onPress }: TabProps) {
  const { style, press, release } = useSquish("tab");
  const spotRef = useSpot(spot);
  return (
    <Pressable
      ref={spotRef}
      style={[styles.tab, rail ? { height: size } : { width: size }]}
      onPressIn={press}
      onPressOut={release}
      onPress={onPress}
      // 아이폰의 화면 읽기는 tab 을 읽지 않는다
      role={Platform.OS === "ios" ? "button" : "tab"}
      aria-selected={focused}
      aria-label={label}
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={label}
    >
      <Animated.View style={[styles.icon, style]}>{icon}</Animated.View>
      <Text style={[styles.label, focused && styles.on]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.bg, borderColor: colors.borderSub },
  bottom: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth },
  rail: { borderRightWidth: StyleSheet.hairlineWidth },
  track: { position: "absolute" },
  tab: { alignItems: "center" },
  icon: { width: PILL.width, height: PILL.height, alignItems: "center", justifyContent: "center" },
  label: { marginTop: 2, color: colors.textSub, fontSize: 11, lineHeight: 15, fontWeight: "600" },
  on: { color: colors.text },
});
