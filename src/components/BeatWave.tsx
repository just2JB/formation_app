import { memo, useMemo, useRef, useState } from "react";
import { PanResponder, Platform, StyleSheet, Text, View, type ViewStyle } from "react-native";
import Svg, { G, Path, Rect, Text as SvgText } from "react-native-svg";
import { colors } from "@/lib/theme";
import { useTrack } from "@/lib/trackAnalysis";
import { useTicker } from "@/lib/useTicker";
import { gridCount, gridIndexAt, gridSectionAt, gridTime } from "@/model/formationModel";
import type { Ticker } from "@/model/ticker";
import { PEAKS_PER_SEC } from "@/model/trackDecoder";

const HEIGHT = 112;
const MID = HEIGHT / 2 + 8;
/** 1박 손잡이 · 구간 경계 색 (19-waveform-export.css --wave-accent · 08-beat.css) */
const ACCENT = "#ff655c";
const TEMPO = colors.tempo;
/** 끌기 판정 (px): 이보다 덜 움직이면 누른 자리로 재생 위치 이동 */
const DRAG_SLOP = 4;
/** 박 글자가 칸 끝에서 잘리지 않게 두는 여백 (px) */
const PAD = 24;

export type TempoGridSection = { at: number; bpm: number; len: number; offset: number; first: number; base: number };
export type TempoGrid = TempoGridSection[];

/** 경계 시각 표시: 66720 → "1:06.72" */
function clock(ms: number) {
  const cs = Math.max(0, Math.round(ms / 10));
  const s = Math.floor(cs / 100);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
}

/** 박 번호가 속한 구간 번호 */
function sectionOf(index: number, grid: TempoGrid) {
  let i = 0;
  while (i + 1 < grid.length && grid[i + 1].base <= index) i += 1;
  return i;
}

/*
 * 재생 중엔 매 프레임 움직인다. 파형 · 박 눈금은 화면 너비만 한 칸(k 번째 = k*span ~ (k+1)*span ms)으로 나눠
 * 한 번만 그려 두고, 칸을 담은 줄을 옆으로 밀기만 한다.
 */

const WaveTile = memo(function WaveTile({ k, width, span, peaks }: { k: number; width: number; span: number; peaks: Uint8Array }) {
  const d = useMemo(() => {
    const step = 2;
    let path = "";
    for (let x = 0; x < width; x += step) {
      const from = Math.floor((((k + x / width) * span) / 1000) * PEAKS_PER_SEC);
      const to = Math.max(from + 1, Math.floor((((k + (x + step) / width) * span) / 1000) * PEAKS_PER_SEC));
      let v = 0;
      for (let i = from; i < to && i < peaks.length; i += 1) if (peaks[i] > v) v = peaks[i];
      const h = Math.max(1, (v / 255) * (HEIGHT / 2 - 14));
      path += `M${x} ${(MID - h).toFixed(1)}h1.5v${(h * 2).toFixed(1)}h-1.5z`;
    }
    return path;
  }, [k, width, span, peaks]);
  return (
    <Svg width={width} height={HEIGHT} style={[styles.tile, { left: k * width }]}>
      <Path d={d} fill={colors.text} opacity={0.28} />
    </Svg>
  );
});

