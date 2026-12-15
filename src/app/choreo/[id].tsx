import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchChoreography } from "@/api/choreography";
import { errorMessage } from "@/api/client";
import { Stage, type Dancer, type Point, type StageSpec } from "@/components/Stage";
import { TextPrompt } from "@/components/TextPrompt";
import { Timeline } from "@/components/Timeline";
import { colors, radius } from "@/lib/theme";
import { SAVE_LABEL, useAutosave } from "@/lib/useAutosave";
import { usePlayback } from "@/lib/usePlayback";
import {
  DANCER_COLORS,
  MAX_DANCERS,
  NAME_MAX,
  RATE_PRESETS,
  TITLE_MAX,
  addDancers,
  duplicateFormation,
  formationLabel,
  formationTimes,
  formatRate,
  formatTime,
  gridCount,
  gridIndexAt,
  interpolatePositions,
  moveFormation,
  pickDoc,
  removeDancers,
  removeFormation,
  renameFormation,
  setFormationTiming,
  setPositions,
  snapPoint,
  stateAt,
  tempoGrid,
  totalDurationMs,
  updateDancers,
} from "@/model/formationModel";
import useEditorHistory from "@/model/useEditorHistory";

type Formation = { id: string; name: string; holdMs: number; positions: Record<string, Point>; curves?: Record<string, { dx: number; dy: number }> };
type Doc = {
  title: string;
  audioAssetId: string | null;
  bpm: number | null;
  beatOffsetMs: number;
  tempoChanges: { atMs: number; bpm: number; offsetMs: number }[];
  stage: StageSpec;
  dancers: Dancer[];
  formations: Formation[];
};

type Prompt =
  | { kind: "title" }
  | { kind: "formationName"; index: number }
  | { kind: "hold"; index: number }
  | { kind: "dancerName"; id: string }
  | { kind: "addDancer" }
  | null;

const HOLD_STEP_MS = 500;

