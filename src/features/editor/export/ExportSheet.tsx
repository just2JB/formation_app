import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type Svg from "react-native-svg";
import { useSpot } from "@/features/helper/spots";
import { tell } from "@/lib/dialogs";
import { useLatest } from "@/lib/hooks/useLatest";
import { colors } from "@/lib/theme";
import { SHEET_RATIO, buildShareFile, layoutSheet, safeFileName, sheetPages } from "@/model/formationShare";
import { t } from "@/model/i18n";
import { OptionCard, OptionSheet, PillSwitch } from "../ui/OptionSheet";
import { saveImages, shareImage, shareText, type PngFile } from "./exportFile";
import { FormationSheet, type SheetLayout } from "./FormationSheet";
import { svgToPng } from "./svgToPng";

type Props = {
  doc: { title: string; stage: { marks?: unknown[] }; dancers: unknown[]; formations: unknown[] };
  /** 무대를 관객 위로 보고 있었으면 정리표도 그렇게 시작한다 */
  flipped: boolean;
  dropTop: number;
  onClose: () => void;
};

type Range = { from: number; to: number };

/** 미리보기 한 장을 화면에 그릴 때까지. 창이 먼저 뜨고 나서 무거운 그림을 그린다 (웹 60ms) */
const PREVIEW_DELAY_MS = 60;
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** 웹 ExportSheet.jsx 이식: 정리표 이미지 · 데이터 파일 */
export function ExportSheet({ doc, flipped, dropTop, onClose }: Props) {
  const { height } = useWindowDimensions();
  const [names, setNames] = useState(true);
  const [notes, setNotes] = useState(true);
  const [marks, setMarks] = useState(true);
  const [dark, setDark] = useState(true);
  const [audienceTop, setAudienceTop] = useState(flipped);
  const [previewPage, setPreviewPage] = useState(0);
  const [busy, setBusy] = useState<"image" | "share" | "file" | null>(null);
  const [boxW, setBoxW] = useState(0);
  const [ready, setReady] = useState(false);
  const svgRef = useRef<Svg>(null);

  const hasMarks = (doc.stage.marks ?? []).length > 0;
  const ranges = useMemo(() => sheetPages(doc.formations.length) as Range[], [doc.formations.length]);
  const pages = ranges.length;
  const page = Math.min(previewPage, pages - 1);
  const base = safeFileName(doc.title);

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  const layout = useMemo(
    () =>
      ready
        ? (layoutSheet(doc, { names, notes, marks, dark, flipped: audienceTop, ...ranges[page], page: page + 1, pages }) as SheetLayout)
        : null,
    [ready, doc, names, notes, marks, dark, audienceTop, ranges, page, pages],
  );
  const layoutRef = useLatest(layout);

  /** 지금 보이는 장을 그림으로 */
  const capture = async (index: number): Promise<PngFile> => {
    const shown = layoutRef.current;
    if (!shown) throw new Error(t("이미지를 만들지 못했어요."));
    const { from, to } = ranges[index];
    return {
      base64: await svgToPng(svgRef, Math.round(shown.width * SHEET_RATIO), Math.round(shown.height * SHEET_RATIO)),
      name: pages > 1 ? `${base} (${from + 1}-${to}).png` : `${base}.png`,
    };
  };

  const run = async (kind: NonNullable<typeof busy>, job: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind);
    try {
      await job();
    } catch (err) {
      tell((err instanceof Error && err.message) || t("내보내지 못했어요."));
    } finally {
      setBusy(null);
    }
  };

  const saveImage = () =>
    run("image", async () => {
      const items: PngFile[] = [];
      // 미리보기를 한 장씩 넘기며 그대로 담는다 (안 보이는 그림을 따로 그리지 않는다)
      for (let i = 0; i < pages; i += 1) {
        setPreviewPage(i);
        await nextFrame();
        await nextFrame();
        items.push(await capture(i));
      }
      setPreviewPage(page);
      const done = await saveImages(items);
      if (done) tell(done);
    });
  const sendImage = () => run("share", async () => shareImage(await capture(page)));
  const saveFile = () => run("file", () => shareText(`${base}.json`, JSON.stringify(buildShareFile(doc), null, 2)));

  return (
    <OptionSheet title={t("내보내기")} onClose={onClose} dropTop={dropTop}>
      <OptionCard title={t("정리표 이미지")}>
        <ScrollView
          style={[styles.preview, { maxHeight: height * 0.46 }]}
          contentContainerStyle={styles.previewBody}
          nestedScrollEnabled
          onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}
        >
          {layout && boxW > 0 ? (
            <FormationSheet layout={layout} width={boxW} svgRef={svgRef} />
          ) : (
            <Text style={styles.loading}>…</Text>
          )}
        </ScrollView>
        {pages > 1 ? (
          <View style={styles.pager}>
            <Pressable
              style={[styles.pageBtn, page === 0 && styles.off]}
              onPress={() => setPreviewPage(page - 1)}
              disabled={page === 0 || busy != null}
              accessibilityRole="button"
              accessibilityLabel={t("이전 장")}
            >
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </Pressable>
            <Text style={styles.pageText}>
              {page + 1} / {pages}
            </Text>
            <Pressable
              style={[styles.pageBtn, page >= pages - 1 && styles.off]}
              onPress={() => setPreviewPage(page + 1)}
              disabled={page >= pages - 1 || busy != null}
              accessibilityRole="button"
              accessibilityLabel={t("다음 장")}
            >
              <Ionicons name="chevron-forward" size={18} color={colors.text} />
            </Pressable>
          </View>
        ) : null}
        <View style={styles.opts}>
          <PillSwitch label={t("이름#표시")} value={names} onChange={setNames} />
          <PillSwitch label={t("메모#표시")} value={notes} onChange={setNotes} />
          {hasMarks ? <PillSwitch label={t("마킹 · 사물")} value={marks} onChange={setMarks} /> : null}
          <PillSwitch label={t("다크")} value={dark} onChange={setDark} />
          <PillSwitch label={t("관객 위")} value={audienceTop} onChange={setAudienceTop} />
        </View>
        <ImageRow>
          <BigButton
            text={busy === "image" ? t("만드는 중…") : pages > 1 ? t("이미지 {n}장 저장", { n: pages }) : t("이미지 저장")}
            disabled={busy != null || !layout}
            onPress={() => void saveImage()}
          />
          {/* 웹은 폰에서 저장을 누르면 공유 창이 뜬다. 앱은 사진 앱에 바로 저장하고, 보내기는 따로 둔다 */}
          {Platform.OS === "web" ? null : (
            <Pressable
              style={[styles.share, (busy != null || !layout) && styles.busy]}
              disabled={busy != null || !layout}
              onPress={() => void sendImage()}
              accessibilityRole="button"
              accessibilityLabel={pages > 1 ? t("지금 장 보내기") : t("이미지 보내기")}
            >
              <Ionicons name="share-outline" size={20} color={colors.text} />
            </Pressable>
          )}
        </ImageRow>
      </OptionCard>
      <OptionCard title={t("데이터 파일")} line spot="save-file">
        <View style={styles.btnRow}>
          <BigButton
            text={busy === "file" ? t("만드는 중…") : Platform.OS === "web" ? t("파일 저장") : t("파일 보내기")}
            disabled={busy != null}
            onPress={() => void saveFile()}
          />
        </View>
      </OptionCard>
    </OptionSheet>
  );
}

