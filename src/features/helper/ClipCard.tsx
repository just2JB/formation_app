import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { BackHandler, Pressable, StyleSheet, Text, View } from "react-native";
import { Jelly } from "@/components/Jelly";
import { Reveal } from "@/components/Reveal";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { SETTINGS, useSavedSetting } from "@/lib/storage/useSavedSetting";
import { colors, radius } from "@/lib/theme";
import { CLIP_H, CLIP_IDS, CLIP_W, CLIPS, type ClipId } from "@/model/helperClips";
import { TOPICS } from "@/model/helperTopics";
import { t } from "@/model/i18n";
import { ClipView } from "./ClipView";
import { closeClip, lead, showClip, useHelper, whyNot } from "./helper";
import { JellyBody } from "./JellyBody";
import { useHelperLook } from "./look";

/** 영상의 동작을 직접 해 볼 자리 (helperTopics 의 id) */
const TRY: Record<ClipId, string> = { select: "area", pose: "pose", curve: "curve", card: "card", loop: "loop" };
/** 본 영상으로 적어 둔다 (몇 번째인지를 두 배씩) */
export const clipBit = (id: ClipId) => 2 ** CLIP_IDS.indexOf(id);

const PAD = 14;
/** 폰 가로: 그림 옆 글의 폭 · 그 사이 */
const SIDE_W = 270;
const GAP = 14;

/** 사용법 영상을 보이는 창. all: 설정에서 열어 다섯 가지를 넘겨 본다 */
export function ClipCard({ id, all }: { id: ClipId; all: boolean }) {
  const { width, height, wide, land } = useEditorLayout();
  const insets = useBarInsets();
  const [seen, setSeen] = useSavedSetting(SETTINGS.helperClips);
  const bit = clipBit(id);
  useEffect(() => {
    if (!(seen & bit)) setSeen(seen | bit);
  }, [seen, bit, setSeen]);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      closeClip();
      return true;
    });
    return () => back.remove();
  }, []);

  const across = width - insets.left - insets.right;
  // 폰 가로는 그림 옆에 글을 둔다
  const art = land ? Math.min(across * 0.5, across - 20 - PAD * 2 - GAP - SIDE_W, ((height - insets.top - insets.bottom - 20 - PAD * 2) * CLIP_W) / CLIP_H) : Math.min(wide ? 420 : 400, across - 20) - PAD * 2;
  const place = land ? { alignSelf: "center" as const, top: insets.top + 10 } : wide ? styles.middle : { alignSelf: "center" as const, bottom: insets.bottom + 10 };
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={[StyleSheet.absoluteFill, styles.scrim]} onPress={closeClip} accessibilityLabel={t("닫기")} />
      <View style={[styles.place, place]} pointerEvents="box-none">
        <Reveal from={14} ms={200} style={[styles.card, land && styles.cardLand]}>
          <Body key={id} id={id} all={all} art={art} land={land} />
        </Reveal>
      </View>
    </View>
  );
}

