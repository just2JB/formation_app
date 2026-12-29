import Ionicons from "@expo/vector-icons/Ionicons";
import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { HelperWindow, SpotScroll } from "@/features/helper/HelperWindow";
import { useSpot } from "@/features/helper/spots";
import { MODAL_PROPS } from "@/lib/dialogs";
import { useAppear } from "@/lib/hooks/useAppear";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { colors } from "@/lib/theme";
import type { SpotName } from "@/model/helperTopics";
import { t } from "@/model/i18n";

type Props = {
  title: string;
  onClose: () => void;
  /** 넓은 화면에서 위쪽 단추 아래에 뜨는 창의 맨 위 자리 (화면 기준). 없으면 늘 아래에서 올라온다 */
  dropTop?: number;
  /** 넓은 화면에서 이 단추(화면 기준) 바로 위에 뜬다. dropTop 과 같이 쓰지 않는다 */
  above?: { left: number; top: number; width: number };
  children: ReactNode;
};

/** 웹 OptionTiles.jsx OptionSheet 이식: 폰은 아래에서 올라오는 시트, 넓은 화면은 누른 단추 옆에 뜨는 창 (폭 400) */
export function OptionSheet({ title, onClose, dropTop, above, children }: Props) {
  const { width, height, wide, land } = useEditorLayout();
  const insets = useBarInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const pop = wide && (dropTop != null || above != null);
  /** 창이 그려지는 칸의 크기 (단추 위에 띄울 때만 쓴다) */
  const [host, setHost] = useState<{ w: number; h: number } | null>(null);

  // 떠오르기 (fmPopUp 0.18s)
  const rise = useAppear(180, pop);

  const panel = pop
    ? [
        styles.pop,
        {
          ...(above
            ? {
                left: Math.min(Math.max(above.left + above.width / 2 - POP_W / 2, 12), (host?.w ?? width) - POP_W - 12),
                bottom: (host?.h ?? height) - above.top + 8,
                maxHeight: above.top - 16,
              }
            : {
                top: dropTop,
                right: 12 + insets.right,
                maxHeight: Math.min(640, height - (dropTop ?? 0) - 16 - insets.bottom),
              }),
          opacity: rise,
          transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
        },
      ]
    : [
        styles.sheet,
        // 아래 시스템 막대는 스크롤 밖에서 비킨다: 안(contentContainer)에 두면 넘칠 때 버튼이 막대 뒤로 지나간다
        { paddingBottom: insets.bottom, maxHeight: land ? height - 8 : height * 0.86 + insets.bottom },
        (width >= 600 || land) && { width: land ? Math.min(560, width - 24) : 460 },
      ];

  return (
    <Modal visible transparent animationType={pop ? "none" : "slide"} onRequestClose={onClose} {...MODAL_PROPS}>
      <HelperWindow>
        <View
          style={[styles.host, !pop && styles.scrim]}
          onLayout={above ? (e) => setHost({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }) : undefined}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("닫기")} />
          <Animated.View style={panel} accessibilityViewIsModal accessibilityLabel={title}>
            {pop || land ? null : <View style={styles.handle} />}
            <SpotScroll scroll={scrollRef}>
              <ScrollView
                ref={scrollRef}
                style={styles.scroll}
                contentContainerStyle={pop ? styles.popBody : styles.body}
                keyboardShouldPersistTaps="handled"
              >
                {children}
              </ScrollView>
            </SpotScroll>
          </Animated.View>
        </View>
      </HelperWindow>
    </Modal>
  );
}

