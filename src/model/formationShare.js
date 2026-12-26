/**
 * 대형 내보내기 · 가져오기 (웹 formationShare.js 이식)
 *  - 데이터 파일(JSON): 다른 팀에서 가져다 쓸 수 있게. 댄서 이름은 "댄서 1" 식으로 지운다. 웹과 같은 형식이라 서로 연다
 *  - 정리표 이미지: 전체 대형을 한 장에. 여기선 그릴 것의 목록만 만들고, 그리기는 FormationSheet 가 한다
 */
import {
  DANCER_RADIUS,
  MAX_DANCERS,
  MAX_FORMATIONS,
  NAME_MAX,
  NOTE_MAX,
  TITLE_MAX,
  formationLabel,
  pickDoc,
  stageOutline,
  stageShape,
} from "./formationModel.js";
import { t } from "./i18n.js";

const FILE_TYPE = "manchui-formation";
const FILE_VERSION = 1;

/** 파일 이름에 못 쓰는 글자 빼기 */
export function safeFileName(title, fallback = t("대형")) {
  const name = String(title ?? "")
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return name || fallback;
}

/** 다른 팀에 넘길 데이터: 음원 · 팀원 연결은 빼고, 댄서 이름은 번호로 */
export function buildShareFile(doc) {
  return {
    type: FILE_TYPE,
    version: FILE_VERSION,
    title: doc.title,
    stage: doc.stage,
    bpm: doc.bpm ?? null,
    beatOffsetMs: doc.beatOffsetMs ?? 0,
    tempoChanges: doc.tempoChanges ?? [],
    dancers: doc.dancers.map((d, i) => ({
      id: d.id,
      name: t("댄서 {n}", { n: i + 1 }),
      color: d.color,
    })),
    formations: doc.formations,
  };
}

/** 가져온 파일 → 새 안무로 만들 문서. 형식이 아니면 Error */
export function parseShareFile(text) {
  let data;
  try {
    // 메모장 등으로 다시 저장한 파일은 맨 앞에 BOM 이 붙는다
    data = JSON.parse(String(text).replace(/^\uFEFF/, ""));
  } catch {
    throw new Error(t("대형 파일이 아니에요."));
  }
  if (!data || data.type !== FILE_TYPE || !Array.isArray(data.formations) || !Array.isArray(data.dancers)) {
    throw new Error(t("대형 파일이 아니에요."));
  }
  if (Number(data.version) > FILE_VERSION) {
    throw new Error(t("더 새 버전에서 만든 파일이에요. 앱을 업데이트한 뒤 다시 해 주세요."));
  }
  return cleanImported(data);
}

/* 웹은 서버(utils/choreography.js cleanChoreographyPayload)가 모양을 믿지 않고 다시 만든다. 앱은 서버가 없어 여기서 한다 */
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
/** 자리는 { [댄서 id]: 위치 } 로 담는다. 객체에 원래 있는 이름(__proto__ · constructor …)은 id 로 받지 않는다 */
const isCleanId = (id) => ID_RE.test(id) && !(id in {});
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const HOLD_MS_MAX = 10 * 60 * 1000;
const TRANSITION_MS_MAX = 60 * 1000;
const LEVEL_MAX = 3;

