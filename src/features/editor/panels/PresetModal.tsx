import Ionicons from "@expo/vector-icons/Ionicons";
import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { MODAL_PROPS } from "@/lib/dialogs";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { colors } from "@/lib/theme";
import {
  SPACING_PRESETS,
  assignSpots,
  centerSpotsOn,
  presetCatalog,
  sidePositions,
  spaceSpots,
  spotsSpacingEven,
  spreadSpots,
} from "@/model/formationModel";
import { fixedFrames } from "@/model/stageFrames";
import type { ChoreoDoc, Dancer, Point, StageSpec } from "@/model/types";
import { Stage } from "../stage/Stage";
import { STAGE_ZOOM_STEP, createStageView } from "../stage/stageView";
import { ZoomValue } from "../stage/ZoomValue";
import { Formation3DView } from "../stage3d/Formation3DView";

type Props = {
  visible: boolean;
  doc: Pick<ChoreoDoc, "stage" | "dancers">;
  basePositions: Record<string, Point>;
  baseLabel?: string;
  flipped: boolean;
  /** 편집 화면이 3D 보기면 미리보기도 3D 로 시작 */
  view3d?: boolean;
  /** 지정되면 "고른 사람 프리셋 배치" 모드 */
  onlyIds?: string[] | null;
  onConfirm: (positions: Record<string, Point>) => void;
  onClose: () => void;
};

type CatalogItem = { key: string; presetLabel: string; label?: string; spots: Point[] };
type CatalogCategory = { id: string; label: string; items: CatalogItem[] };

const SPACING_MIN = 10;
const SPACING_MAX = 300;
const SPACING_STEP = 10;
const EMPTY_IDS: string[] = [];
const noop = () => {};
const presetIdOf = (key: string | null) => String(key ?? "").split(":")[0];

function PresetThumb({ spots, active }: { spots: Point[]; active: boolean }) {
  if (spots.length === 0) return <Svg width={56} height={50} />;
  const xs = spots.map((p) => p.x);
  const ys = spots.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY, 1.5);
  const r = span * 0.068;
  const pad = r * 2.2;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const half = span / 2 + pad;
  return (
    <Svg width={56} height={50} viewBox={`${cx - half} ${cy - half} ${half * 2} ${half * 2}`}>
      {spots.map((p, i) => (
        <Circle key={i} cx={p.x} cy={p.y} r={r} fill={active ? colors.bg : colors.text} />
      ))}
    </Svg>
  );
}

/**
 * 웹 PresetModal.jsx + 16-preset.css 이식:
 * - PC/패드(width >= 820): 가운데 둥근 다이얼로그(max 980×720) · 좌(큰 무대 미리보기) / 우(모양·댄서 설정) 2단
 * - 폰(width < 820): 위 미리보기 / 아래 고르기 (폭 599 까지는 아래에서 올라오는 94% 시트, 그 위는 가운데 창)
 * - 폰 가로: 높이가 모자라 2단으로 나누고, 단추(취소 · 추가)는 제목 줄에 둔다
 */
