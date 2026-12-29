import { Children, memo, useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Reveal } from "@/components/Reveal";
import { HelperSeat } from "@/features/helper/HelperSeat";
import { SpotScroll } from "@/features/helper/HelperWindow";
import { useSpot } from "@/features/helper/spots";
import { colors, radius } from "@/lib/theme";
import { flipSelection, swapSelection } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { ChoreoDoc } from "@/model/types";
import { BarButton, type BarAction, type BarVariant } from "./BarButton";
import { ToolPanel } from "./ToolPanel";
import { useSelectionTool } from "./useSelectionTool";

type Props = {
  doc: ChoreoDoc;
  index: number;
  ids: string[];
  canPaste: boolean;
  /** 무대 아래쪽에 떠 있는 막대 (PC · 패드, 폰 전체 보기). 아니면 아래 칸 */
  floating?: boolean;
  /** 떠 있을 때 아래에서 띄울 거리 (px) */
  lift?: number;
  /** 폰 가로(낮은 화면): 아래 칸을 한 줄 띠로 */
  strip?: boolean;
  /** 아래 칸 맨 위에 얹는 것 (3D 설정의 몸 높이 창) */
  header?: ReactNode;
  /** 폰 세로의 아래 칸은 도우미가 앉은 줄을 덮으므로, 도우미가 이 칸으로 옮겨 앉는다 */
  seat?: boolean;
  onCopy: () => void;
  onPaste: () => void;
  /** 간격 · 회전 슬라이더를 끄는 동안 (되돌리기에는 뗄 때 한 번만 남는다) */
  onSlide: (next: ChoreoDoc) => void;
  onSlideEnd: () => void;
  /** 다음 바뀜은 자리 이동을 부드럽게 보여 준다 */
  onAnimate: () => void;
  onCommit: (next: ChoreoDoc) => void;
  /** 댄서 설정: 누른 단추 위 가운데(화면 좌표)에 메뉴를 연다 */
  onOpenDancer: (x: number, y: number) => void;
  onTemplate: () => void;
};

/** 이보다 좁으면 떠 있는 막대를 아이콘만으로 (웹 @media (max-width: 599px)) */
const NARROW = 600;
const NOTICE_MS = 1800;

/** 했다는 짧은 안내. 잠깐 뒤 사라진다 */
function useNotice() {
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);
  return [notice, setNotice] as const;
}