const BeatTile = memo(function BeatTile({
  k,
  width,
  span,
  grid,
  shiftSec,
  shiftMs,
}: {
  k: number;
  width: number;
  span: number;
  grid: TempoGrid;
  /** 1박 선을 끄는 중인 구간 (-1 = 없음)과 옮긴 만큼 */
  shiftSec: number;
  shiftMs: number;
}) {
  const start = k * span;
  const end = start + span;
  const beats = [];
  const last = gridIndexAt(end + Math.abs(shiftMs), grid) + 1;
  for (let i = gridIndexAt(start - Math.abs(shiftMs), grid); i <= last; i += 1) {
    const t = gridTime(i, grid) + (sectionOf(i, grid) === shiftSec ? shiftMs : 0);
    if (t < 0 || t < start || t >= end) continue;
    const x = PAD + ((t - start) / span) * width;
    const { beat, eight } = gridCount(i, grid);
    if (beat === 1) {
      // 잡을 수 있는 손잡이
      const label = eight >= 1 ? `${eight}·1` : "1";
      const w = Math.max(22, label.length * 6 + 10);
      beats.push(
        <G key={i}>
          <Rect x={x - w / 2} y={1} width={w} height={16} rx={8} fill={ACCENT} />
          <Rect x={x - 1} y={17} width={2} height={HEIGHT - 17} fill={ACCENT} />
          <SvgText x={x} y={12.5} fontSize={10} fontWeight="700" fill="#fff" textAnchor="middle">
            {label}
          </SvgText>
        </G>,
      );
    } else {
      beats.push(
        <G key={i}>
          <Rect x={x - 0.5} y={18} width={1} height={HEIGHT - 18} fill={colors.text} opacity={0.35} />
          <SvgText x={x} y={12} fontSize={11} fontWeight="600" fill={colors.text} opacity={0.6} textAnchor="middle">
            {String(beat)}
          </SvgText>
        </G>,
      );
    }
  }
  return (
    <Svg width={width + PAD * 2} height={HEIGHT} style={[styles.tile, { left: k * width - PAD }]}>
      {beats}
    </Svg>
  );
});

type Props = {
  audioUri: string | null;
  /** tempoGrid() 결과 (템포 구간 포함, 없으면 null) */
  grid: TempoGrid | null;
  /** 재생 위치. 파형이 따라 흐르므로 이 칸만 프레임마다 다시 그린다 */
  time: Ticker;
  onSeek: (ms: number) => void;
  onShift: (sec: number, deltaMs: number) => void;
  onMoveBoundary: (sec: number, atMs: number) => void;
  /** 옆으로 끄는 동안 바깥 세로 스크롤을 멈춘다 */
  onLock: (locked: boolean) => void;
};

/**
 * 박 위치 맞추기 (웹 BeatWave.jsx): 음원 파형 위에 박 눈금을 겹쳐 보여 준다.
 * - 빨간 1박 선(위쪽 손잡이)을 잡고 끌기: 그 구간 박만 옮긴다 (놓을 때 onShift(구간, ms))
 * - 보라 구간 경계선(아래 시각 표시)을 잡고 끌기: 구간 시작을 옮긴다 (놓을 때 onMoveBoundary(구간, ms))
 * - 그 밖을 끌기: 파형을 밀어 재생 위치 이동 · 짧게 누르기: 그 자리로 이동
 * 보이는 범위는 재생 위치를 따라간다 (재생 위치가 왼쪽 1/3).
 */
