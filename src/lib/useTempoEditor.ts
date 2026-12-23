import { useCallback, useMemo, useRef, useState } from "react";
import { detectBeat } from "@/model/beatDetect";
import { TEMPO_GAP_MS, cleanBpm, earliestBarOffset, gridSectionAt, sectionBarOffset, tempoGrid } from "@/model/formationModel";
import { loadTrack } from "./trackAnalysis";

export type TempoChange = { atMs: number; bpm: number; offsetMs: number };
export type TempoPatch = { bpm?: number | null; beatOffsetMs?: number; tempoChanges?: TempoChange[] };
type TempoDoc = { bpm: number | null; beatOffsetMs: number; tempoChanges: TempoChange[] };

type Options = {
  /** 가장 최신 문서 (분석하는 몇 초 사이 바뀌었을 수 있다) */
  getDoc: () => TempoDoc | null;
  /** 최신 문서에 넣는다 */
  onPatch: (patch: TempoPatch) => void;
  getTimeMs: () => number;
  endMs: number;
  audioUri: string | null;
};

/**
 * 템포 구간 편집 (웹 FormationEditor.jsx changeBpm · markBeatOne · nudgeBeat · moveSection · addSection · analyzeBeat 이식).
 * i: 구간 번호 (0 = 곡 처음 bpm · beatOffsetMs, 1~ = tempoChanges[i-1]).
 * 구간마다 BPM · 1박(곡 전체 기준 ms)이 따로 있어서, 한 구간을 고쳐도 다른 구간 박은 그대로다.
 * 돌려주는 함수는 늘 같은 것이라 재생 중에도 받는 쪽을 다시 그리지 않는다.
 */