const round2 = (n) => Math.round(n * 100) / 100 || 0;
const inRange = (raw, min, max, fallback) => {
  const n = Number(raw);
  return raw != null && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const cleanText = (raw, max) => String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cleanNote = (raw) => String(raw ?? "").replace(/\r\n?/g, "\n").trim().slice(0, NOTE_MAX);
const asObject = (raw) => (raw && typeof raw === "object" ? raw : {});

function uniqueIds(list, message) {
  const ids = list.map((raw) => String(raw?.id ?? ""));
  if (!ids.every(isCleanId) || new Set(ids).size !== ids.length) throw new Error(message);
  return ids;
}

function cleanPosition(raw, b) {
  const x = Number(raw?.x);
  const y = Number(raw?.y);
  if (!raw || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const p = { x: round2(inRange(x, b.x0, b.x1, 0)), y: round2(inRange(y, b.y0, b.y1, 0)) };
  const facing = ((Math.round(Number(raw.facing) || 0) % 360) + 360) % 360;
  const level = Math.min(LEVEL_MAX, Math.round(Number(raw.level) || 0));
  if (facing) p.facing = facing;
  if (level > 0) p.level = level;
  return p;
}

function cleanCurve(raw, max) {
  const two = raw?.dx2 != null && raw?.dy2 != null;
  const nums = raw ? [raw.dx, raw.dy, ...(two ? [raw.dx2, raw.dy2] : [])].map(Number) : [NaN];
  if (nums.some((n) => !Number.isFinite(n)) || (!two && nums[0] === 0 && nums[1] === 0)) return null;
  const [dx, dy, dx2, dy2] = nums.map((n) => round2(inRange(n, -max, max, 0)));
  return two ? { dx, dy, dx2, dy2 } : { dx, dy };
}

function cleanImported(data) {
  if (data.dancers.length > MAX_DANCERS) throw new Error(t("인원은 {n}명까지 넣을 수 있어요.", { n: MAX_DANCERS }));
  if (data.formations.length > MAX_FORMATIONS) throw new Error(t("대형은 {n}개까지 만들 수 있어요.", { n: MAX_FORMATIONS }));
  if (data.formations.length === 0) throw new Error(t("대형이 하나 이상 있어야 해요."));
  // 무대 · 마킹 · 박자는 pickDoc 이 범위 안으로 맞춘다
  const doc = pickDoc({ ...data, title: cleanText(data.title, TITLE_MAX) || t("가져온 대형"), audioAssetId: null });
  const b = stageShape(doc.stage).bounds;
  const maxBend = Math.max(b.x1 - b.x0, b.y1 - b.y0);

  const dancerIds = uniqueIds(data.dancers, t("인원 정보가 올바르지 않아요."));
  const formationIds = uniqueIds(data.formations, t("대형 정보가 올바르지 않아요."));
  const pickEach = (raw, clean) => {
    const from = asObject(raw);
    const out = {};
    for (const id of dancerIds) {
      const value = clean(from[id]);
      if (value) out[id] = value;
    }
    return out;
  };

  return {
    ...doc,
    dancers: data.dancers.map((d, i) => ({
      id: dancerIds[i],
      name: cleanText(d.name, NAME_MAX) || t("댄서 {n}", { n: i + 1 }),
      color: COLOR_RE.test(String(d.color ?? "")) ? String(d.color).toLowerCase() : "#ff655c",
      memberId: null,
    })),
    formations: data.formations.map((f, i) => ({
      id: formationIds[i],
      name: cleanText(f.name, NAME_MAX),
      holdMs: Math.round(inRange(f.holdMs, 0, HOLD_MS_MAX, 4000)),
      transitionMs: Math.round(inRange(f.transitionMs, 0, TRANSITION_MS_MAX, 2000)),
      positions: pickEach(f.positions, (p) => cleanPosition(p, b)),
      curves: pickEach(f.curves, (c) => cleanCurve(c, maxBend)),
      note: cleanNote(f.note),
      centerId: dancerIds.includes(String(f.centerId ?? "")) ? String(f.centerId) : null,
    })),
  };
}

/* ───────── 정리표 이미지 ───────── */

const CELL_W = 340;
const GAP = 20;
const MARGIN = 28;
const STAGE_PAD = 14;
const NOTE_LINE = 18;
const NOTE_MAX_LINES = 6;
/** 한 장에 넣는 대형 수 (많으면 여러 장으로 나눈다) */
export const SHEET_PAGE_SIZE = 12;
/** 무대 그림 최대 높이 (세로로 긴 무대) */
const STAGE_MAX_H = 300;
/** 그림 파일은 이만큼 크게 (웹 ratio) */
export const SHEET_RATIO = 2;

const THEMES = {
  dark: {
    bg: "#0f0f10",
    text: "#f4f4f5",
    sub: "#a1a1aa",
    panel: "#1c1c1f",
    stage: "#26262a",
    line: "#71717a",
    center: "#3f3f46",
    floor: "#52525b",
    halo: "#0f0f10",
    name: "#f4f4f5",
    note: "#d4d4d8",
  },
  light: {
    bg: "#ffffff",
    text: "#111111",
    sub: "#888888",
    panel: "#f5f5f7",
    stage: "#ffffff",
    line: "#9ca3af",
    center: "#e5e7eb",
    floor: "#d4d4d8",
    halo: "#ffffff",
    name: "#222222",
    note: "#333333",
  },
};

/**
 * 글자 폭 어림 (글자 크기 1 기준). 앱에는 canvas.measureText 가 없어서
 * 안드로이드(Noto Sans KR) · iOS(Apple SD Gothic Neo) · 윈도우(맑은 고딕) 가운데 넓은 쪽으로 잡는다: 넘치지 않는 것이 먼저다.
 */
function charWidth(ch) {
  const code = ch.codePointAt(0);
  if (code > 0xffff) return 1.3; // 그림 문자
  if (code >= 0x1100) return 1; // 한글 · 한자 · 전각
  if (ch === " ") return 0.33;
  if (/[ilIj.,:;'|!()[\]]/.test(ch)) return 0.33;
  if (/[mwMW@%]/.test(ch)) return 0.92;
  if (/[A-Z]/.test(ch)) return 0.7;
  return 0.6;
}

export function textWidth(text, size, bold = false) {
  let w = 0;
  for (const ch of String(text)) w += charWidth(ch);
  return w * size * (bold ? 1.05 : 1);
}

/** 글을 폭에 맞게 줄로 나눈다 (글자 단위) */
export function wrapLines(text, size, width, maxLines) {
  const out = [];
  for (const para of String(text).split("\n")) {
    let line = "";
    let w = 0;
    for (const ch of para) {
      const cw = textWidth(ch, size);
      if (w + cw > width && line) {
        out.push(line);
        line = ch.trimStart();
        w = line ? cw : 0;
      } else {
        line += ch;
        w += cw;
      }
    }
    out.push(line);
  }
  if (out.length > maxLines) {
    const cut = out.slice(0, maxLines);
    cut[maxLines - 1] = `${[...cut[maxLines - 1]].slice(0, -1).join("")}…`;
    return cut;
  }
  return out;
}

/** 이름이 길면 줄여서 */
export function fitText(text, size, width, bold = false) {
  if (textWidth(text, size, bold) <= width) return text;
  const chars = [...text];
  while (chars.length > 1 && textWidth(`${chars.join("")}…`, size, bold) > width) chars.pop();
  return `${chars.join("")}…`;
}

/** 장 나누기: 한 장에 SHEET_PAGE_SIZE 개까지, 넘치면 장마다 고르게 (13개 → 7 · 6) */
export function sheetPages(total) {
  const pages = Math.max(1, Math.ceil(total / SHEET_PAGE_SIZE));
  const out = [];
  let from = 0;
  for (let p = 0; p < pages; p += 1) {
    const size = Math.ceil((total - from) / (pages - p));
    out.push({ from, to: from + size });
    from += size;
  }
  return out;
}

/**
 * 대형 정리표 한 장: 크기와 그릴 것의 목록 (그리는 순서대로).
 *  names: 이름 보이기(끄면 번호) · notes: 대형 메모 넣기 · marks: 마킹 · 사물 · dark: 어두운 바탕
 *  flipped: 관객을 위로(무대 180° 돌림) · from~to: 이 장에 넣을 대형 (번호는 전체 기준)
 * @returns {{ width: number, height: number, items: object[] }}
 *  item: { t: "rect" | "path" | "line" | "circle" | "text" | "mark", ... } 글자의 y 는 글자 가운데
 */
export function layoutSheet(
  doc,
  { names = true, notes = true, marks = true, dark = true, flipped = false, from = 0, to = doc.formations.length, page = 1, pages = 1 } = {},
) {
  const c = dark ? THEMES.dark : THEMES.light;
  const shape = stageShape(doc.stage);
  const b = shape.bounds;
  const spanX = b.x1 - b.x0;
  const spanY = b.y1 - b.y0;
  const scale = Math.min((CELL_W - STAGE_PAD * 2) / spanX, STAGE_MAX_H / spanY);
  const stageW = spanX * scale;
  const stageH = spanY * scale;
  const list = doc.formations.slice(from, to);
  const total = doc.formations.length;
  const count = list.length;
  // 칸 수는 전체 대형 수로 정한다 (장마다 폭이 같게)
  const cols = Math.min(count, total <= 4 ? 2 : 3);
  const rows = Math.ceil(count / cols);

  // 메모: 한 줄에 하나씩
  const noteLines = list.map((f) => {
    const text = notes ? String(f.note ?? "").trim() : "";
    return text ? wrapLines(text, 13, CELL_W - 8, NOTE_MAX_LINES) : [];
  });
  const HEAD = 30;
  const AUD = 22;
  const cellH = (lines) => HEAD + STAGE_PAD * 2 + stageH + AUD + (lines.length ? 6 + lines.length * NOTE_LINE : 0);
  const rowH = [];
  for (let r = 0; r < rows; r += 1) {
    rowH.push(Math.max(...noteLines.slice(r * cols, r * cols + cols).map(cellH)));
  }
  const TITLE_H = 48;
  const width = MARGIN * 2 + cols * CELL_W + (cols - 1) * GAP;
  const height = MARGIN * 2 + TITLE_H + rowH.reduce((a, h) => a + h, 0) + (rows - 1) * GAP;

  const items = [];
  const text = (value, x, y, size, weight, fill, extra) => items.push({ t: "text", text: value, x, y, size, weight, fill, ...extra });
  items.push({ t: "rect", x: 0, y: 0, w: width, h: height, fill: c.bg });
  text(fitText(doc.title || t("대형"), 22, width - MARGIN * 2, true), MARGIN, MARGIN + 14, 22, 800, c.text);
  text(
    [
      t("대형 {n}개", { n: total }),
      t("인원 {n}명", { n: doc.dancers.length }),
      t("무대 {width}×{depth}칸", { width: doc.stage.width, depth: doc.stage.depth }),
      pages > 1 && t("{at}/{all}장", { at: page, all: pages }),
    ]
      .filter(Boolean)
      .join(" · "),
    MARGIN,
    MARGIN + 38,
    13,
    400,
    c.sub,
  );

  const outline = stageOutline(shape);
  const r = Math.max(7, DANCER_RADIUS * scale);
  let y0 = MARGIN + TITLE_H;
  list.forEach((formation, j) => {
    const i = from + j;
    const col = j % cols;
    const row = Math.floor(j / cols);
    if (col === 0 && row > 0) y0 += rowH[row - 1] + GAP;
    const x0 = MARGIN + col * (CELL_W + GAP);
    text(fitText(`${i + 1}. ${formationLabel(formation, i)}`, 15, CELL_W, true), x0, y0 + 12, 15, 700, c.text);

    // 무대 (칸 가운데). 관객이 위면 관객 글자 아래에 무대를 두고 180° 돌려 그린다
    const panelY = y0 + HEAD + (flipped ? AUD : 0);
    const sx = x0 + (CELL_W - stageW) / 2;
    const sy = panelY + STAGE_PAD;
    const px = (x) => sx + (flipped ? b.x1 - x : x - b.x0) * scale;
    const py = (y) => sy + (flipped ? b.y1 - y : y - b.y0) * scale;
    items.push({ t: "rect", x: x0, y: panelY, w: CELL_W, h: stageH + STAGE_PAD * 2, r: 10, fill: c.panel });
    if (shape.floor) {
      const fx = [px(shape.floor.x0), px(shape.floor.x1)];
      const fy = [py(shape.floor.y0), py(shape.floor.y1)];
      items.push({
        t: "rect",
        x: Math.min(...fx),
        y: Math.min(...fy),
        w: Math.abs(fx[1] - fx[0]),
        h: Math.abs(fy[1] - fy[0]),
        stroke: c.floor,
        sw: 1,
        dash: [4, 4],
      });
    }
    items.push({
      t: "path",
      d: `${outline.map((p, k) => `${k ? "L" : "M"}${round2(px(p.x))} ${round2(py(p.y))}`).join("")}Z`,
      fill: c.stage,
      stroke: c.line,
      sw: 1.5,
    });
    // 가운데 선
    const mid = px(shape.width / 2);
    items.push({ t: "line", x1: mid, y1: py(0), x2: mid, y2: py(shape.depth), stroke: c.center, sw: 1 });

    if (marks) {
      for (const m of doc.stage.marks ?? []) {
        // 밝은 바탕에선 흰 테이프가 안 보여서 회색으로
        const color = !dark && m.color === "#f5f5f5" ? "#9ca3af" : m.color;
        items.push({ t: "mark", mark: m, x: px(m.x), y: py(m.y), rot: (m.rot || 0) + (flipped ? 180 : 0), scale, color });
      }
    }

    doc.dancers.forEach((dancer, no) => {
      const p = formation.positions?.[dancer.id];
      if (!p) return;
      const cx = px(p.x);
      const cy = py(p.y);
      items.push({ t: "circle", cx, cy, r, fill: dancer.color || "#ff655c", stroke: "rgba(0,0,0,0.3)", sw: 1 });
      if (names) {
        text(fitText(dancer.name, 11, 64), cx, cy + r + 8, 11, 600, c.name, { mid: true, halo: c.halo });
      } else {
        text(String(no + 1), cx, cy + 0.5, Math.round(r * 1.05), 700, "#ffffff", { mid: true });
      }
    });

    text(t("관객"), x0 + CELL_W / 2, flipped ? y0 + HEAD + AUD / 2 : y0 + HEAD + stageH + STAGE_PAD * 2 + AUD / 2, 12, 400, c.sub, {
      mid: true,
    });

    const top = y0 + HEAD + stageH + STAGE_PAD * 2 + AUD + 6;
    noteLines[j].forEach((line, k) => text(line, x0 + 4, top + NOTE_LINE * k + NOTE_LINE / 2, 13, 400, c.note));
  });
  return { width, height, items };
}