export function BeatWave({ audioUri, grid, time, onSeek, onShift, onMoveBoundary, onLock }: Props) {
  const timeMs = useTicker(time, Math.round);
  const { status, track } = useTrack(audioUri);
  const [width, setWidth] = useState(0);
  // 1박 선 끌기 중: 그 구간 박만 delta 만큼 밀어 그린다
  const [shift, setShift] = useState<{ sec: number; delta: number } | null>(null);
  // 구간 경계 끌기 중
  const [bound, setBound] = useState<{ sec: number; at: number } | null>(null);

  // 보이는 범위: 8박이 넉넉히 들어가게 (3~8초)
  const len = grid ? grid[gridSectionAt(timeMs, grid)].len : null;
  const span = len ? Math.min(8000, Math.max(3000, len * 10)) : 6000;
  const viewStart = Math.max(0, timeMs - span / 3);
  const xOf = (t: number) => ((t - viewStart) / span) * width;

  /** x 근처의 구간 경계 → 구간 번호(1~) (없으면 null) */
  const boundaryAt = (x: number) => {
    if (!grid) return null;
    for (let i = 1; i < grid.length; i += 1) if (Math.abs(xOf(grid[i].at) - x) <= 12) return i;
    return null;
  };
  /** x 근처의 1박 선 → 그 박의 구간 번호 (없으면 null) */
  const oneLineAt = (x: number) => {
    if (!grid) return null;
    const last = gridIndexAt(viewStart + span, grid) + 1;
    for (let i = gridIndexAt(viewStart, grid); i <= last; i += 1) {
      if (gridCount(i, grid).beat === 1 && Math.abs(xOf(gridTime(i, grid)) - x) <= 14) return sectionOf(i, grid);
    }
    return null;
  };

  type Drag = { x: number; time: number; start: number; moved: boolean; sec: number | null; bound: number | null };
  const drag = useRef<Drag | null>(null);
  const down = (x: number, y: number) => {
    // 아래쪽 절반은 구간 경계, 위쪽 절반은 1박 선을 먼저 잡는다
    let b = y > HEIGHT / 2 ? boundaryAt(x) : null;
    const sec = b == null ? oneLineAt(x) : null;
    if (b == null && sec == null) b = boundaryAt(x);
    drag.current = { x, time: timeMs, start: viewStart, moved: false, sec, bound: b };
    if (b != null || sec != null) onLock(true);
  };
  const move = (dx: number) => {
    const d = drag.current;
    if (!d || !width) return;
    if (!d.moved) {
      if (Math.abs(dx) < DRAG_SLOP) return;
      d.moved = true;
      onLock(true);
    }
    const ms = (dx / width) * span;
    if (d.bound != null) setBound({ sec: d.bound, at: Math.max(0, (grid?.[d.bound]?.at ?? 0) + ms) });
    else if (d.sec != null) setShift({ sec: d.sec, delta: ms });
    // 파형을 왼쪽으로 밀면 앞으로 (타임라인과 같은 방향)
    else onSeek(Math.max(0, d.time - ms));
  };
  const cancel = () => {
    drag.current = null;
    setShift(null);
    setBound(null);
    onLock(false);
  };
  const up = (dx: number) => {
    const d = drag.current;
    cancel();
    if (!d || !width) return;
    const ms = Math.round((dx / width) * span);
    if (!d.moved) onSeek(Math.max(0, d.start + (d.x / width) * span));
    else if (d.bound != null) onMoveBoundary(d.bound, Math.max(0, Math.round((grid?.[d.bound]?.at ?? 0) + ms)));
    else if (d.sec != null && ms) onShift(d.sec, ms);
  };
  const handlers = useRef({ down, move, up, cancel });
  handlers.current = { down, move, up, cancel };
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // 옆으로 끌기 전에는 세로 스크롤에 양보한다 (웹 touch-action: pan-y)
      onPanResponderTerminationRequest: () => !drag.current?.moved,
      onShouldBlockNativeResponder: () => false,
      onPanResponderGrant: (e) => handlers.current.down(e.nativeEvent.locationX, e.nativeEvent.locationY),
      onPanResponderMove: (_e, g) => handlers.current.move(g.dx),
      onPanResponderRelease: (_e, g) => handlers.current.up(g.dx),
      onPanResponderTerminate: () => handlers.current.cancel(),
    }),
  );

  // 보이는 칸만 (옆 칸 끝의 박 글자가 걸쳐 보일 수 있어 여백만큼 더)
  const tiles: number[] = [];
  if (width) {
    const msPad = (PAD / width) * span;
    const lastTile = Math.floor((viewStart + span + msPad) / span);
    for (let k = Math.max(0, Math.floor((viewStart - msPad) / span)); k <= lastTile; k += 1) tiles.push(k);
  }

  return (
    <View
      style={[styles.box, WEB_PAN_Y]}
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      accessible
      accessibilityLabel="음원 파형과 박 눈금. 빨간 1박 선을 끌어 박 위치를 옮겨요"
      {...pan.panHandlers}
    >
      <View style={styles.pass}>
        <View style={[styles.strip, { transform: [{ translateX: -(viewStart / span) * width }] }]}>
          {track ? tiles.map((k) => <WaveTile key={k} k={k} width={width} span={span} peaks={track.peaks} />) : null}
        </View>

        {/* 템포 구간: 짝수 구간은 옅게 칠하고, 바뀌는 곳은 보라 실선 + "구간 n · 시각" */}
        {width && grid
          ? grid.map((s, i) => {
              if (i % 2 === 0) return null;
              const x0 = Math.max(0, xOf(s.at));
              const x1 = Math.min(width, grid[i + 1] ? xOf(grid[i + 1].at) : width);
              return x1 > x0 ? <View key={s.at} style={[styles.tint, { left: x0, width: x1 - x0 }]} /> : null;
            })
          : null}

        {grid ? (
          <View style={[styles.strip, { transform: [{ translateX: -(viewStart / span) * width }] }]}>
            {tiles.map((k) => (
              <BeatTile
                key={k}
                k={k}
                width={width}
                span={span}
                grid={grid}
                shiftSec={shift?.sec ?? -1}
                shiftMs={shift?.delta ?? 0}
              />
            ))}
          </View>
        ) : null}

        {width && grid
          ? grid.map((s, i) => {
              if (i === 0) return null;
              const at = bound?.sec === i ? bound.at : s.at;
              const x = xOf(at);
              if (x < -120 || x > width) return null;
              return (
                <View key={i} style={styles.boundary}>
                  <View style={[styles.boundaryLine, { left: x - 1 }]} />
                  <Text style={[styles.boundaryLabel, { left: Math.min(x, width - BOUNDARY_W) }]} numberOfLines={1}>
                    {`구간 ${i + 1} · ${clock(at)}`}
                  </Text>
                </View>
              );
            })
          : null}

        {/* 재생 위치 */}
        {width ? <View style={[styles.head, { left: xOf(timeMs) - 0.75 }]} /> : null}
      </View>

      {status !== "ready" ? (
        <View style={styles.status}>
          <Text style={styles.statusText}>
            {status === "none" ? "음원을 먼저 연결해 주세요" : status === "loading" ? "파형을 불러오는 중…" : "파형을 불러오지 못했어요"}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const BOUNDARY_W = 92;
// 웹 빌드: 세로로 미는 것은 브라우저 스크롤에 맡긴다
const WEB_PAN_Y = Platform.OS === "web" ? ({ touchAction: "pan-y", cursor: "grab" } as unknown as ViewStyle) : null;

const styles = StyleSheet.create({
  box: { height: HEIGHT, borderRadius: 14, backgroundColor: "rgba(236,236,238,0.05)", overflow: "hidden" },
  // 누른 자리(locationX)를 바깥 칸 기준으로 받으려고 안쪽은 누름을 받지 않는다
  pass: { ...StyleSheet.absoluteFill, pointerEvents: "none" },
  strip: { position: "absolute", left: 0, top: 0, bottom: 0, width: 0 },
  tile: { position: "absolute", top: 0 },
  tint: { position: "absolute", top: 0, bottom: 0, backgroundColor: "rgba(167,139,250,0.1)" },
  boundary: { ...StyleSheet.absoluteFill },
  boundaryLine: { position: "absolute", top: 0, bottom: 0, width: 2, backgroundColor: TEMPO },
  boundaryLabel: {
    position: "absolute",
    bottom: 0,
    height: 16,
    width: BOUNDARY_W,
    lineHeight: 16,
    textAlign: "center",
    backgroundColor: TEMPO,
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  head: { position: "absolute", top: 18, bottom: 0, width: 1.5, backgroundColor: colors.text },
  status: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", pointerEvents: "none" },
  statusText: { color: colors.textSub, fontSize: 13 },
});
