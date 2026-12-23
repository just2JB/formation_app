import Ionicons from "@expo/vector-icons/Ionicons";
import {
  Children,
  memo,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type Ref,
} from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { colors, radius } from "@/lib/theme";
import {
  SPACING_PRESETS,
  alignSelection,
  defaultSpacingAnchor,
  evenSpacing,
  flipSelection,
  rotateSelection,
  selectionLineup,
  selectionSpacing,
  setSpacing,
  swapSelection,
} from "@/model/formationModel";
import { PopMenu } from "./PopMenu";
import { Reveal } from "./Reveal";
import { Slider } from "./Slider";
import type { Dancer, Point, StageSpec } from "./Stage";

type DocLike = {
  stage: StageSpec;
  dancers: Dancer[];
  formations: { id: string; positions: Record<string, Point> }[];
};

type Props = {
  doc: DocLike;
  index: number;
  ids: string[];
  canPaste: boolean;
  /** PC/패드(wide): 무대 하단 중앙에 떠 있는 알약 막대(12-selection.css), 폰: 하단 도크(23-mobile-selection.css) */
  floating?: boolean;
  /** 떠 있을 때 아래에서 띄울 거리 (기본 12) */
  lift?: number;
  onCopy: () => void;
  onPaste: () => void;
  /** 간격 · 회전 슬라이더를 끄는 동안 (되돌리기에는 뗄 때 한 번만 남는다) */
  onSlide: (next: unknown) => void;
  onSlideEnd: () => void;
  /** 다음 바뀜은 자리 이동을 부드럽게 보여 준다 */
  onAnimate: () => void;
  onCommit: (next: unknown) => void;
  /** 댄서 설정: 누른 버튼 위 가운데(화면 좌표)에 댄서 메뉴를 연다 (웹 onOpenDancer(rect) 그대로) */
  onOpenDancer: (x: number, y: number) => void;
  onTemplate: () => void;
  /** 웹 SelectionBar 에는 닫기 버튼이 없다 (밖을 누르면 풀림). API 호환으로만 남겨 둔다 */
  onClearSelection: () => void;
  /** 폰 도크 맨 위에 얹는 것 (3D 설정 몸 높이 창, 웹 .fmSelDock__pose) */
  header?: ReactNode;
  /** 폰 가로(낮은 화면): 한 줄 띠 (웹 .fmSelDock--strip) */
  strip?: boolean;
};

type ToolKind = "spacing" | "rotate" | "align";
/** 웹 tool 상태 그대로: { kind, value, base, last, key, anchor } */
type ToolState = {
  kind: ToolKind;
  value: number;
  /** 열었을 때의 문서 (값은 늘 이 문서 기준으로 적용) */
  base: DocLike;
  /** 마지막으로 적용한 문서. 다른 곳에서 문서가 바뀌면(되돌리기 등) 닫힌다 */
  last: DocLike;
  /** 슬라이더를 끄는 중이면 끌기 전 문서 */
  slidFrom?: DocLike | null;
  key: string;
  /** 간격 기준 사람 (제자리 고정) */
  anchor: string | null;
};
/** mini: 좁은 화면(< 600)의 떠 있는 막대 = 폰 전체 보기. 아이콘만 (글자는 읽어 주기용으로만) */
type Variant = "dock" | "strip" | "float" | "mini";
type IconName = keyof typeof Ionicons.glyphMap;

/** formationModel.js 의 기본값(anchorId = null) 때문에 TS 가 null 만 받는다고 추론해서 타입만 넓힌다 */
const spaceTo = setSpacing as (
  doc: DocLike,
  index: number,
  ids: string[],
  target: number,
  anchorId?: string | null,
) => DocLike;

/** 웹 TOOLS: 간격 슬라이더 0.3 ~ 3m, 0.05 단위 */
const SPACING = { min: 0.3, max: 3, step: 0.05 };
/** 회전은 칸 단위: 1칸 = 시계 방향 다음 댄서 자리. 끄는 중엔 사이 값, 놓으면 가까운 칸으로 */
const ROTATE_STEP = 0.05;

const ALIGN_MODES = [
  { mode: "row", label: "가로 한 줄" },
  { mode: "column", label: "세로 한 줄" },
  { mode: "spreadX", label: "가로 간격 맞춤" },
  { mode: "spreadY", label: "세로 간격 맞춤" },
];

