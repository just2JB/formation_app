import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Animated, BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type PressableProps } from "react-native";
import { SpotScroll } from "@/features/helper/HelperWindow";
import { useSpot } from "@/features/helper/spots";
import { useAppear } from "@/lib/hooks/useAppear";
import { useBarInsets, useKeyboardInset } from "@/lib/hooks/useKeyboardInset";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import type { Dancer } from "@/model/types";
import { ColorSwatches } from "./ColorSwatches";
import { DancerNameInput } from "./DancerNameInput";

type Props = {
  dancers: Dancer[];
  /** 누른 자리 (pageX · pageY) */
  x: number;
  y: number;
  onClose: () => void;
  onColor: (color: string) => void;
  onRename: (id: string, name: string) => void;
  onRemove: () => void;
  /** 3D 설정 (방향 · 높이) 열기. 편집 권한이 없으면 없음 */
  onPose3d?: () => void;
};

const MENU_W = 260;
const EDGE = 8;
/** 메뉴 하나(한 명 · 색 두 줄 · 항목 둘)가 다 보이는 높이. 가로 폰처럼 자리가 좁으면 누른 곳을 조금 덮더라도 이만큼은 확보한다 */
const MENU_MIN_H = 250;

/**
 * 웹 DancerMenu.jsx 그대로: 댄서를 꾹 누르면 그 자리에 뜨는 메뉴.
 * 고른 사람들의 이름(한 명씩) · 색(한꺼번에)을 바꾸거나 3D 설정(방향 · 높이)을 열거나 인원에서 뺀다.
 * 모양: .fmMenu (11-edit-polish.css: 16px 둥근 상자 · 8px 안쪽 여백) · 너비 260 · 손가락에 가리지 않게 누른 곳 위로, 자리가 없으면 아래로.
 *
 * 창(Modal)이 아니라 화면 안에 그린다: 웹처럼 바깥을 누르면 닫히면서 그 누름이 아래 버튼 · 무대에 그대로 전해지게.
 * 바깥 누름은 웹에선 window pointerdown 으로 여기서, 앱에선 편집 화면이 (누름이 시작될 때) 알려 준다.
 * 부모는 화면 맨 아래까지 닿는 칸이어야 한다 (키보드 높이를 창 아래에서부터 잰다).
 */