export function useTempoEditor(options: Options) {
  const ref = useRef(options);
  ref.current = options;
  const [task, setTask] = useState({ analyzing: false, message: "" });
  const busy = useRef(false);
  const say = useCallback((message: string) => setTask((t) => (t.message === message ? t : { ...t, message })), []);

  const actions = useMemo(() => {
    const doc = () => ref.current.getDoc();
    const patch = (p: TempoPatch) => ref.current.onPatch(p);
    const setSection = (d: TempoDoc, i: number, p: Partial<TempoChange>) =>
      patch({ tempoChanges: d.tempoChanges.map((c, k) => (k === i - 1 ? { ...c, ...p } : c)) });

    const removeSection = (i: number) => {
      const d = doc();
      if (d && i >= 1) patch({ tempoChanges: d.tempoChanges.filter((_, k) => k !== i - 1) });
    };

    const changeBpm = (value: number | string, i = 0) => {
      const d = doc();
      if (!d) return;
      const bpm = cleanBpm(value) as number | null;
      if (value !== "" && bpm == null) {
        say("BPM은 30~300 사이로 넣어 주세요.");
        return;
      }
      say("");
      if (i === 0) {
        // 처음 템포를 지우면 구간도 의미가 없다
        if (bpm !== d.bpm) patch({ bpm, ...(bpm ? {} : { tempoChanges: [] }) });
        return;
      }
      const c = d.tempoChanges[i - 1];
      if (!bpm) removeSection(i);
      else if (c && bpm !== c.bpm) setSection(d, i, { bpm, offsetMs: sectionBarOffset(c.offsetMs, c.atMs, bpm) });
    };

    /** 구간 i 의 1박을 offsetMs 자리로. 처음 구간은 그 앞 박들도 살리도록 맨 앞 8카운트로 당겨 둔다 */
    const setOne = (d: TempoDoc, i: number, offsetMs: number) => {
      if (!d.bpm) return;
      if (i === 0) {
        patch({ beatOffsetMs: earliestBarOffset(offsetMs, d.bpm) });
        return;
      }
      const c = d.tempoChanges[i - 1];
      if (c) setSection(d, i, { offsetMs: sectionBarOffset(offsetMs, c.atMs, c.bpm) });
    };
    /** 지금 재생 위치를 구간 i 의 1박으로 */
    const markBeatOne = (i = 0) => {
      const d = doc();
      if (!d?.bpm) return;
      say("");
      setOne(d, i, ref.current.getTimeMs());
    };
    /** 구간 i 의 박만 deltaMs 만큼 */
    const nudgeBeat = (deltaMs: number, i = 0) => {
      const d = doc();
      if (!d?.bpm) return;
      const from = i === 0 ? d.beatOffsetMs : d.tempoChanges[i - 1]?.offsetMs;
      if (from != null) setOne(d, i, from + deltaMs);
    };

    /** 구간 i(1~) 시작(경계)을 atMs 로. 그 구간 1박은 곡 위 같은 자리에 둔다 */
    const moveSection = (i: number, atMs: number) => {
      const d = doc();
      const c = d?.tempoChanges[i - 1];
      if (!d || !c) return;
      const at = Math.round(atMs);
      const prev = i === 1 ? 0 : d.tempoChanges[i - 2].atMs;
      const next = d.tempoChanges[i]?.atMs ?? Infinity;
      if (at - prev < TEMPO_GAP_MS || next - at < TEMPO_GAP_MS || at >= ref.current.endMs) {
        say("곡 처음·앞뒤 구간과 0.5초 넘게 떨어진 시각으로 넣어 주세요.");
        return;
      }
      say("");
      setSection(d, i, { atMs: at, offsetMs: sectionBarOffset(c.offsetMs, at, c.bpm) });
    };

    /** 재생 위치에서 구간을 나눈다. 처음엔 앞 구간 박을 이어받고(나누기만 해서는 안 틀어짐), 그 뒤로는 따로 고친다 */
    const addSection = (): number | null => {
      const d = doc();
      if (!d?.bpm) return null;
      const atMs = Math.round(ref.current.getTimeMs());
      const bounds = [0, ...d.tempoChanges.map((c) => c.atMs)];
      if (atMs >= ref.current.endMs || bounds.some((b) => Math.abs(b - atMs) < TEMPO_GAP_MS)) {
        say("곡 처음·다른 구간과 0.5초 넘게 떨어진 곳에서 나눌 수 있어요. 재생 위치를 옮겨 주세요.");
        return null;
      }
      const grid = tempoGrid(d.bpm, d.beatOffsetMs, d.tempoChanges as never[])!;
      const sec = grid[gridSectionAt(atMs, grid)];
      const next = [...d.tempoChanges, { atMs, bpm: sec.bpm, offsetMs: sectionBarOffset(sec.offset, atMs, sec.bpm) }].sort(
        (a, b) => a.atMs - b.atMs,
      );
      say("");
      patch({ tempoChanges: next });
      return next.findIndex((c) => c.atMs === atMs) + 1;
    };

    /** 구간 i 의 템포를 음원에서 찾는다 */
    const analyze = async (i = 0) => {
      const uri = ref.current.audioUri;
      const d = doc();
      if (!uri || !d || busy.current) return;
      const fromMs = i === 0 ? 0 : (d.tempoChanges[i - 1]?.atMs ?? 0);
      const toMs = d.tempoChanges[i]?.atMs ?? Infinity;
      busy.current = true;
      setTask({ analyzing: true, message: "" });
      let message = "";
      try {
        const track = await loadTrack(uri);
        const result = await detectBeat(track.onset, { fromMs, toMs });
        if (!result) throw new Error("no beat");
        // 기다리는 사이 음원이나 그 구간이 바뀌었으면 버린다
        const latest = doc();
        if (latest && ref.current.audioUri === uri) {
          if (i === 0) {
            patch({ bpm: result.bpm, beatOffsetMs: earliestBarOffset(result.offsetMs, result.bpm) });
            message = `${result.bpm} BPM으로 잡았어요. 박이 2배·절반으로 느껴지면 ×2 · ÷2, 첫 박은 − + 로 맞춰 주세요.`;
          } else if (latest.tempoChanges[i - 1]?.atMs === fromMs) {
            setSection(latest, i, { bpm: result.bpm, offsetMs: sectionBarOffset(result.offsetMs, fromMs, result.bpm) });
            message = `이 구간을 ${result.bpm} BPM으로 잡았어요. 2배·절반으로 느껴지면 ×2 · ÷2, 1박은 − + 로 맞춰 주세요.`;
          }
        }
      } catch {
        // 기다리는 사이 음원이 바뀌었으면 알릴 것이 없다
        if (ref.current.audioUri === uri) message = "음원을 분석하지 못했어요. BPM을 직접 넣어 주세요.";
      }
      busy.current = false;
      setTask({ analyzing: false, message });
    };

    return { changeBpm, markBeatOne, nudgeBeat, moveSection, addSection, removeSection, analyze };
  }, [say]);

  return { actions, ...task };
}

export type TempoActions = ReturnType<typeof useTempoEditor>["actions"];