/** 자리는 창 안에서 등록해야 젤리가 창 위에 그려진다 */
function ImageRow({ children }: { children: ReactNode }) {
  const spotRef = useSpot("save-image");
  return (
    <View ref={spotRef} collapsable={false} style={styles.btnRow}>
      {children}
    </View>
  );
}

function BigButton({ text, disabled, onPress }: { text: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable style={[styles.big, disabled && styles.busy]} disabled={disabled} onPress={onPress} accessibilityRole="button">
      <Text style={styles.bigText}>{text}</Text>
    </Pressable>
  );
}

// 19-waveform-export.css (.fmExport__*)
const styles = StyleSheet.create({
  preview: { minHeight: 120, marginBottom: 10, borderRadius: 10, backgroundColor: "rgba(236,236,238,0.06)" },
  previewBody: { minHeight: 120, alignItems: "center", justifyContent: "center" },
  loading: { color: colors.textSub },
  pager: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, marginBottom: 10 },
  pageBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  pageText: { color: colors.textSub, fontSize: 13, fontVariant: ["tabular-nums"] },
  off: { opacity: 0.35 },
  opts: { flexDirection: "row", flexWrap: "wrap", gap: 8, columnGap: 14, marginBottom: 12 },
  btnRow: { flexDirection: "row", gap: 8 },
  big: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.text,
  },
  bigText: { color: colors.bg, fontSize: 15, fontWeight: "700" },
  busy: { opacity: 0.6 },
  share: {
    width: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(236,236,238,0.08)",
  },
});