/** 제목 + 둥근 카드. line: 창에서 앞 카드와 나누는 줄 */
export function OptionCard({ title, line = false, spot, children }: { title: string; line?: boolean; spot?: SpotName; children: ReactNode }) {
  const spotRef = useSpot(spot ?? null);
  const { wide } = useEditorLayout();
  return (
    <View ref={spotRef} collapsable={false} style={[styles.card, wide ? styles.cardPop : styles.cardSheet, wide && line && styles.cardLine]}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}

/** 타일 줄 (웹 .fmTiles) */
export function OptionTiles({ children }: { children: ReactNode }) {
  return <View style={styles.tiles}>{children}</View>;
}

type TileProps = {
  /** 젤리가 가리킬 때의 이름 */
  spot?: SpotName;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  /** 켜져 있거나 기본값이 아니면 아이콘 칸을 채운다 */
  active?: boolean;
  /** 카드 아래에 설정을 펼치는 타일이면 펼쳤는지 */
  open?: boolean;
  /** 채우는 색 (기본 흰색) */
  tone?: string;
  onPress: () => void;
};

/** 동그란 아이콘 + 이름 + 지금 값 (웹 .fmTile) */
export function OptionTile({ spot, icon, label, value, active = false, open, tone = colors.text, onPress }: TileProps) {
  const spotRef = useSpot(spot ?? null);
  return (
    <Pressable
      ref={spotRef}
      style={styles.tile}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${value}`}
      aria-expanded={open}
    >
      {({ pressed }) => (
        <>
          <View
            style={[
              styles.tileIcon,
              active && { backgroundColor: tone },
              open && { boxShadow: `0 0 0 2px ${colors.surface}, 0 0 0 4px ${colors.text}` },
              pressed && styles.tileIconPressed,
            ]}
          >
            <Ionicons name={icon} size={20} color={active ? colors.bg : colors.text} />
          </View>
          <Text style={styles.tileLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {label}
          </Text>
          <Text style={styles.tileValue} numberOfLines={1}>
            {value}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/** 타일 아래에 펼쳐지는 설정 한 묶음 (웹 .fmOptDetail) */
export function OptionDetail({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.detail}>
      <View style={styles.detailHead}>
        <Text style={styles.detailTitle}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

/** 하나만 고르는 알약 버튼 줄 (웹 .fmChips · .fmChip--grow) */
export function ChoiceChips<T extends number>({
  label,
  options,
  value,
  format,
  onChange,
}: {
  label: string;
  options: readonly T[];
  value: number;
  format: (option: T) => string;
  onChange: (next: T) => void;
}) {
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const on = Math.abs(option - value) < 0.005;
        return (
          <Pressable
            key={option}
            style={[styles.chip, on && styles.chipOn]}
            onPress={() => onChange(option)}
            accessibilityRole="radio"
            aria-checked={on}
          >
            <Text style={[styles.chipText, on && { color: colors.bg }]} numberOfLines={1}>
              {format(option)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

type PillProps = {
  label: string;
  value: boolean;
  onChange: (on: boolean) => void;
  /** 글자 없이 스위치만 (이름은 읽어 주기만 한다) */
  bare?: boolean;
  /** 켜졌을 때 색 (웹 .fmPill--color · .fmPill--loop) */
  tone?: string;
  disabled?: boolean;
};

/** 켜고 끄기 (웹 .fmPill 40×24) */
export function PillSwitch({ label, value, onChange, bare = false, tone, disabled = false }: PillProps) {
  return (
    <Pressable
      style={[styles.pill, disabled && styles.off]}
      onPress={() => onChange(!value)}
      disabled={disabled}
      hitSlop={bare ? 10 : 4}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
    >
      {bare ? null : <Text style={[styles.pillText, value && { color: tone ?? colors.text }]}>{label}</Text>}
      <View style={[styles.track, value && { backgroundColor: tone ?? colors.text }]}>
        <View style={[styles.thumb, value && styles.thumbOn, value && tone != null && styles.thumbTone]} />
      </View>
    </Pressable>
  );
}

/** 창 폭 */
const POP_W = 400;

const ink = (a: number) => `rgba(236,236,238,${a})`;

// 10-sheets.css · 14-focus.css (창) · 18-motion.css (시트) · 21-landscape.css
const styles = StyleSheet.create({
  host: { flex: 1, justifyContent: "flex-end" },
  scrim: { backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: {
    alignSelf: "center",
    width: "100%",
    paddingTop: 10,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  pop: {
    position: "absolute",
    width: POP_W,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: ink(0.08),
    backgroundColor: colors.surface,
    overflow: "hidden",
    boxShadow: "0px 24px 60px -18px rgba(0,0,0,0.65)",
  },
  handle: { alignSelf: "center", width: 40, height: 4, marginBottom: 12, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.45)" },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: 10, paddingHorizontal: 10, paddingBottom: 12 },
  popBody: { paddingVertical: 4, paddingHorizontal: 6 },
  card: { paddingTop: 14, paddingHorizontal: 14, paddingBottom: 16 },
  cardSheet: { borderRadius: 16, backgroundColor: ink(0.04) },
  cardPop: {},
  cardLine: { borderTopWidth: 1, borderTopColor: ink(0.08) },
  cardTitle: { marginLeft: 2, marginBottom: 12, color: colors.text, fontSize: 15, fontWeight: "700" },
  // .fmTiles · .fmTile
  tiles: { flexDirection: "row", gap: 4 },
  tile: { flex: 1, minWidth: 0, alignItems: "center", gap: 5, paddingVertical: 2 },
  tileIcon: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: ink(0.08) },
  tileIconPressed: { transform: [{ scale: 0.94 }] },
  tileLabel: { maxWidth: "100%", color: colors.textSub, fontSize: 12 },
  tileValue: { maxWidth: "100%", marginTop: -3, color: colors.text, fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
  // .fmOptDetail
  detail: { gap: 10, padding: 12, borderRadius: 14, backgroundColor: ink(0.05) },
  detailHead: { minHeight: 24, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  detailTitle: { color: colors.text, fontSize: 13, fontWeight: "700" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexGrow: 1, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, alignItems: "center", backgroundColor: ink(0.08) },
  chipOn: { backgroundColor: colors.text },
  chipText: { color: colors.text, fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
  off: { opacity: 0.4 },
  pill: { flexDirection: "row", alignItems: "center", gap: 8 },
  pillText: { color: colors.textSub, fontSize: 13, fontWeight: "700" },
  track: { width: 40, height: 24, borderRadius: 999, backgroundColor: ink(0.16) },
  thumb: { position: "absolute", top: 3, left: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: "#fff" },
  thumbOn: { left: 19, backgroundColor: colors.bg },
  thumbTone: { backgroundColor: "#fff" },
});