export function DancerMenu({ dancers, x, y, onClose, onColor, onRename, onRemove, onPose3d }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const keyboard = useKeyboardInset();
  const bars = useBarInsets();
  const boxRef = useRef<ComponentRef<typeof View>>(null);
  const layerRef = useRef<ComponentRef<typeof View>>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // 부모 칸(헤더 아래)의 자리. 재기 전엔 그리지 않는다.
  // 창 크기 · measureInWindow 로 계산하지 않는다: 안드로이드에선 시스템 막대를 뺀 값이라 누른 자리(pageY)와 어긋난다
  const [root, setRoot] = useState({ top: 0, w: 0, h: 0 });
  const measure = () => layerRef.current?.measure((_x, _y, w, h, _pageX, top) => setRoot({ top, w, h }));
  const ready = root.h > 0;
  // 웹 fmMotionPop: 0.14s 투명 · 0.94 배에서
  const pop = useAppear(140, ready);
  const [popStyle] = useState(() => ({
    opacity: pop,
    transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }],
  }));
  const count = dancers.length;
  // 쓰다 만 이름: 메뉴 항목(빼기 · 3D 설정)을 누르면 먼저 반영한다 (웹은 입력칸이 먼저 blur 되어 반영)
  const [flushers] = useState(() => new Set<() => void>());
  const flushNames = () => flushers.forEach((flush) => flush());

  // 웹 DancerMenu.jsx 그대로: 바깥을 누르는 순간 · Esc 로 닫는다 (누름은 막지 않는다)
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return undefined;
    const onDown = (e: PointerEvent) => {
      const box = boxRef.current as unknown as HTMLElement | null;
      if (box?.contains(e.target as Node)) return;
      // 고치던 이름은 닫기 전에 반영되도록 먼저 포커스를 뺀다
      const active = document.activeElement as HTMLElement | null;
      if (active && box?.contains(active)) active.blur();
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  // 안드로이드 뒤로 버튼: 화면을 나가지 않고 메뉴만 닫는다
  useEffect(() => {
    if (Platform.OS !== "android") return undefined;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  // 창 크기가 바뀌면 닫는다 (웹 window resize → onClose).
  // 웹(react-native-web)의 창 크기는 visualViewport 를 따라 키보드가 올라와도 바뀌므로 window 'resize' 를 직접 듣는다
  // (레이아웃 뷰포트: 키보드로는 안 바뀜 — 그러지 않으면 이름 칸을 누르자마자 메뉴가 닫힌다)
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    window.addEventListener("resize", onClose);
    return () => window.removeEventListener("resize", onClose);
  }, [onClose]);
  const [dims] = useState({ W, H });
  useEffect(() => {
    if (Platform.OS === "web") return;
    if (Math.abs(dims.W - W) > 1 || Math.abs(dims.H - H) > 1) onClose();
  }, [W, H, dims, onClose]);

  if (count === 0) return null;
  const sharedColor = dancers.every((d) => d.color === dancers[0].color) ? dancers[0].color : null;
  // 부모 칸은 시스템 막대 밑까지 닿으므로 여기서 비킨다 (안드로이드 가로 화면은 조작 막대가 옆에 온다)
  const width = Math.min(MENU_W, root.w - bars.left - bars.right - EDGE * 2);
  const left = Math.min(Math.max(EDGE + bars.left, x - width / 2), root.w - width - EDGE - bars.right);
  // 손가락에 가리지 않게 누른 곳 위로, 자리가 없으면 아래로 (웹: y > window.innerHeight * 0.45)
  const above = y > (root.top + root.h) * 0.45;
  const pressY = y - root.top;
  // 키보드가 올라오면 그 위로 (네이티브: 웹은 Keyboard 이벤트가 없어 늘 0)
  const floor = (keyboard > 0 ? keyboard : bars.bottom) + EDGE;
  const avail = root.h - floor - EDGE;
  const room = keyboard > 0 ? avail : above ? pressY - 16 - EDGE : root.h - pressY - 16 - floor;
  const maxHeight = Math.min(avail, Math.max(MENU_MIN_H, room));
  // 웹은 넘쳐도 그대로 두지만, 앱은 헤더 뒤 · 화면 밖으로 잘리므로 칸 안으로 당긴다
  const place =
    keyboard > 0 || above
      ? { bottom: Math.max(floor, Math.min(above ? root.h - pressY + 16 : 0, root.h - EDGE - maxHeight)) }
      : { top: Math.max(EDGE, Math.min(pressY + 16, root.h - floor - maxHeight)) };

  return (
    <View ref={layerRef} style={styles.layer} onLayout={measure}>
      {ready ? (
      <Animated.View
        ref={boxRef}
        style={[styles.menu, { left, width, maxHeight }, place, popStyle]}
        accessibilityRole="menu"
        accessibilityViewIsModal
        accessibilityLabel={count === 1 ? t("{name} 옵션", { name: dancers[0].name }) : t("{n}명 옵션", { n: count })}
      >
        <SpotScroll scroll={scrollRef}>
        <ScrollView ref={scrollRef} bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.title}>{count === 1 ? t("이름") : t("이름 ({n}명)", { n: count })}</Text>
          <View style={styles.names}>
            {dancers.map((dancer) => (
              <View key={dancer.id} style={styles.nameRow}>
                <View style={[styles.swatchDot, { backgroundColor: dancer.color }]} />
                <DancerNameInput dancer={dancer} onRename={onRename} flushers={flushers} />
              </View>
            ))}
          </View>

          <Text style={styles.title}>{count > 1 ? t("색 (모두)") : t("색")}</Text>
          <ColorSwatches value={sharedColor} onPick={onColor} style={styles.swatches} />

          {onPose3d ? (
            <PoseItem
              style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
              onPress={() => {
                flushNames();
                onClose();
                onPose3d();
              }}
            >
              <Ionicons name="cube-outline" size={16} color={colors.text} />
              <Text style={styles.itemText}>{t("3D 설정 (방향 · 높이)")}</Text>
            </PoseItem>
          ) : null}
          <Pressable
            style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
            onPress={() => {
              flushNames();
              onClose();
              onRemove();
            }}
          >
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
            <Text style={[styles.itemText, { color: colors.danger }]}>{t("인원에서 빼기")}</Text>
          </Pressable>
        </ScrollView>
        </SpotScroll>
      </Animated.View>
      ) : null}
    </View>
  );
}

/** 젤리가 가리키는 항목: 메뉴의 스크롤 안에서 등록한다 */
function PoseItem(props: PressableProps) {
  const spotRef = useSpot("pose3d");
  return <Pressable ref={spotRef} {...props} />;
}

const styles = StyleSheet.create({
  layer: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, pointerEvents: "box-none" },
  // .fmMenu + 11-edit-polish.css: 8px 여백 · 16px 둥근 · 옅은 테두리 + 그림자
  menu: {
    position: "absolute",
    padding: 8,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "rgba(236, 236, 238, 0.08)",
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 18 },
    elevation: 16,
  },
  // .fmMenu__title: 2px 8px 6px · 0.75rem · muted
  title: { marginTop: 2, marginHorizontal: 8, marginBottom: 6, fontSize: 12, color: colors.textMuted },
  // .fmSelOpts__names
  names: { gap: 4, marginBottom: 8 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  swatchDot: { width: 14, height: 14, borderRadius: 7 },
  // .fmSelOpts__swatches
  swatches: { marginBottom: 12 },
  // .fmMenu__item: 10px · 10px 둥근 · 0.875rem
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  itemPressed: { backgroundColor: "rgba(242, 242, 243, 0.06)" },
  itemText: { color: colors.text, fontSize: 14 },
});