/**
 * 웹 SelectionBar.jsx 이식.
 * - 떠 있는 막대(PC/패드): 12-selection.css + 14-focus.css (알약 막대 · '위치' 묶음 알약)
 * - 폰 전체 보기의 떠 있는 막대: 12-selection.css · 23-mobile-selection.css @media (max-width: 599px) — 아이콘만 있는 얇은 막대, 넘치면 줄바꿈
 * - 폰 세로 도크: 23-mobile-selection.css `.fmSelDock` — '모양'(4열 전체 줄) · '위치'(1~2열) · '댄서'(3~4열) 제목 붙은 묶음
 * - 폰 가로 띠: `.fmSelDock--strip` — 아이콘 + 작은 글자 한 줄, 세부 조절 · 안내는 띠 바로 위에 뜬다
 * 슬라이더(input range)는 RN 에 없어 한 칸씩 버튼으로 대신한다 (값은 웹처럼 연 문서 기준으로 적용).
 */
export const SelectionBar = memo(function SelectionBar({
  doc,
  index,
  ids,
  canPaste,
  floating = false,
  lift = 12,
  onCopy,
  onPaste,
  onSlide,
  onSlideEnd,
  onAnimate,
  onCommit,
  onOpenDancer,
  onTemplate,
  header = null,
  strip = false,
}: Props) {
  const multi = ids.length >= 2;
  const count = ids.length;
  // 웹 @media (max-width: 599px): 안내 글자 11px · 한 칸 버튼 28px
  const { width } = useWindowDimensions();
  const narrow = width < 600;
  const [tool, setTool] = useState<ToolState | null>(null);
  // 위치 복사 · 붙여넣기 했다는 짧은 안내 (웹 1800ms)
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(null), 1800);
    return () => clearTimeout(t);
  }, [notice]);
  const selKey = `${index}:${ids.join(",")}`;

  // 대형 · 선택이 바뀌었거나 다른 곳에서 문서가 바뀌면 세부 조절을 닫는다 (웹 그대로)
  // 끄는 동안은 doc 이 끌기 전 문서 그대로다 (타임라인을 다시 그리지 않으려고 편집 화면이 멈춰 둔다)
  const active = tool && tool.key === selKey && (tool.slidFrom ?? tool.last) === doc && multi ? tool : null;
  if (tool && !active) setTool(null);
  // 가로줄로 섰을 때만: 같은 간격이면 발안발 · 발발 등, 다르면 "간격 고르게"
  const lineup = active?.kind === "spacing" ? selectionLineup(doc, index, ids) : null;

  const dancerBtnRef = useRef<ComponentRef<typeof View>>(null);
  const openDancer = () => {
    const node = dancerBtnRef.current;
    if (!node) return;
    // measureInWindow 는 안드로이드에서 상태 표시줄만큼 어긋난다 → 누른 자리와 같은 기준(pageX · pageY)으로
    node.measure((_x, _y, w, _h, pageX, pageY) => onOpenDancer(pageX + w / 2, pageY));
  };

  const toggleTool = (kind: ToolKind) =>
    setTool(
      active?.kind === kind
        ? null
        : {
            kind,
            value: kind === "spacing" ? Math.round((selectionSpacing(doc, index, ids) ?? 1) * 20) / 20 : 0,
            base: doc,
            last: doc,
            key: selKey,
            anchor: kind === "spacing" ? defaultSpacingAnchor(doc, index, ids) : null,
          },
    );

  // 회전 값은 -n ~ n 칸 안에서 돈다 (n칸 = 한 바퀴 = 제자리)
  const wrapSteps = (v: number) => {
    let w = v;
    while (w > count) w -= 2 * count;
    while (w < -count) w += 2 * count;
    return w;
  };

  // 슬라이더: 연 문서 기준으로 값을 바로 적용한다. 한 번 끌기 = 되돌리기 한 칸 (웹 handleSlide · finishSlide)
  const apply = (value: number) =>
    active?.kind === "spacing"
      ? spaceTo(active.base, index, ids, value, active.anchor)
      : (rotateSelection(active!.base, index, ids, value) as DocLike);
  const slide = (value: number) => {
    if (!active) return;
    const next = apply(value);
    onSlide(next);
    setTool({ ...active, value, last: next, slidFrom: active.slidFrom ?? doc });
  };
  const slideEnd = () => {
    if (!active?.slidFrom) return;
    if (active.kind === "rotate") {
      // 놓으면 가장 가까운 칸(댄서 자리)에 딱 맞춘다
      const value = Math.round(active.value);
      const next = apply(value);
      onAnimate();
      onSlide(next);
      setTool({ ...active, value, last: next, slidFrom: null });
    } else setTool({ ...active, slidFrom: null });
    onSlideEnd();
  };
  /** 회전 한 칸: 시계(+1) / 반시계(-1) */
  const rotateStep = (delta: number) => {
    if (!active) return;
    const value = wrapSteps(Math.round(active.value) + delta);
    const next = rotateSelection(active.base, index, ids, value) as DocLike;
    onAnimate();
    onCommit(next);
    setTool({ ...active, value, last: next });
  };
  /** 간격 바로 정하기 (발안발 · 발발 · 발옆발 · 발옆옆발) */
  const spacingTo = (value: number) => {
    if (!active) return;
    const next = spaceTo(active.base, index, ids, value, active.anchor);
    onAnimate();
    onCommit(next);
    setTool({ ...active, value, last: next });
  };
  /** 간격 고르게 (기준 사람은 제자리) */
  const evenOut = () => {
    if (!active) return;
    const next = evenSpacing(doc, index, ids, active.anchor) as DocLike;
    if (next === doc) return;
    onAnimate();
    onCommit(next);
    const value = Math.round((selectionSpacing(next, index, ids) ?? active.value) * 20) / 20;
    setTool({ ...active, value, base: next, last: next });
  };
  const alignBy = (mode: string) => {
    if (!active) return;
    const next = alignSelection(doc, index, ids, mode) as DocLike;
    if (next === doc) return;
    onAnimate();
    onCommit(next);
    setTool({ ...active, base: next, last: next });
  };
  /** 기준 사람 고르기 (웹 <select>) */
  const anchorRef = useRef<ComponentRef<typeof View>>(null);
  const [anchorMenu, setAnchorMenu] = useState<{ x: number; y: number } | null>(null);
  const openAnchor = () => anchorRef.current?.measure((_x, _y, w, _h, left, top) => setAnchorMenu({ x: left + w / 2, y: top }));
  const anchorMenuEl =
    anchorMenu && active ? (
      <PopMenu
        x={anchorMenu.x}
        y={anchorMenu.y}
        label="간격 기준 사람"
        title="제자리에 둘 기준 사람"
        items={doc.dancers
          .filter((d) => ids.includes(d.id))
          .map((d) => ({
            key: d.id,
            label: d.name,
            checked: d.id === active.anchor,
            onPress: () => setTool({ ...active, anchor: d.id }),
          }))}
        onClose={() => setAnchorMenu(null)}
      />
    ) : null;

  const copy = () => {
    onCopy();
    setNotice(`${ids.length}명 위치 복사 · 다른 대형에서 붙여넣기`);
  };
  const paste = () => {
    onPaste();
    setNotice("복사한 위치로 옮겼어요");
  };

  const rounded = active ? Math.round(active.value) : 0;
  const valueLabel = !active
    ? ""
    : active.kind === "spacing"
      ? `${Number(active.value).toFixed(2)}m`
      : rounded === 0
        ? "제자리"
        : `${rounded > 0 ? "시계" : "반시계"} ${Math.abs(rounded)}칸`;

  /* ── 버튼 (웹 BarButton) ── */
  // '모양' 묶음: 간격 · 회전(두 명은 자리 바꾸기) · 정렬 · 프리셋(3명 이상) · 좌우 / 앞뒤 뒤집기
  const shapeBtns = (v: Variant): ReactNode[] => [
    <BarButton
      key="spacing"
      variant={v}
      icon="expand-outline"
      label="간격"
      on={active?.kind === "spacing"}
      onPress={() => toggleTool("spacing")}
    />,
    count === 2 ? (
      <BarButton
        key="swap"
        variant={v}
        icon="refresh-outline"
        label="자리 바꾸기"
        onPress={() => {
          onAnimate();
          onCommit(swapSelection(doc, index, ids));
        }}
      />
    ) : (
      <BarButton
        key="rotate"
        variant={v}
        icon="refresh-outline"
        label="회전"
        on={active?.kind === "rotate"}
        onPress={() => toggleTool("rotate")}
      />
    ),
    <BarButton
      key="align"
      variant={v}
      icon="reorder-three-outline"
      label="정렬"
      on={active?.kind === "align"}
      onPress={() => toggleTool("align")}
    />,
    count >= 3 ? <BarButton key="template" variant={v} icon="grid-outline" label="프리셋" onPress={onTemplate} /> : null,
    <BarButton
      key="flipX"
      variant={v}
      icon="swap-horizontal-outline"
      label="좌우 뒤집기"
      onPress={() => {
        onAnimate();
        onCommit(flipSelection(doc, index, ids, true));
      }}
    />,
    <BarButton
      key="flipY"
      variant={v}
      icon="swap-vertical-outline"
      label="앞뒤 뒤집기"
      onPress={() => {
        onAnimate();
        onCommit(flipSelection(doc, index, ids, false));
      }}
    />,
  ];
  // fixedW: mini 에서 칸을 나눠 채우지 않고 정해진 너비로 ('위치' 묶음 34 · 한 명일 때 40)
  const copyBtn = (v: Variant, fixedW?: number) => (
    <BarButton key="copy" variant={v} fixedW={fixedW} icon="copy-outline" label="위치 복사" onPress={copy} />
  );
  const pasteBtn = (v: Variant, fixedW?: number) => (
    <BarButton key="paste" variant={v} fixedW={fixedW} icon="clipboard-outline" label="위치 붙여넣기" disabled={!canPaste} onPress={paste} />
  );
  const dancerBtn = (v: Variant, fixedW?: number) => (
    <BarButton key="dancer" variant={v} fixedW={fixedW} btnRef={dancerBtnRef} icon="person-outline" label="댄서 설정" onPress={openDancer} />
  );

  /* ── 세부 조절 (웹 .fmSelBar__slider) ── */
  const renderPanel = (v: Variant) => {
    if (!active) return null;
    if (active.kind === "align") {
      const btns = ALIGN_MODES.map((m) => (
        <AlignBtn key={m.mode} label={m.label} fill={v === "dock"} onPress={() => alignBy(m.mode)} />
      ));
      if (v === "dock") {
        // .fmSelDock .fmSelBar__align: 2열 · 4px
        return (
          <Reveal from={-4} ms={140} style={styles.dockAlign}>
            <View style={styles.alignRow}>{btns.slice(0, 2)}</View>
            <View style={styles.alignRow}>{btns.slice(2)}</View>
          </Reveal>
        );
      }
      if (v === "strip") {
        return (
          <Reveal from={-4} ms={140} style={[styles.stripAlign, styles.stripPanel, styles.stripSurface]}>
            <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripAlignRow}>
              {btns}
            </ScrollView>
          </Reveal>
        );
      }
      // 좁은 화면(< 600, 폰 전체 보기)에선 줄바꿈 (웹 23-mobile-selection.css .fmSelBar__align)
      return (
        <Reveal from={-4} ms={140} style={[styles.floatingSubPill, narrow && styles.floatingSubPillWrap]}>
          {btns}
        </Reveal>
      );
    }

    const spacing = active.kind === "spacing";
    const body = spacing ? (
      // 간격: 위 줄 슬라이더, 아래 줄 기준 사람 · 바로 정하기
      <>
        <View style={styles.line}>
          <Text style={styles.sliderName}>간격</Text>
          <Slider
            style={styles.range}
            value={active.value}
            min={Math.min(SPACING.min, active.value)}
            max={Math.max(SPACING.max, active.value)}
            step={SPACING.step}
            onChange={slide}
            onEnd={slideEnd}
            label="옆 사람과의 간격"
          />
          <Text style={[styles.value, styles.valueSpacing]}>{valueLabel}</Text>
        </View>
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.lineOpts}>
          <View style={styles.anchor}>
            <Text style={styles.anchorLabel}>기준</Text>
            <Pressable
              ref={anchorRef}
              style={styles.anchorSelect}
              onPress={openAnchor}
              accessibilityRole="button"
              accessibilityLabel="간격 기준 사람"
            >
              <Text style={styles.anchorText} numberOfLines={1}>
                {doc.dancers.find((d) => d.id === active.anchor)?.name ??
                  doc.dancers.find((d) => ids.includes(d.id))?.name ??
                  ""}
              </Text>
              <Ionicons name="chevron-down" size={11} color={colors.textSub} />
            </Pressable>
          </View>
          {lineup === "uneven" ? (
            <AlignBtn label="간격 고르게" even onPress={evenOut} />
          ) : lineup === "even" ? (
            <View style={styles.presets} accessibilityLabel="간격 바로 정하기">
              {SPACING_PRESETS.map((p: { label: string; value: number }) => (
                <AlignBtn
                  key={p.label}
                  label={p.label}
                  on={Math.abs(active.value - p.value) < 0.01}
                  onPress={() => spacingTo(p.value)}
                />
              ))}
            </View>
          ) : null}
        </ScrollView>
      </>
    ) : (
      // 회전: 반시계 한 칸 · 슬라이더 · 값 · 시계 한 칸
      <>
        <StepBtn narrow={narrow} icon="refresh-outline" mirror label="반시계 방향으로 한 칸" onPress={() => rotateStep(-1)} />
        <Slider
          style={styles.range}
          value={active.value}
          min={-count}
          max={count}
          step={ROTATE_STEP}
          onChange={slide}
          onEnd={slideEnd}
          label="회전 칸 수"
        />
        <Text style={styles.value}>{valueLabel}</Text>
        <StepBtn narrow={narrow} icon="refresh-outline" label="시계 방향으로 한 칸" onPress={() => rotateStep(1)} />
      </>
    );
    const box =
      v === "dock"
        ? spacing
          ? styles.dockSpacing
          : styles.dockRotate
        : v === "strip"
          ? [spacing ? styles.dockSpacing : styles.dockRotate, styles.stripPanel, styles.stripSurface]
          : spacing
            ? styles.floatSpacing
            : [styles.floatRotate, v === "mini" && styles.floatRotateNarrow];
    return (
      <Reveal from={-4} ms={140} style={box}>
        {body}
        {anchorMenuEl}
      </Reveal>
    );
  };

  const noticeText = notice ? (
    <Text style={[styles.noticeText, narrow && styles.noticeTextNarrow, strip && !floating && styles.noticeTextStrip]} numberOfLines={1}>
      {notice}
    </Text>
  ) : null;

  if (floating && narrow) {
    // 폰 전체 보기: 좌우 8px 안쪽을 채우는 얇은 막대 (한 명이면 가운데에 작게)
    const w = multi ? undefined : 40;
    return (
      <View
        style={[styles.floatingWrap, styles.miniWrap, !multi && styles.miniWrapSingle, { bottom: lift }]}
        pointerEvents="box-none"
        accessibilityRole="toolbar"
        accessibilityLabel={`고른 ${count}명 메뉴`}
      >
        {notice ? (
          <Reveal from={8} ms={160} style={styles.noticeBox}>
            {noticeText}
          </Reveal>
        ) : null}
        {renderPanel("mini")}
        <View style={styles.miniBar}>
          <Text style={styles.miniCount}>{count}명</Text>
          {multi ? (
            <>
              {shapeBtns("mini")}
              <View style={styles.miniSep} />
            </>
          ) : null}
          <View style={styles.floatGroup} accessibilityLabel="위치">
            <Text style={styles.floatGroupName}>위치</Text>
            {copyBtn("mini", w ?? 34)}
            {pasteBtn("mini", w ?? 34)}
          </View>
          {dancerBtn("mini", w)}
        </View>
      </View>
    );
  }

  if (floating) {
    // 웹 12-selection.css + 14-focus.css: 안내 · 세부 조절 · 알약 막대 (가운데 정렬, 6px 간격)
    return (
      <View style={[styles.floatingWrap, { bottom: lift }]} pointerEvents="box-none">
        {notice ? (
          <Reveal from={8} ms={160} style={styles.noticeBox}>
            {noticeText}
          </Reveal>
        ) : null}
        {renderPanel("float")}
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.floatingBar}>
          <Text style={styles.floatingCount}>{count}명</Text>
          {multi ? (
            <>
              {shapeBtns("float")}
              <View style={styles.sep} />
            </>
          ) : null}
          <View style={styles.floatGroup} accessibilityLabel="위치">
            <Text style={styles.floatGroupName}>위치</Text>
            {copyBtn("float")}
            {pasteBtn("float")}
          </View>
          {dancerBtn("float")}
        </ScrollView>
      </View>
    );
  }

  if (strip) {
    // .fmSelDock--strip: 한 줄 (이름 · 칸 구분 없이 버튼만), 세부 조절 · 안내는 띠 위 6px 에 뜬다
    const panel = renderPanel("strip");
    return (
      <View style={styles.dockStrip} accessibilityRole="toolbar" accessibilityLabel={`고른 ${count}명 메뉴`}>
        {header}
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stripRow}>
          <Text style={styles.stripCount}>{count}명</Text>
          {multi ? shapeBtns("strip") : null}
          {copyBtn("strip")}
          {pasteBtn("strip")}
          {dancerBtn("strip")}
        </ScrollView>
        {notice ? (
          <View style={styles.stripFloat}>
            <Reveal from={8} ms={160} style={[styles.noticeBox, styles.stripSurface]}>
              {noticeText}
            </Reveal>
          </View>
        ) : null}
        {panel ? <View style={styles.stripFloat}>{panel}</View> : null}
      </View>
    );
  }

  // .fmSelDock (폰 세로): 안내 · 세부 조절 · 버튼 칸 (10px 간격)
  return (
    <View style={styles.dock} accessibilityRole="toolbar" accessibilityLabel={`고른 ${count}명 메뉴`}>
      {header}
      <View style={styles.bar}>
        {notice ? (
          <Reveal from={8} ms={160} style={styles.noticeBox}>
            {noticeText}
          </Reveal>
        ) : null}
        {renderPanel("dock")}
        <View style={styles.dockRow}>
          <Text style={styles.dockCount}>{count}명</Text>
          {multi ? (
            <Section title="모양" cols={4}>
              {shapeBtns("dock")}
            </Section>
          ) : null}
          {/* 위치 · 댄서는 버튼이 적으니 한 줄에 나란히 (1~2열 · 3~4열) */}
          <View style={styles.dockPair}>
            <Section title="위치" cols={2} fill>
              {copyBtn("dock")}
              {pasteBtn("dock")}
            </Section>
            <Section title="댄서" cols={2} fill>
              {dancerBtn("dock")}
            </Section>
          </View>
        </View>
      </View>
    </View>
  );
});