export default function EditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const history = useEditorHistory(null);
  const doc = history.doc as Doc | null;
  const [canEdit, setCanEdit] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dragBefore, setDragBefore] = useState<Doc | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [snap, setSnap] = useState(true);
  const [prompt, setPrompt] = useState<Prompt>(null);

  /** 서버에서 받은 대형으로 화면을 바꾸고, 저장 기준이 될 문서를 돌려준다 */
  const applyLoaded = useCallback(
    (data: Awaited<ReturnType<typeof fetchChoreography>>) => {
      const loaded = pickDoc(data.choreography) as Doc;
      history.reset(loaded);
      setCanEdit(Boolean(data.canEdit));
      setSelectedIndex((i) => Math.min(i, loaded.formations.length - 1));
      setSelectedIds([]);
      return loaded;
    },
    [history.reset],
  );

  const autosave = useAutosave({ id, doc, canEdit, onReload: applyLoaded });

  useEffect(() => {
    let alive = true;
    fetchChoreography(id)
      .then((data) => {
        if (!alive) return;
        const loaded = applyLoaded(data);
        autosave.markLoaded(loaded, data.choreography.version, Boolean(data.canEdit));
      })
      .catch((e) => alive && setLoadError(errorMessage(e, "대형을 불러오지 못했어요.")));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const times = useMemo(() => (doc ? formationTimes(doc) : []), [doc]);
  const playback = usePlayback(doc?.audioAssetId ?? null, doc ? totalDurationMs(doc) : 0);
  const { playing, timeMs } = playback;

  // 재생 중에는 지금 시각의 대형을 따라간다
  const live = useMemo(() => (doc ? stateAt(doc, timeMs, times) : null), [doc, timeMs, times]);
  useEffect(() => {
    if (playing && live && live.index !== selectedIndex) setSelectedIndex(live.index);
  }, [playing, live, selectedIndex]);

  const grid = useMemo(() => (doc?.bpm ? tempoGrid(doc.bpm, doc.beatOffsetMs, doc.tempoChanges) : null), [doc?.bpm, doc?.beatOffsetMs, doc?.tempoChanges]);
  const count = grid && timeMs >= 0 ? gridCount(gridIndexAt(timeMs, grid), grid) : null;

  if (loadError) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>{loadError}</Text>
      </View>
    );
  }
  if (!doc) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  const index = Math.min(selectedIndex, doc.formations.length - 1);
  const formation = doc.formations[index];
  const editable = canEdit && !playing;

  let positions: Record<string, Point> = formation.positions;
  if (playing && live) {
    const target = doc.formations[live.index];
    positions =
      live.moving && live.fromIndex != null
        ? (interpolatePositions(doc.formations[live.fromIndex].positions, target.positions, live.progress, target.curves) as Record<string, Point>)
        : target.positions;
  }
  const ghost = !playing && index > 0 ? doc.formations[index - 1].positions : null;

  const commit = (next: Doc) => history.commit(next);
  const selectFormation = (i: number) => {
    setSelectedIndex(i);
    playback.seek(times[i]?.arrive ?? 0);
  };

  /* ───────── 무대 ───────── */
  const onDragMove = (moves: Record<string, Point>) => {
    if (!dragBefore) setDragBefore(doc);
    const fixed = snap ? Object.fromEntries(Object.entries(moves).map(([k, p]) => [k, { ...p, ...snapPoint(p, doc.stage) }])) : moves;
    history.preview(setPositions(doc, index, fixed));
  };
  const onDragEnd = () => {
    history.finishPreview(dragBefore);
    setDragBefore(null);
  };
  const onSelect = (dancerId: string | null) => {
    if (!dancerId) setSelectedIds([]);
    else setSelectedIds((ids) => (ids.includes(dancerId) ? ids.filter((x) => x !== dancerId) : [...ids, dancerId]));
  };

  /* ───────── 대형 ───────── */
  const addFormation = () => {
    const next = duplicateFormation(doc, index) as Doc;
    if (next === doc) return Alert.alert("대형을 더 넣을 수 없어요");
    commit(next);
    setSelectedIndex(index + 1);
  };
  const deleteFormation = () => {
    if (doc.formations.length <= 1) return;
    Alert.alert(`${formationLabel(formation, index)} 삭제`, undefined, [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: () => {
          commit(removeFormation(doc, index) as Doc);
          setSelectedIndex(Math.max(0, index - 1));
        },
      },
    ]);
  };
  const shiftFormation = (dir: -1 | 1) => {
    const to = index + dir;
    const next = moveFormation(doc, index, to) as Doc;
    if (next !== doc) {
      commit(next);
      setSelectedIndex(to);
    }
  };
  const changeHold = (deltaMs: number) => commit(setFormationTiming(doc, index, { holdMs: formation.holdMs + deltaMs }) as Doc);

  /* ───────── 인원 ───────── */
  const selectedDancers = doc.dancers.filter((d) => selectedIds.includes(d.id));
  const recolor = () => {
    if (selectedDancers.length === 0) return;
    const at = DANCER_COLORS.indexOf(selectedDancers[0].color);
    commit(updateDancers(doc, selectedIds, { color: DANCER_COLORS[(at + 1) % DANCER_COLORS.length] }) as Doc);
  };
  const removeSelected = () => {
    Alert.alert(`${selectedDancers.length}명 빼기`, "모든 대형에서 빠져요.", [
      { text: "취소", style: "cancel" },
      {
        text: "빼기",
        style: "destructive",
        onPress: () => {
          commit(removeDancers(doc, selectedIds) as Doc);
          setSelectedIds([]);
        },
      },
    ]);
  };

  const submitPrompt = (value: string) => {
    const p = prompt;
    setPrompt(null);
    if (!p) return;
    const text = value.trim();
    if (p.kind === "title" && text) commit({ ...doc, title: text.slice(0, TITLE_MAX) });
    if (p.kind === "formationName") commit(renameFormation(doc, p.index, text) as Doc);
    if (p.kind === "dancerName" && text) commit(updateDancers(doc, [p.id], { name: text.slice(0, NAME_MAX) }) as Doc);
    if (p.kind === "addDancer" && text) {
      const names = text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
      const { doc: next, addedIds } = addDancers(doc, names.map((name) => ({ name })));
      commit(next as Doc);
      setSelectedIds(addedIds);
    }
    if (p.kind === "hold") {
      const sec = Number(text.replace(",", "."));
      if (Number.isFinite(sec) && sec > 0) commit(setFormationTiming(doc, p.index, { holdMs: sec * 1000 }) as Doc);
    }
  };

  const nextRate = () => {
    const i = RATE_PRESETS.indexOf(playback.rate);
    playback.setRate(RATE_PRESETS[(i + 1) % RATE_PRESETS.length]);
  };

  const saveLabel = SAVE_LABEL[autosave.state];
  const saveColor = autosave.state === "saved" || autosave.state === "readonly" ? colors.textMuted : autosave.state === "dirty" || autosave.state === "saving" ? colors.textSub : colors.danger;

  return (
    <SafeAreaView style={styles.screen} edges={["bottom"]}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <Pressable onPress={() => canEdit && setPrompt({ kind: "title" })} style={{ alignItems: "center" }}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {doc.title}
              </Text>
              <Text style={[styles.saveLabel, { color: saveColor }]} onPress={autosave.state === "conflict" ? autosave.resolveConflict : undefined}>
                {saveLabel}
              </Text>
            </Pressable>
          ),
          headerRight: () =>
            canEdit ? (
              <View style={styles.headerRow}>
                <HeaderBtn label="↶" disabled={!history.canUndo || playing} onPress={history.undo} />
                <HeaderBtn label="↷" disabled={!history.canRedo || playing} onPress={history.redo} />
              </View>
            ) : null,
        }}
      />

      <View style={styles.stageBox}>
        <Stage
          stage={doc.stage}
          dancers={doc.dancers}
          positions={positions}
          ghost={ghost}
          curves={formation.curves ?? null}
          selectedIds={selectedIds}
          flipped={flipped}
          editable={editable}
          onSelect={onSelect}
          onDragMove={onDragMove}
          onDragEnd={onDragEnd}
        />
        <View style={styles.stageTools} pointerEvents="box-none">
          <Chip label={flipped ? "무대 쪽에서" : "관객 쪽에서"} onPress={() => setFlipped((f) => !f)} />
          {canEdit ? <Chip label={snap ? "칸 맞춤 켬" : "칸 맞춤 끔"} onPress={() => setSnap((s) => !s)} /> : null}
          {count ? (
            <View style={styles.countBadge}>
              <Text style={styles.countText}>
                {count.eight}-{count.beat}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {selectedDancers.length > 0 && canEdit && !playing ? (
        <View style={styles.selBar}>
          <Text style={styles.selText} numberOfLines={1}>
            {selectedDancers.length === 1 ? selectedDancers[0].name : `${selectedDancers.length}명 고름`}
          </Text>
          {selectedDancers.length === 1 ? <SmallBtn label="이름" onPress={() => setPrompt({ kind: "dancerName", id: selectedDancers[0].id })} /> : null}
          <SmallBtn label="색" onPress={recolor} />
          <SmallBtn label="빼기" danger onPress={removeSelected} />
          <SmallBtn label="해제" onPress={() => setSelectedIds([])} />
        </View>
      ) : null}

      <View style={styles.player}>
        <Pressable style={styles.playBtn} onPress={playing ? playback.pause : playback.play} accessibilityLabel={playing ? "멈춤" : "재생"}>
          <Text style={styles.playIcon}>{playing ? "❚❚" : "▶"}</Text>
        </Pressable>
        <Text style={styles.time}>
          {formatTime(timeMs)} / {formatTime(playback.endMs)}
        </Text>
        <Pressable onPress={nextRate} style={styles.rateBtn}>
          <Text style={styles.rateText}>{formatRate(playback.rate)}</Text>
        </Pressable>
        {playback.audioState === "loading" ? <ActivityIndicator color={colors.textSub} /> : null}
        {playback.audioState === "error" ? <Text style={styles.audioErr}>음원 못 받음</Text> : null}
      </View>

      <Timeline
        times={times}
        labels={doc.formations.map((f, i) => formationLabel(f, i))}
        endMs={playback.endMs}
        timeMs={timeMs}
        selectedIndex={index}
        onSeek={(ms) => {
          if (playing) playback.pause();
          playback.seek(ms);
          setSelectedIndex(stateAt(doc, ms, times).index);
        }}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {doc.formations.map((f, i) => (
          <Pressable
            key={f.id}
            onPress={() => selectFormation(i)}
            onLongPress={() => canEdit && setPrompt({ kind: "formationName", index: i })}
            style={[styles.fChip, i === index && styles.fChipOn]}
          >
            <Text style={[styles.fChipText, i === index && { color: colors.bg }]} numberOfLines={1}>
              {formationLabel(f, i)}
            </Text>
            <Text style={[styles.fChipSub, i === index && { color: colors.bg }]}>{(f.holdMs / 1000).toFixed(1)}초</Text>
          </Pressable>
        ))}
        {canEdit ? (
          <Pressable onPress={addFormation} style={[styles.fChip, styles.fChipAdd]}>
            <Text style={styles.fChipText}>+ 대형</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {canEdit && !playing ? (
        <View style={styles.actions}>
          <SmallBtn label="−0.5초" onPress={() => changeHold(-HOLD_STEP_MS)} />
          <SmallBtn label="길이" onPress={() => setPrompt({ kind: "hold", index })} />
          <SmallBtn label="+0.5초" onPress={() => changeHold(HOLD_STEP_MS)} />
          <SmallBtn label="◀" disabled={index === 0} onPress={() => shiftFormation(-1)} />
          <SmallBtn label="▶" disabled={index === doc.formations.length - 1} onPress={() => shiftFormation(1)} />
          <SmallBtn label="삭제" danger disabled={doc.formations.length <= 1} onPress={deleteFormation} />
          <SmallBtn label="+ 인원" disabled={doc.dancers.length >= MAX_DANCERS} onPress={() => setPrompt({ kind: "addDancer" })} />
        </View>
      ) : null}

      <TextPrompt
        visible={prompt != null}
        title={
          prompt?.kind === "title"
            ? "대형 이름"
            : prompt?.kind === "formationName"
              ? "이 대형 이름"
              : prompt?.kind === "hold"
                ? "이 대형 길이 (초)"
                : prompt?.kind === "dancerName"
                  ? "인원 이름"
                  : "인원 추가 (쉼표로 여러 명)"
        }
        initial={
          prompt?.kind === "title"
            ? doc.title
            : prompt?.kind === "formationName"
              ? doc.formations[prompt.index]?.name ?? ""
              : prompt?.kind === "hold"
                ? String((doc.formations[prompt.index]?.holdMs ?? 0) / 1000)
                : prompt?.kind === "dancerName"
                  ? doc.dancers.find((d) => d.id === prompt.id)?.name ?? ""
                  : ""
        }
        keyboardType={prompt?.kind === "hold" ? "decimal-pad" : "default"}
        maxLength={prompt?.kind === "title" ? TITLE_MAX : prompt?.kind === "hold" ? 6 : prompt?.kind === "addDancer" ? 400 : NAME_MAX}
        onCancel={() => setPrompt(null)}
        onSubmit={submitPrompt}
      />
    </SafeAreaView>
  );
}

function HeaderBtn({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={8} style={{ paddingHorizontal: 8, opacity: disabled ? 0.3 : 1 }}>
      <Text style={{ color: colors.text, fontSize: 20 }}>{label}</Text>
    </Pressable>
  );
}

function SmallBtn({ label, onPress, disabled, danger }: { label: string; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.smallBtn, (disabled || pressed) && { opacity: disabled ? 0.35 : 0.7 }]}>
      <Text style={[styles.smallBtnText, danger && { color: colors.danger }]}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.toolChip}>
      <Text style={styles.toolChipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg, padding: 24 },
  muted: { color: colors.textSub, fontSize: 15, textAlign: "center" },
  headerTitle: { color: colors.text, fontSize: 16, fontWeight: "700", maxWidth: 200 },
  saveLabel: { fontSize: 11, marginTop: 1 },
  headerRow: { flexDirection: "row", alignItems: "center" },
  stageBox: { flex: 1 },
  stageTools: { position: "absolute", top: 8, left: 8, right: 8, flexDirection: "row", gap: 6, alignItems: "center" },
  toolChip: { backgroundColor: "rgba(34,34,38,0.9)", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  toolChipText: { color: colors.textSub, fontSize: 12 },
  countBadge: { marginLeft: "auto", backgroundColor: "rgba(34,34,38,0.9)", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  countText: { color: colors.accent, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  selBar: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, paddingVertical: 6, backgroundColor: colors.surface },
  selText: { color: colors.text, fontSize: 14, fontWeight: "600", flex: 1 },
  player: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 8 },
  playBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.text, alignItems: "center", justifyContent: "center" },
  playIcon: { color: colors.bg, fontSize: 16, fontWeight: "800" },
  time: { color: colors.text, fontSize: 14, fontVariant: ["tabular-nums"] },
  rateBtn: { backgroundColor: colors.surface2, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 6 },
  rateText: { color: colors.text, fontSize: 13 },
  audioErr: { color: colors.danger, fontSize: 12 },
  chips: { paddingHorizontal: 16, gap: 8, paddingVertical: 8 },
  fChip: { backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8, minWidth: 64, borderWidth: 1, borderColor: colors.border },
  fChipOn: { backgroundColor: colors.text, borderColor: colors.text },
  fChipAdd: { justifyContent: "center", borderStyle: "dashed" },
  fChipText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  fChipSub: { color: colors.textSub, fontSize: 11, marginTop: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: 16, paddingBottom: 8 },
  smallBtn: { backgroundColor: colors.surface2, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 7 },
  smallBtnText: { color: colors.text, fontSize: 13, fontWeight: "500" },
});