export function PresetModal({
  visible,
  doc,
  basePositions,
  baseLabel = "이전 대형",
  flipped,
  view3d = false,
  onlyIds = null,
  onConfirm,
  onClose,
}: Props) {
  const { width, height, wide, land } = useEditorLayout();
  const bars = useBarInsets();
  const columns = wide || land;
  // 좁은 폰 가로는 세 장이 한 줄에 들어가지 않는다
  const pairs = land && width < 728;
  // 가운데 다이얼로그: 폭 600 이상 · 폰 가로 (아래 시트는 10-sheets.css @media max-width: 599px 에서만)
  const centered = columns || width >= 600;

  const [joinedIds, setJoinedIds] = useState<string[]>(() => onlyIds ?? doc.dancers.map((d) => d.id));
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [itemKey, setItemKey] = useState<string | null>(null);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [show3d, setShow3d] = useState(view3d);
  // 미리보기 무대도 핀치 · 끌기로 확대 · 이동 (웹 FormationStage 그대로)
  const [previewView] = useState(createStageView);
  const [compare, setCompare] = useState(true);
  const [spacing, setSpacing] = useState(100);
  const [gapTarget, setGapTarget] = useState<number | null>(null);
  const [dancerView, setDancerView] = useState(false);

  const joinedSet = useMemo(() => new Set(onlyIds ?? joinedIds), [onlyIds, joinedIds]);
  const joined = useMemo(() => doc.dancers.filter((d) => joinedSet.has(d.id)), [doc.dancers, joinedSet]);
  const left = useMemo(() => doc.dancers.filter((d) => !joinedSet.has(d.id)), [doc.dancers, joinedSet]);
  const withSides = !onlyIds && left.length > 0 && joined.length > 0;
  const allJoined = joined.length === doc.dancers.length;

  const catalog = useMemo(
    () => presetCatalog(joined.length, doc.stage, { withSides }) as CatalogCategory[],
    [joined.length, doc.stage, withSides],
  );

  const allItems = useMemo(() => catalog.flatMap((c) => c.items), [catalog]);
  const fallbackCategory = catalog.find((c) => c.id === categoryId) ?? catalog[0];
  const item =
    allItems.find((i) => i.key === itemKey) ??
    allItems.find((i) => presetIdOf(i.key) === presetIdOf(itemKey)) ??
    fallbackCategory?.items[0] ??
    null;
  const category = catalog.find((c) => item && c.items.includes(item)) ?? fallbackCategory;
  // 웹 PresetModal.jsx 그대로: 누른 사람을 센터로, 빈 곳을 누르면 센터 풀기
  const pickCenter = (id: string | null) => setCenterId(id && joinedSet.has(id) ? id : null);
  const activeCenterId = centerId && joinedSet.has(centerId) ? centerId : null;
  const selectedIds = useMemo(() => (activeCenterId ? [activeCenterId] : EMPTY_IDS), [activeCenterId]);

  const positions = useMemo<Record<string, Point>>(() => {
    if (!item) return basePositions;
    let spots = (
      gapTarget
        ? spaceSpots(item.spots, gapTarget, doc.stage)
        : spreadSpots(item.spots, spacing / 100, doc.stage)
    ) as Point[];
    if (onlyIds) {
      const pts = joined.map((d) => basePositions[d.id]).filter(Boolean);
      if (pts.length > 0) {
        const c = {
          x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
          y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
        };
        spots = centerSpotsOn(spots, c, doc.stage) as Point[];
      }
    }
    return {
      ...basePositions,
      ...(onlyIds ? {} : (sidePositions(left, doc.stage, basePositions) as Record<string, Point>)),
      ...(assignSpots as (
        s: Point[],
        d: Dancer[],
        st: StageSpec,
        ref: Record<string, Point>,
        c: string | null,
      ) => Record<string, Point>)(spots, joined, doc.stage, basePositions, activeCenterId),
    };
  }, [item, joined, left, doc.stage, basePositions, activeCenterId, spacing, gapTarget, onlyIds]);
  const frames = useMemo(() => fixedFrames(positions), [positions]);

  const gapEven = Boolean(item && spotsSpacingEven(item.spots));
  const stepSpacing = (d: number) => {
    const from = gapTarget ? 100 : spacing;
    setGapTarget(null);
    setSpacing(Math.min(SPACING_MAX, Math.max(SPACING_MIN, from + d)));
  };

  const toggleJoined = (id: string) => {
    setJoinedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const itemTitle = item ? [item.presetLabel, item.label].filter(Boolean).join(" · ") : "—";
  const centerName = activeCenterId ? doc.dancers.find((d) => d.id === activeCenterId)?.name : null;

  const blocked = !item || joined.length === 0;
  const actions = (
    <>
      <Pressable style={[styles.footBtn, columns && styles.footBtnWide, land && styles.headBtn]} onPress={onClose}>
        <Text style={styles.footBtnText}>취소</Text>
      </Pressable>
      <Pressable
        style={[
          styles.footBtn,
          styles.footBtnPrimary,
          columns && styles.footBtnPrimaryWide,
          land && styles.headBtn,
          blocked && { opacity: 0.4 },
        ]}
        disabled={blocked}
        onPress={() => {
          onConfirm(positions);
          onClose();
        }}
      >
        <Text style={styles.footBtnPrimaryText}>{onlyIds ? "이렇게 배치" : "이 대형 추가"}</Text>
      </Pressable>
    </>
  );

  // 가운데 창은 시스템 막대 · 노치를 뺀 자리 안에 (안드로이드 가로 화면은 조작 막대가 옆에 온다)
  const [padV, padH] = land ? [4, 12] : [16, 16];
  const centerPad = {
    paddingTop: padV + bars.top,
    paddingBottom: padV + bars.bottom,
    paddingLeft: padH + bars.left,
    paddingRight: padH + bars.right,
  };
  const dialogStyle = land
    ? {
        // 21-landscape.css .fmPreset { padding: 4px 12px } · .fmPs { width min(980px, 100%) · height min(720px, 100dvh - 24px) }
        width: Math.min(980, width - 24),
        height: Math.min(720, height - 24),
        ...FIT,
        borderRadius: 22,
      }
    : centered
    ? {
        width: Math.min(980, width - 32),
        height: Math.min(720, height - 32),
        ...FIT,
        borderRadius: 22,
      }
    : {
        width: "100%" as const,
        height: Math.round(height * 0.94),
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
      };

  return (
    <Modal visible={visible} transparent animationType={centered ? "fade" : "slide"} onRequestClose={onClose} {...MODAL_PROPS}>
      <View style={[styles.backdrop, centered ? [styles.backdropCenter, centerPad] : styles.backdropBottom]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.dialog, dialogStyle]}>
          {/* 헤더 (.fmPs__head) */}
          <View style={styles.head}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{onlyIds ? "고른 사람 프리셋 배치" : "프리셋으로 대형 추가"}</Text>
              <Text style={styles.titleCount}>{joined.length}명 참여</Text>
            </View>
            {land ? (
              actions
            ) : (
              <Pressable style={styles.closeBtn} onPress={onClose} hitSlop={8}>
                <Ionicons name="close" size={19} color={colors.text} />
              </Pressable>
            )}
          </View>

          {doc.dancers.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>먼저 댄서를 추가해 주세요.</Text>
            </View>
          ) : (
            <View style={[styles.body, columns && styles.bodyWide]}>
              {/* 왼쪽(PC/패드 · 폰 가로) · 위(폰): 큰 무대 미리보기 + 간격 + 캡션 */}
              <View style={[styles.previewCol, columns && styles.previewColWide]}>
                <View style={[styles.stageBox, columns ? styles.stageBoxWide : styles.stageBoxNarrow]}>
                  {show3d ? (
                    <Formation3DView
                      stage={doc.stage}
                      dancers={doc.dancers}
                      frames={frames}
                      ghost={compare ? basePositions : null}
                      selectedIds={selectedIds}
                      onSelect={pickCenter}
                    />
                  ) : (
                    <Stage
                      stage={doc.stage}
                      dancers={doc.dancers}
                      frames={frames}
                      ghost={compare ? basePositions : null}
                      curves={null}
                      selectedIds={selectedIds}
                      view={previewView}
                      flipped={flipped}
                      editable={false}
                      multiSelectMode={false}
                      onSelectionChange={(ids) => pickCenter(ids[0] ?? null)}
                      onDragMove={noop}
                      onDragEnd={noop}
                    />
                  )}
                  {/* .fmPs__view3d */}
                  <Pressable
                    style={[styles.view3d, show3d && styles.view3dOn]}
                    onPress={() => setShow3d((v) => !v)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: show3d }}
                    accessibilityLabel="3D 로 보기"
                  >
                    <Ionicons name="cube-outline" size={13} color={show3d ? colors.bg : colors.text} />
                    <Text style={[styles.view3dText, show3d && styles.view3dTextOn]}>3D</Text>
                  </Pressable>

                  {/* 미리보기 오른쪽 아래: 확대 · 축소 (웹 FormationStage .fmZoom 그대로, 전체 보기 버튼은 처음 화면) */}
                  {show3d ? null : (
                    <View style={styles.zoomPill}>
                      <Pressable
                        style={styles.zoomBtn}
                        onPress={() => previewView.zoomBy(1 / STAGE_ZOOM_STEP)}
                        accessibilityLabel="축소"
                      >
                        <Ionicons name="remove" size={15} color={colors.text} />
                      </Pressable>
                      <Pressable onPress={previewView.reset} accessibilityHint="무대 전체 보기">
                        <ZoomValue store={previewView} style={styles.zoomVal} />
                      </Pressable>
                      <Pressable
                        style={styles.zoomBtn}
                        onPress={() => previewView.zoomBy(STAGE_ZOOM_STEP)}
                        accessibilityLabel="확대"
                      >
                        <Ionicons name="add" size={15} color={colors.text} />
                      </Pressable>
                      <Pressable style={styles.zoomBtn} onPress={previewView.reset} accessibilityLabel="무대 전체 보기">
                        <Ionicons name="scan-outline" size={14} color={colors.text} />
                      </Pressable>
                    </View>
                  )}

                  {/* 미리보기 왼쪽 아래: 간격 좁히기 · 넓히기 (.fmPs__spread) */}
                  <View style={styles.spreadPill}>
                    <Pressable
                      style={[styles.spreadBtn, !gapTarget && spacing <= SPACING_MIN && { opacity: 0.35 }]}
                      disabled={!gapTarget && spacing <= SPACING_MIN}
                      onPress={() => stepSpacing(-SPACING_STEP)}
                    >
                      <Ionicons name="contract-outline" size={15} color={colors.text} />
                    </Pressable>
                    <Pressable
                      style={styles.spreadValBtn}
                      disabled={spacing === 100 && !gapTarget}
                      onPress={() => {
                        setSpacing(100);
                        setGapTarget(null);
                      }}
                    >
                      <Text
                        style={[
                          styles.spreadVal,
                          spacing === 100 && !gapTarget && { color: colors.textSub },
                        ]}
                      >
                        {gapTarget ? `${gapTarget}m` : `${spacing}%`}
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[styles.spreadBtn, !gapTarget && spacing >= SPACING_MAX && { opacity: 0.35 }]}
                      disabled={!gapTarget && spacing >= SPACING_MAX}
                      onPress={() => stepSpacing(SPACING_STEP)}
                    >
                      <Ionicons name="expand-outline" size={15} color={colors.text} />
                    </Pressable>
                  </View>
                </View>

                {/* 가로 간격 프리셋 (.fmPs__gaps) */}
                {gapEven ? (
                  <View style={styles.gapsPill}>
                    {SPACING_PRESETS.map((sp: { label: string; value: number }) => {
                      const on = gapTarget === sp.value;
                      return (
                        <Pressable
                          key={sp.label}
                          style={[styles.gapBtn, on && styles.gapBtnOn]}
                          onPress={() => setGapTarget(on ? null : sp.value)}
                        >
                          <Text style={[styles.gapText, on && styles.gapTextOn]}>{sp.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                {/* 캡션 + 이전 대형과 비교 토글 (.fmPs__caption) */}
                <View style={styles.captionRow}>
                  <Text style={styles.captionText} numberOfLines={1}>
                    {compare ? <Text style={styles.captionFrom}>{baseLabel} → </Text> : null}
                    <Text style={styles.captionStrong}>{itemTitle}</Text>
                  </Text>
                  <Pressable
                    style={[styles.compareBtn, compare && styles.compareBtnOn]}
                    onPress={() => setCompare((v) => !v)}
                  >
                    <Text style={[styles.compareText, compare && styles.compareTextOn]}>이전 대형과 비교</Text>
                  </Pressable>
                </View>
              </View>

              {/* 오른쪽(PC/패드 · 폰 가로) · 아래(폰): 모양 고르기 / 댄서 설정 서브뷰 */}
              <ScrollView
                style={styles.controlsCol}
                contentContainerStyle={styles.controlsContent}
                showsVerticalScrollIndicator={false}
              >
                {dancerView && !onlyIds ? (
                  <View style={styles.subWrap}>
                    <Pressable style={styles.backBtn} onPress={() => setDancerView(false)}>
                      <Ionicons name="chevron-back" size={18} color={colors.text} />
                      <Text style={styles.backBtnText}>댄서 설정</Text>
                    </Pressable>

                    <View style={styles.sectionCard}>
                      <View style={styles.labelRow}>
                        <Text style={styles.secLabel}>
                          참여 인원 <Text style={styles.secLabelMuted}>{joined.length}/{doc.dancers.length}</Text>
                        </Text>
                        <Pressable
                          style={styles.linkPill}
                          onPress={() =>
                            setJoinedIds(allJoined ? [] : doc.dancers.map((d) => d.id))
                          }
                        >
                          <Text style={styles.linkPillText}>{allJoined ? "모두 빼기" : "모두 넣기"}</Text>
                        </Pressable>
                      </View>
                      <View style={styles.chipsWrap}>
                        {doc.dancers.map((d) => {
                          const on = joinedSet.has(d.id);
                          return (
                            <Pressable
                              key={d.id}
                              style={[
                                styles.personChip,
                                on && { backgroundColor: "rgba(255,255,255,0.12)", borderColor: d.color },
                              ]}
                              onPress={() => toggleJoined(d.id)}
                            >
                              <View style={[styles.chipDot, { backgroundColor: d.color, opacity: on ? 1 : 0.45 }]} />
                              <Text style={[styles.personChipText, on && styles.personChipTextOn]}>{d.name}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                      {!allJoined && joined.length > 0 ? (
                        <Text style={styles.hint}>빠진 사람은 무대 양쪽 끝에 배치</Text>
                      ) : null}
                    </View>

                    {joined.length > 1 ? (
                      <View style={styles.sectionCard}>
                        <Text style={styles.secLabel}>센터</Text>
                        <View style={styles.chipsWrap}>
                          <Pressable
                            style={[
                              styles.personChip,
                              !activeCenterId && {
                                backgroundColor: "rgba(255,255,255,0.12)",
                                borderColor: colors.text,
                              },
                            ]}
                            onPress={() => setCenterId(null)}
                          >
                            <Text style={[styles.personChipText, !activeCenterId && styles.personChipTextOn]}>
                              정하지 않음
                            </Text>
                          </Pressable>
                          {joined.map((d) => {
                            const on = activeCenterId === d.id;
                            return (
                              <Pressable
                                key={d.id}
                                style={[
                                  styles.personChip,
                                  on && { backgroundColor: "rgba(255,255,255,0.12)", borderColor: d.color },
                                ]}
                                onPress={() => setCenterId(on ? null : d.id)}
                              >
                                <View style={[styles.chipDot, { backgroundColor: d.color, opacity: on ? 1 : 0.45 }]} />
                                <Text style={[styles.personChipText, on && styles.personChipTextOn]}>{d.name}</Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <>
                    <View style={styles.sectionCard}>
                      {catalog.length === 0 ? (
                        <Text style={styles.hint}>참여할 사람을 한 명 이상 골라 주세요.</Text>
                      ) : (
                        <>
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.catsRow}
                          >
                            {catalog.map((cat) => {
                              const on = category?.id === cat.id;
                              return (
                                <Pressable
                                  key={cat.id}
                                  style={[styles.catPill, on && styles.catPillOn]}
                                  onPress={() => {
                                    setCategoryId(cat.id);
                                    if (cat.items[0]) setItemKey(cat.items[0].key);
                                  }}
                                >
                                  <Text style={[styles.catText, on && styles.catTextOn]}>{cat.label}</Text>
                                  <Text style={[styles.catCount, on && styles.catTextOn]}>{cat.items.length}</Text>
                                </Pressable>
                              );
                            })}
                          </ScrollView>

                          <View style={styles.grid}>
                            {(category?.items ?? []).map((opt) => {
                              const on = item?.key === opt.key;
                              return (
                                <Pressable
                                  key={opt.key}
                                  style={[styles.card, pairs && styles.cardPair, on && styles.cardOn]}
                                  onPress={() => setItemKey(opt.key)}
                                >
                                  <PresetThumb spots={opt.spots} active={on} />
                                  <Text style={[styles.cardName, on && styles.cardTextOn]} numberOfLines={1}>
                                    {opt.presetLabel}
                                  </Text>
                                  {opt.label ? (
                                    <Text style={[styles.cardSub, on && styles.cardSubOn]} numberOfLines={2}>
                                      {opt.label}
                                    </Text>
                                  ) : null}
                                </Pressable>
                              );
                            })}
                          </View>
                        </>
                      )}
                    </View>

                    {!onlyIds ? (
                      <Pressable style={[styles.sectionCard, styles.moreCard]} onPress={() => setDancerView(true)}>
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={styles.secLabel}>댄서 설정</Text>
                          <Text style={styles.hint}>
                            {joined.length}/{doc.dancers.length}명 참여 · 센터 {centerName ?? "자동"}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.textSub} />
                      </Pressable>
                    ) : null}
                  </>
                )}
              </ScrollView>
            </View>
          )}

          {/* 하단 푸터 (.fmPs__foot): 취소 + 이 대형 추가 */}
          {land ? null : (
            <View style={[styles.foot, columns && styles.footWide, !centered && { paddingBottom: 12 + bars.bottom }]}>{actions}</View>
          )}
        </View>
      </View>
    </Modal>
  );
}

/** 가운데 창: 여백을 뺀 자리보다 커지지 않게 */
const FIT = { maxWidth: "100%", maxHeight: "100%" } as const;

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.62)" },
  backdropCenter: { alignItems: "center", justifyContent: "center" },
  backdropBottom: { justifyContent: "flex-end" },
  dialog: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
    overflow: "hidden",
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 18,
    paddingRight: 10,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 8,
  },
  titleRow: { flexDirection: "row", alignItems: "baseline", gap: 8, flex: 1 },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  titleCount: { color: colors.textSub, fontSize: 13 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(236,236,238,0.07)",
    alignItems: "center",
    justifyContent: "center",
  },
  empty: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyText: { color: colors.textSub, fontSize: 15 },
  body: { flex: 1, flexDirection: "column" },
  bodyWide: { flexDirection: "row" },
  previewCol: { paddingHorizontal: 12, paddingBottom: 10, gap: 8 },
  previewColWide: { flex: 1.15, paddingLeft: 12, paddingRight: 6, paddingBottom: 12 },
  stageBox: {
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: colors.surface,
    position: "relative",
  },
  stageBoxWide: { flex: 1 },
  stageBoxNarrow: { height: 220 },
  // 16-preset.css .fmPs__view3d: 오른쪽 위 6px · 30px 알약
  view3d: {
    position: "absolute",
    right: 6,
    top: 6,
    zIndex: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.surface2,
    backgroundColor: colors.surface,
  },
  view3dOn: { backgroundColor: colors.text },
  view3dText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  view3dTextOn: { color: colors.bg },
  // 01-editor-layout.css .fmZoom: 오른쪽 아래 6px · 30px 알약
  zoomPill: {
    position: "absolute",
    right: 6,
    bottom: 6,
    flexDirection: "row",
    alignItems: "center",
    padding: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.surface2,
    backgroundColor: colors.surface,
  },
  zoomBtn: { width: 30, height: 30, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  zoomVal: {
    minWidth: 48,
    paddingHorizontal: 4,
    color: colors.text,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },
  spreadPill: {
    position: "absolute",
    left: 6,
    bottom: 6,
    flexDirection: "row",
    alignItems: "center",
    padding: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.surface2,
    backgroundColor: colors.surface,
  },
  spreadBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  spreadValBtn: {
    minWidth: 42,
    height: 28,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  spreadVal: { color: colors.text, fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  gapsPill: {
    flexDirection: "row",
    alignSelf: "flex-start",
    padding: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.surface2,
    backgroundColor: colors.surface,
  },
  gapBtn: { height: 28, paddingHorizontal: 9, borderRadius: 999, justifyContent: "center" },
  gapBtnOn: { backgroundColor: colors.text },
  gapText: { color: colors.text, fontSize: 11.5, fontWeight: "600" },
  gapTextOn: { color: colors.bg },
  captionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  captionText: { flex: 1, fontSize: 13.5 },
  captionFrom: { color: colors.textSub, fontSize: 13 },
  captionStrong: { color: colors.text, fontWeight: "700" },
  compareBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(236,236,238,0.07)",
  },
  compareBtnOn: { backgroundColor: colors.text },
  compareText: { color: colors.textSub, fontSize: 12, fontWeight: "600" },
  compareTextOn: { color: colors.bg },
  controlsCol: { flex: 1 },
  controlsContent: { paddingHorizontal: 12, paddingTop: 2, paddingBottom: 14, gap: 10 },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  moreCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  catsRow: { gap: 6, paddingBottom: 2 },
  catPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(236,236,238,0.07)",
  },
  catPillOn: { backgroundColor: colors.text },
  catText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  catCount: { color: colors.textSub, fontSize: 11, fontWeight: "500" },
  catTextOn: { color: colors.bg },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: {
    width: "31%",
    minWidth: 86,
    flexGrow: 1,
    maxWidth: "33%",
    borderRadius: 16,
    backgroundColor: "rgba(236,236,238,0.05)",
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 2,
  },
  cardPair: { width: "46%", maxWidth: "50%" },
  cardOn: { backgroundColor: colors.text },
  cardName: { color: colors.text, fontSize: 12, fontWeight: "700", textAlign: "center", marginTop: 2 },
  cardSub: { color: colors.textSub, fontSize: 11, textAlign: "center" },
  cardTextOn: { color: colors.bg },
  cardSubOn: { color: "rgba(11,11,12,0.65)" },
  subWrap: { gap: 10 },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingVertical: 4 },
  backBtnText: { color: colors.text, fontSize: 15, fontWeight: "700" },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  secLabel: { color: colors.text, fontSize: 14, fontWeight: "700" },
  secLabelMuted: { color: colors.textSub, fontWeight: "500" },
  linkPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(236,236,238,0.07)",
  },
  linkPillText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  personChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: "transparent",
    backgroundColor: "rgba(236,236,238,0.06)",
  },
  chipDot: { width: 9, height: 9, borderRadius: 4.5 },
  personChipText: { color: colors.textSub, fontSize: 13 },
  personChipTextOn: { color: colors.text, fontWeight: "600" },
  hint: { color: colors.textSub, fontSize: 12 },
  foot: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderColor: "rgba(236,236,238,0.06)",
  },
  footWide: { justifyContent: "flex-end" },
  footBtn: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: "rgba(236,236,238,0.08)",
    alignItems: "center",
  },
  footBtnWide: { flex: 0, minWidth: 110 },
  footBtnPrimary: { flex: 2, backgroundColor: colors.text },
  footBtnPrimaryWide: { flex: 0, minWidth: 160 },
  headBtn: { flexGrow: 0, flexShrink: 0, flexBasis: "auto", minWidth: 0, paddingVertical: 8 },
  footBtnText: { color: colors.text, fontSize: 14, fontWeight: "700" },
  footBtnPrimaryText: { color: colors.bg, fontSize: 14, fontWeight: "700" },
});