/** 폰 세로 도크 묶음: 제목(.fmSelBar__catName / groupName) + cols 열 버튼 칸 (빈 칸은 채워 너비를 맞춘다) */
function Section({ title, cols, fill = false, children }: { title: string; cols: number; fill?: boolean; children: ReactNode }) {
  const items = Children.toArray(children);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return (
    <View style={fill ? styles.sectionFill : styles.section} accessibilityLabel={title}>
      <Text style={styles.sectionName} importantForAccessibility="no" accessibilityElementsHidden>
        {title}
      </Text>
      {rows.map((row, r) => (
        <View key={r} style={styles.gridRow}>
          {row}
          {Array.from({ length: cols - row.length }, (_, k) => (
            <View key={`pad${k}`} style={styles.gridPad} />
          ))}
        </View>
      ))}
    </View>
  );
}

function BarButton({
  variant,
  icon,
  label,
  on,
  disabled,
  onPress,
  btnRef,
  fixedW,
}: {
  variant: Variant;
  icon: IconName;
  label: string;
  on?: boolean;
  disabled?: boolean;
  onPress: () => void;
  btnRef?: Ref<ComponentRef<typeof View>>;
  fixedW?: number;
}) {
  const mini = variant === "mini";
  const box = mini
    ? [styles.miniBtn, fixedW ? { width: fixedW } : styles.miniBtnGrow]
    : variant === "dock"
      ? styles.dockBtn
      : variant === "strip"
        ? styles.stripBtn
        : styles.floatBtn;
  const text = variant === "dock" ? styles.dockLabel : variant === "strip" ? styles.stripLabel : styles.floatBtnLabel;
  // .fmSelDock .fmSelBar__icon 1.25rem · strip 1rem · 떠 있는 막대 1.15rem (좁은 화면 1.05rem)
  const size = variant === "dock" ? 20 : variant === "strip" ? 16 : mini ? 17 : 18;
  return (
    <Pressable
      ref={btnRef}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on, disabled: !!disabled }}
      style={({ pressed }) => [box, on && styles.btnOn, disabled && styles.btnDisabled, pressed && !disabled && styles.btnPressed]}
    >
      <Ionicons name={icon} size={size} color={on ? colors.bg : colors.text} />
      {mini ? null : (
        <Text style={[text, on && styles.btnOnText]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** .fmSelBar__alignBtn (정렬 · 간격 고르게 · 발안발 등) */
function AlignBtn({
  label,
  on,
  even,
  fill,
  onPress,
}: {
  label: string;
  on?: boolean;
  even?: boolean;
  fill?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.alignBtn,
        fill && styles.alignBtnFill,
        even && styles.alignBtnEven,
        on && styles.btnOn,
        pressed && styles.alignBtnPressed,
      ]}
    >
      <Text style={[styles.alignBtnText, on && styles.btnOnText]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** .fmSelBar__step: 둥근 한 칸 버튼 (32px, 폰 28px) */
function StepBtn({
  icon,
  label,
  mirror,
  narrow,
  onPress,
}: {
  icon: IconName;
  label: string;
  mirror?: boolean;
  narrow: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [narrow ? styles.stepNarrow : styles.step, pressed && styles.stepPressed]}
    >
      <Ionicons name={icon} size={17} color={colors.text} style={mirror ? styles.mirror : undefined} />
    </Pressable>
  );
}

const STRIP_SHADOW = "0 0 0 1px rgba(236,236,238,0.1), 0 12px 28px -14px rgba(0,0,0,0.6)";

const styles = StyleSheet.create({
  /* ── 떠 있는 막대 (12-selection.css · 14-focus.css) ── */
  floatingWrap: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 12,
    alignItems: "center",
    gap: 6,
    zIndex: 10,
  },
  // .fmSelBar__slider.fmSelBar__align: 알약 · 4px
  floatingSubPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    padding: 4,
    borderRadius: radius.pill,
    backgroundColor: "rgba(24,24,26,0.94)",
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.1)",
  },
  // @media (max-width: 599px) .fmSelBar__align: flex-wrap · 가운데 · 22px
  floatingSubPillWrap: {
    flexWrap: "wrap",
    justifyContent: "center",
    borderRadius: 22,
    maxWidth: "100%",
  },
  // .fmSelBar__slider.fmSelBar__spacing: min(420px, 100%) · 6/12/8 · 18px
  floatSpacing: {
    width: "100%",
    maxWidth: 420,
    gap: 4,
    paddingTop: 6,
    paddingHorizontal: 12,
    paddingBottom: 8,
    borderRadius: 18,
    backgroundColor: "rgba(24,24,26,0.94)",
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.1)",
  },
  // .fmSelBar__slider (회전): min(360px, 100%) · 6/10 · 8px 간격 · 알약
  floatRotate: {
    width: "100%",
    maxWidth: 360,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: "rgba(24,24,26,0.94)",
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.1)",
  },
  floatingBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    padding: 4,
    borderRadius: radius.pill,
    backgroundColor: "rgba(24,24,26,0.94)",
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.1)",
  },
  // .fmSelBar__count: 0 8px 0 10px · 0.75rem · 700 · 흐린 글자
  floatingCount: { color: colors.textSub, fontSize: 12, fontWeight: "700", paddingLeft: 10, paddingRight: 8 },
  // .fmSelBar__btn: 최소 54px · 6/8/5 · 알약(14-focus) · 아이콘-글자 2px
  floatBtn: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 54,
    paddingTop: 6,
    paddingHorizontal: 8,
    paddingBottom: 5,
    borderRadius: radius.pill,
    gap: 2,
  },
  floatBtnLabel: { color: colors.text, fontSize: 11, fontWeight: "600" },
  // .fmSelBar__sep: 1 x 28 · 좌우 4px
  sep: { width: 1, height: 28, backgroundColor: "rgba(236,236,238,0.12)", marginHorizontal: 4 },
  // .fmSelBar__group: '위치' 이름표 + 복사 · 붙여넣기를 한 알약에 (0 2px 0 8px · ink 0.06)
  floatGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingLeft: 8,
    paddingRight: 2,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.06)",
  },
  floatGroupName: { color: colors.textSub, fontSize: 11, fontWeight: "700" },

  /* ── 좁은 화면(< 600)의 떠 있는 막대: @media (max-width: 599px) ── */
  // .fmSelBar: 좌우 8 · 아래 8 · 칸을 채움 (.fmSelBar--single 은 가운데)
  // (웹 전체 보기는 아래 재생 알약을 피해 96 이지만, 앱은 재생 조절이 무대 밖 아래 줄이라 8 그대로)
  miniWrap: { left: 8, right: 8, bottom: 8, alignItems: "stretch" },
  miniWrapSingle: { alignItems: "center" },
  // .fmSelBar__row: 줄바꿈 · 가운데 · 3px 안쪽 · 2px 간격 · 22px 둥글기
  miniBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    padding: 3,
    borderRadius: 22,
    backgroundColor: "rgba(24,24,26,0.94)",
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.1)",
  },
  // .fmSelBar__count: 0 6px 0 8px · 0.6875rem
  miniCount: { color: colors.textSub, fontSize: 11, fontWeight: "700", paddingLeft: 8, paddingRight: 6 },
  // .fmSelBar__btn: 높이 34 · 최소 34 · 알약
  miniBtn: { height: 34, minWidth: 34, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  miniBtnGrow: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  // .fmSelBar__sep: 1 x 20 · 좌우 2px
  miniSep: { width: 1, height: 20, backgroundColor: "rgba(236,236,238,0.12)", marginHorizontal: 2 },
  // .fmSelBar__slider: 너비 채움 · 3/8
  floatRotateNarrow: { maxWidth: "100%", paddingVertical: 3, paddingHorizontal: 8 },

  /* ── 안내 (.fmSelBar__notice): 글자색 바탕 알약 · 6/12 · 0.75rem(폰 0.6875rem) 600 ── */
  noticeBox: {
    alignSelf: "center",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
  },
  noticeText: { color: colors.bg, fontSize: 12, fontWeight: "600" },
  noticeTextNarrow: { fontSize: 11 },
  // 띠 위에 뜬 안내는 면 색 바탕이라 밝은 글자 (웹 CSS 는 바탕만 바꾸고 글자색을 그대로 둬서 안 보인다)
  noticeTextStrip: { color: colors.text },

  /* ── 폰 세로 도크 (.fmSelDock) ── */
  dock: {
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderColor: "rgba(236,236,238,0.1)",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 12,
  },
  // .fmSelDock .fmSelBar: 안내 · 세부 조절 · 버튼 칸 사이 10px
  bar: { gap: 10 },
  // .fmSelDock .fmSelBar__slider: 8/12 · 14px · ink 0.06 (간격은 세로 두 줄 4px)
  dockSpacing: {
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "rgba(236,236,238,0.06)",
  },
  dockRotate: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "rgba(236,236,238,0.06)",
  },
  // .fmSelDock .fmSelBar__align: 2열 그리드 · 4px
  dockAlign: { gap: 4, padding: 4, borderRadius: 14, backgroundColor: "rgba(236,236,238,0.06)" },
  alignRow: { flexDirection: "row", gap: 4 },
  // .fmSelDock:not(--strip) .fmSelBar__row: 묶음 사이 12px
  dockRow: { gap: 12 },
  // .fmSelDock .fmSelBar__count: 전체 줄 · 0 2px · 0.8125rem · 700 · 흐린 글자
  dockCount: { paddingHorizontal: 2, color: colors.textSub, fontSize: 13, fontWeight: "700" },
  // .fmSelBar__cat / __group: 제목 + 버튼 칸 6px
  section: { gap: 6 },
  sectionFill: { flex: 1, gap: 6 },
  // :is(.fmSelBar__catName, .fmSelBar__groupName): 0 2px · 0.6875rem · 700 · 흐린 글자
  sectionName: { paddingHorizontal: 2, color: colors.textSub, fontSize: 11, fontWeight: "700" },
  gridRow: { flexDirection: "row", gap: 6 },
  gridPad: { flex: 1 },
  dockPair: { flexDirection: "row", gap: 6 },
  // .fmSelDock .fmSelBar__btn: 10/4/8 · 14px · ink 0.06 · 아이콘 20px · 글자 11px
  dockBtn: {
    flex: 1,
    minWidth: 0,
    paddingTop: 10,
    paddingHorizontal: 4,
    paddingBottom: 8,
    borderRadius: 14,
    backgroundColor: "rgba(236,236,238,0.06)",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  dockLabel: { maxWidth: "100%", color: colors.text, fontSize: 11, fontWeight: "600" },

  /* ── 폰 가로 띠 (.fmSelDock--strip) ── */
  // 위 테두리는 바깥 칸(selDockStrip)이 그린다
  dockStrip: {
    backgroundColor: colors.bg,
    borderTopWidth: 0,
    paddingTop: 4,
    paddingBottom: 4,
    paddingHorizontal: 12,
  },
  stripRow: { flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  // .fmSelDock--strip .fmSelBar__count: 0 6px · 0.8125rem
  stripCount: { paddingHorizontal: 6, color: colors.textSub, fontSize: 13, fontWeight: "700" },
  // .fmSelDock--strip .fmSelBar__btn: 최소 52px · 5/8/4 · 12px · 아이콘-글자 1px (바탕 ink 0.06)
  stripBtn: {
    minWidth: 52,
    paddingTop: 5,
    paddingHorizontal: 8,
    paddingBottom: 4,
    borderRadius: 12,
    backgroundColor: "rgba(236,236,238,0.06)",
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
  },
  // 0.625rem
  stripLabel: { color: colors.text, fontSize: 10, fontWeight: "600" },
  // 띠 위 6px: 가운데 · 좌우 12px 안쪽
  stripFloat: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: "100%",
    paddingBottom: 6,
    alignItems: "center",
    pointerEvents: "box-none",
  },
  // width: min(420px, 100% - 24px)
  stripPanel: { width: "100%", maxWidth: 420 },
  // color-mix(surface 94%) + 옅은 테두리 · 그림자
  stripSurface: { backgroundColor: "rgba(24,24,26,0.94)", boxShadow: STRIP_SHADOW },
  stripAlign: { padding: 4, borderRadius: 14 },
  stripAlignRow: { flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },

  /* ── 버튼 상태 ── */
  btnOn: { backgroundColor: colors.text },
  btnOnText: { color: colors.bg },
  btnDisabled: { opacity: 0.35 },
  // 18-motion.css :active → scale(0.94)
  btnPressed: { transform: [{ scale: 0.94 }] },

  /* ── 세부 조절 안 ── */
  line: { flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 },
  // .fmSelBar__sliderName: 0.75rem · 700 · 흐린 글자
  sliderName: { color: colors.textSub, fontSize: 12, fontWeight: "700" },
  // .fmSelBar__range
  range: { flex: 1, minWidth: 100, height: 28 },
  // .fmSelBar__value: 0.8125rem · 700 · 고정폭 숫자
  valueSpacing: { minWidth: 52 },
  value: {
    minWidth: 72,
    textAlign: "right",
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  step: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(236,236,238,0.07)",
    alignItems: "center",
    justifyContent: "center",
  },
  stepNarrow: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(236,236,238,0.07)",
    alignItems: "center",
    justifyContent: "center",
  },
  stepPressed: { backgroundColor: "rgba(236,236,238,0.13)" },
  mirror: { transform: [{ scaleX: -1 }] },
  // .fmSelBar__line--opts: 양 끝 정렬 · 넘치면 옆으로
  lineOpts: { flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  // .fmSelBar__anchor: '기준' + 고르기 (4px)
  anchor: { flexDirection: "row", alignItems: "center", gap: 4 },
  anchorLabel: { color: colors.textSub, fontSize: 12 },
  // .fmSelBar__anchor select: 최대 96px · 4/6 · 테두리 · 8px
  anchorSelect: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    maxWidth: 96,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
  },
  anchorText: { flexShrink: 1, color: colors.text, fontSize: 12 },
  presets: { flexDirection: "row", gap: 2 },
  // .fmSelBar__alignBtn: 6/10 · 알약 · 투명 · 0.75rem 700
  alignBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  alignBtnFill: { flex: 1 },
  // .fmSelBar__even: 흐린 테두리
  alignBtnEven: { borderWidth: 1, borderColor: colors.textSub },
  alignBtnPressed: { backgroundColor: "rgba(236,236,238,0.14)" },
  alignBtnText: { color: colors.text, fontSize: 12, fontWeight: "700" },
});