function Body({ id, all, art, land }: { id: ClipId; all: boolean; art: number; land: boolean }) {
  const clip = CLIPS[id];
  const { ink, figure } = useHelperLook();
  const practicing = useHelper((state) => state.practice != null);
  const [jump, setJump] = useState({ step: 0, no: 0 });
  const [now, setNow] = useState(0);
  const topic = TOPICS.find((one) => one.id === TRY[id]);
  const at = CLIP_IDS.indexOf(id);
  const turn = (by: number) => showClip(CLIP_IDS[(at + by + CLIP_IDS.length) % CLIP_IDS.length], true);
  return (
    <>
      {land ? <Art clip={clip} width={art} jump={jump} onStep={setNow} /> : null}
      <View style={land ? styles.side : null} accessibilityViewIsModal>
        <View style={styles.head}>
          <JellyBody size={26} color={ink} figure={figure} />
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
            {t(clip.title)}
          </Text>
          <Pressable style={styles.icon} onPress={closeClip} hitSlop={6} accessibilityRole="button" accessibilityLabel={t("닫기")}>
            <Ionicons name="close" size={20} color={colors.textSub} />
          </Pressable>
        </View>
        {land ? null : <Art clip={clip} width={art} jump={jump} onStep={setNow} />}
        <View style={styles.steps}>
          {clip.steps.map(({ text }, i) => {
            const on = i === now;
            return (
              <Pressable
                key={t(text)}
                style={[styles.step, on && styles.stepOn]}
                onPress={() => setJump(({ no }) => ({ step: i, no: no + 1 }))}
                accessibilityRole="button"
                aria-current={on ? "step" : undefined}
                accessibilityState={{ selected: on }}
              >
                <View style={[styles.no, on && styles.noOn]}>
                  <Text style={[styles.noText, on && styles.noTextOn]} allowFontScaling={false}>
                    {i + 1}
                  </Text>
                </View>
                <Text style={[styles.stepText, on && styles.stepTextOn]} numberOfLines={2}>
                  {t(text)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.foot}>
          {all ? (
            <>
              <Turn icon="chevron-back" label={t("이전 영상")} onPress={() => turn(-1)} />
              <Text style={styles.count}>
                {at + 1} / {CLIP_IDS.length}
              </Text>
              <Turn icon="chevron-forward" label={t("다음 영상")} onPress={() => turn(1)} />
            </>
          ) : null}
          {topic && !whyNot(topic) ? (
            <Jelly feel="chip" style={styles.try} onPress={() => (practicing ? closeClip() : lead(topic))} accessibilityRole="button">
              <Text style={styles.tryText}>{t("직접 해 보기")}</Text>
            </Jelly>
          ) : null}
        </View>
      </View>
    </>
  );
}

function Art(props: Parameters<typeof ClipView>[0]) {
  return (
    <View style={styles.art}>
      <ClipView {...props} />
    </View>
  );
}

function Turn({ icon, label, onPress }: { icon: "chevron-back" | "chevron-forward"; label: string; onPress: () => void }) {
  return (
    <Jelly feel="icon" style={styles.turn} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={18} color={colors.text} />
    </Jelly>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: "rgba(0,0,0,0.5)" },
  place: { position: "absolute" },
  middle: { left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  card: {
    padding: PAD,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
    backgroundColor: colors.surface,
    boxShadow: "0px 18px 40px -14px rgba(0,0,0,0.6)",
  },
  cardLand: { flexDirection: "row", gap: GAP },
  side: { width: SIDE_W, justifyContent: "center" },
  head: { flexDirection: "row", alignItems: "center", gap: 8, height: 32, marginBottom: 10 },
  title: { flex: 1, minWidth: 0, color: colors.text, fontSize: 16, fontWeight: "700" },
  icon: { width: 32, height: 32, marginRight: -4, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  art: { alignSelf: "center", borderRadius: 14, overflow: "hidden", backgroundColor: colors.bg },
  steps: { gap: 2, marginTop: 10 },
  step: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 12 },
  stepOn: { backgroundColor: colors.surface2 },
  no: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface3 },
  noOn: { backgroundColor: colors.text },
  noText: { color: colors.textSub, fontSize: 11, fontWeight: "700" },
  noTextOn: { color: colors.bg },
  stepText: { flex: 1, minWidth: 0, color: colors.textSub, fontSize: 14, lineHeight: 19 },
  stepTextOn: { color: colors.text, fontWeight: "600" },
  foot: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 12 },
  turn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  count: { minWidth: 44, textAlign: "center", color: colors.textSub, fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
  try: { height: 36, marginLeft: "auto", paddingHorizontal: 16, borderRadius: radius.pill, justifyContent: "center", backgroundColor: colors.text },
  tryText: { color: colors.bg, fontSize: 14, fontWeight: "700" },
});