/** 아래 칸의 묶음: 제목 + cols 열 단추 칸 (빈 칸은 채워 너비를 맞춘다) */
function Section({ title, cols, half = false, children }: { title: string; cols: number; half?: boolean; children: ReactNode }) {
  const items = Children.toArray(children);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return (
    <View style={[styles.section, half && styles.half]} accessibilityLabel={title}>
      <Text style={styles.sectionName} importantForAccessibility="no" accessibilityElementsHidden>
        {title}
      </Text>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row}
          {Array.from({ length: cols - row.length }, (_, k) => (
            <View key={`pad${k}`} style={styles.pad} />
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * 사람을 고르면 나오는 막대: 위치 복사 · 붙여넣기 · 댄서 설정, 두 명부터는 간격 · 회전 · 정렬 · 뒤집기까지.
 * 모양은 화면에 따라 넷이다 (BarVariant). 세부 조절(ToolPanel)은 막대 위에 열린다.
 */
export const SelectionBar = memo(function SelectionBar({
  doc,
  index,
  ids,
  canPaste,
  floating = false,
  lift = 12,
  strip = false,
  header = null,
  seat = false,
  onCopy,
  onPaste,
  onSlide,
  onSlideEnd,
  onAnimate,
  onCommit,
  onOpenDancer,
  onTemplate,
}: Props) {
  const count = ids.length;
  const multi = count >= 2;
  const narrow = useWindowDimensions().width < NARROW;
  const variant: BarVariant = floating ? (narrow ? "mini" : "float") : strip ? "strip" : "dock";
  const mini = variant === "mini";
  const [notice, setNotice] = useNotice();
  const change = (next: ChoreoDoc) => {
    onAnimate();
    onCommit(next);
  };
  const tool = useSelectionTool({ doc, index, ids, onSlide, onSlideEnd, onChange: change, onAnimate });
  const dancerRef = useRef<ComponentRef<typeof View>>(null);
  const dancerSpot = useSpot("dancer-set");
  const setDancer = useCallback(
    (node: ComponentRef<typeof View> | null) => {
      dancerRef.current = node;
      dancerSpot(node);
    },
    [dancerSpot],
  );
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // measureInWindow 는 안드로이드에서 상태 표시줄만큼 어긋난다 → 누른 자리와 같은 기준(pageX · pageY)으로
  const openDancer = () => dancerRef.current?.measure((_x, _y, w, _h, left, top) => onOpenDancer(left + w / 2, top));

  const kind = tool.active?.kind;
  const shape: BarAction[] = [
    { spot: "bar-spacing", icon: "expand-outline", label: t("간격"), on: kind === "spacing", onPress: () => tool.toggle("spacing") },
    count === 2
      ? { spot: "bar-swap", icon: "refresh-outline", label: t("자리 바꾸기"), onPress: () => change(swapSelection(doc, index, ids)) }
      : { spot: "bar-rotate", icon: "refresh-outline", label: t("회전"), on: kind === "rotate", onPress: () => tool.toggle("rotate") },
    { spot: "bar-align", icon: "reorder-three-outline", label: t("정렬"), on: kind === "align", onPress: () => tool.toggle("align") },
    ...(count >= 3 ? [{ spot: "bar-preset", icon: "grid-outline", label: t("프리셋"), onPress: onTemplate } as const] : []),
    { spot: "bar-flip", icon: "swap-horizontal-outline", label: t("좌우 뒤집기"), onPress: () => change(flipSelection(doc, index, ids, true)) },
    { icon: "swap-vertical-outline", label: t("앞뒤 뒤집기"), onPress: () => change(flipSelection(doc, index, ids, false)) },
  ];
  const place: BarAction[] = [
    {
      spot: "bar-copy",
      icon: "copy-outline",
      label: t("위치 복사#단추"),
      onPress: () => {
        onCopy();
        setNotice(t("{n}명 위치 복사 · 다른 대형에서 붙여넣기", { n: count }));
      },
    },
    {
      icon: "clipboard-outline",
      label: t("위치 붙여넣기#단추"),
      disabled: !canPaste,
      onPress: () => {
        onPaste();
        setNotice(t("복사한 위치로 옮겼어요"));
      },
    },
  ];
  const draw = (action: BarAction, fixedW?: number) => <BarButton key={action.label} variant={variant} fixedW={fixedW} {...action} />;
  const shapeButtons = multi ? shape.map((action) => draw(action)) : null;
  const placeButtons = place.map((action) => draw(action, mini ? (multi ? 34 : 40) : undefined));
  const dancerButton = (
    <BarButton
      ref={setDancer}
      variant={variant}
      fixedW={multi ? undefined : 40}
      icon="person-outline"
      label={t("댄서 설정#단추")}
      onPress={openDancer}
    />
  );

  const people = doc.dancers.filter((d) => ids.includes(d.id));
  const panel = tool.active ? <ToolPanel tool={tool} people={people} variant={variant} narrow={narrow} /> : null;
  const said = notice ? (
    <Reveal from={8} ms={160} style={[styles.notice, variant === "strip" && styles.noticeRaised]}>
      <Text style={[styles.noticeText, narrow && styles.noticeNarrow, variant === "strip" && styles.noticeRaisedText]} numberOfLines={1}>
        {notice}
      </Text>
    </Reveal>
  ) : null;
  const toolbar = { accessibilityRole: "toolbar", accessibilityLabel: t("고른 {n}명 메뉴", { n: count }) } as const;

  if (variant === "dock") {
    return (
      <View style={styles.dock} {...toolbar}>
        {header}
        <View style={styles.dockBody}>
          {said}
          {panel}
          <View style={styles.dockSections}>
            <View style={styles.dockHead}>
              <Text style={styles.dockCount}>{t("{n}명", { n: count })}</Text>
              {seat ? <HelperSeat spot="seat-editor" style={styles.dockSeat} /> : null}
            </View>
            {multi ? (
              <Section title={t("모양")} cols={4}>
                {shapeButtons}
              </Section>
            ) : null}
            {/* 위치 · 댄서는 단추가 적으니 한 줄에 나란히 */}
            <View style={styles.row}>
              <Section title={t("위치")} cols={2} half>
                {placeButtons}
              </Section>
              <Section title={t("댄서")} cols={2} half>
                {dancerButton}
              </Section>
            </View>
          </View>
        </View>
      </View>
    );
  }

  if (variant === "strip") {
    return (
      <View style={styles.strip} {...toolbar}>
        {header}
        <SpotScroll scroll={scrollRef} across>
          <ScrollView
            ref={scrollRef}
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.stripRow}
          >
            <Text style={styles.stripCount}>{t("{n}명", { n: count })}</Text>
            {shapeButtons}
            {placeButtons}
            {dancerButton}
          </ScrollView>
        </SpotScroll>
        {/* 안내 · 세부 조절은 띠 바로 위에 뜬다 */}
        {said ? <View style={styles.above}>{said}</View> : null}
        {panel ? <View style={styles.above}>{panel}</View> : null}
      </View>
    );
  }

  const inside = (
    <>
      <Text style={[styles.floatCount, mini && styles.miniCount]}>{t("{n}명", { n: count })}</Text>
      {multi ? (
        <>
          {shapeButtons}
          <View style={[styles.sep, mini && styles.miniSep]} />
        </>
      ) : null}
      <View style={styles.group} accessibilityLabel={t("위치")}>
        <Text style={styles.groupName}>{t("위치")}</Text>
        {placeButtons}
      </View>
      {dancerButton}
    </>
  );
  return (
    <View
      style={[styles.float, mini && styles.mini, mini && !multi && styles.miniSingle, { bottom: lift }]}
      pointerEvents="box-none"
      {...toolbar}
    >
      {said}
      {panel}
      {mini ? (
        <View style={styles.miniBar}>{inside}</View>
      ) : (
        <SpotScroll scroll={scrollRef} across>
          <ScrollView
            ref={scrollRef}
            horizontal
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.floatBar}
          >
            {inside}
          </ScrollView>
        </SpotScroll>
      )}
    </View>
  );
});

const FLOAT_SURFACE = { backgroundColor: "rgba(24,24,26,0.94)", borderWidth: 1, borderColor: "rgba(236,236,238,0.1)" };

const styles = StyleSheet.create({
  /* 떠 있는 막대 (12-selection.css · 14-focus.css) */
  float: { position: "absolute", left: 12, right: 12, bottom: 12, alignItems: "center", gap: 6, zIndex: 10 },
  floatBar: { ...FLOAT_SURFACE, flexDirection: "row", alignItems: "center", gap: 2, padding: 4, borderRadius: radius.pill },
  floatCount: { color: colors.textSub, fontSize: 12, fontWeight: "700", paddingLeft: 10, paddingRight: 8 },
  sep: { width: 1, height: 28, backgroundColor: "rgba(236,236,238,0.12)", marginHorizontal: 4 },
  group: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingLeft: 8,
    paddingRight: 2,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.06)",
  },
  groupName: { color: colors.textSub, fontSize: 11, fontWeight: "700" },

  /* 좁은 화면의 떠 있는 막대 (23-mobile-selection.css). 한 명이면 가운데에 작게 */
  mini: { left: 8, right: 8, alignItems: "stretch" },
  miniSingle: { alignItems: "center" },
  miniBar: {
    ...FLOAT_SURFACE,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    padding: 3,
    borderRadius: 22,
  },
  miniCount: { fontSize: 11, paddingLeft: 8, paddingRight: 6 },
  miniSep: { height: 20, marginHorizontal: 2 },

  /* 폰 세로의 아래 칸 (.fmSelDock) */
  dock: {
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderColor: "rgba(236,236,238,0.1)",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 12,
  },
  dockBody: { gap: 10 },
  dockSections: { gap: 12 },
  dockHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  // 줄의 높이는 글자가 정한다
  dockSeat: { marginVertical: -8, marginRight: 2 },
  dockCount: { paddingHorizontal: 2, color: colors.textSub, fontSize: 13, fontWeight: "700" },
  section: { gap: 6 },
  half: { flex: 1 },
  sectionName: { paddingHorizontal: 2, color: colors.textSub, fontSize: 11, fontWeight: "700" },
  row: { flexDirection: "row", gap: 6 },
  pad: { flex: 1 },

  /* 폰 가로의 띠 (.fmSelDock--strip). 위 테두리는 바깥 칸이 그린다 */
  strip: { backgroundColor: colors.bg, paddingVertical: 4, paddingHorizontal: 12 },
  stripRow: { flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  stripCount: { paddingHorizontal: 6, color: colors.textSub, fontSize: 13, fontWeight: "700" },
  above: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: "100%",
    paddingBottom: 6,
    alignItems: "center",
    pointerEvents: "box-none",
  },

  /* 안내 */
  notice: {
    alignSelf: "center",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
  },
  noticeText: { color: colors.bg, fontSize: 12, fontWeight: "600" },
  noticeNarrow: { fontSize: 11 },
  noticeRaised: {
    backgroundColor: "rgba(24,24,26,0.94)",
    boxShadow: "0 0 0 1px rgba(236,236,238,0.1), 0 12px 28px -14px rgba(0,0,0,0.6)",
  },
  noticeRaisedText: { color: colors.text },
});
