import type { ReactNode } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { PillSwitch } from "@/features/editor/ui/OptionSheet";
import { showClip } from "@/features/helper/helper";
import { JellyBody } from "@/features/helper/JellyBody";
import { HELPER_COLORS, HELPER_FIGURES, HELPER_RINGS, useHelperLook } from "@/features/helper/look";
import { RingSample } from "@/features/helper/RingSample";
import { useSpot } from "@/features/helper/spots";
import { useStartPractice } from "@/features/helper/useStartPractice";
import type { RunJob } from "@/lib/hooks/useJob";
import { useSquish } from "@/lib/hooks/useSquish";
import { SETTINGS, useSavedFlag } from "@/lib/storage/useSavedSetting";
import { colors } from "@/lib/theme";
import { CLIP_IDS } from "@/model/helperClips";
import { t } from "@/model/i18n";
import { SettingsGroup, SettingsRow } from "./SettingsGroup";

/** 젤리 도우미: 켜고 끄기, 꾸미기, 연습 다시 하기 */
export function HelperGroup({ busy, run }: { busy: boolean; run: RunJob }) {
  const [on, setOn] = useSavedFlag(SETTINGS.helper);
  const start = useStartPractice(run);
  const jellyRef = useSpot("jelly");
  const practiceRef = useSpot("practice");
  const clipsRef = useSpot("clips");
  return (
    <SettingsGroup title={t("도움말")}>
      <View ref={jellyRef} collapsable={false}>
        <SettingsRow label={t("도우미")}>
          <PillSwitch label={t("도우미")} bare value={on} onChange={setOn} />
        </SettingsRow>
        {on ? <Looks /> : null}
      </View>
      <View ref={practiceRef} collapsable={false}>
        <SettingsRow label={t("사용법 연습")} to="screen" disabled={busy} onPress={start} />
      </View>
      <View ref={clipsRef} collapsable={false}>
        <SettingsRow label={t("사용법 영상")} to="screen" onPress={() => showClip(CLIP_IDS[0], true)} />
      </View>
    </SettingsGroup>
  );
}

/** 고르면 큰 캐릭터가 바로 바뀌며 출렁인다 */
function Looks() {
  const { color, setColor, figureAt, setFigure, ringAt, setRing, ink, figure, own } = useHelperLook();
  const { style: squish, press, release, bounce } = useSquish("icon");
  return (
    <View style={styles.looks}>
      <View style={styles.top}>
        <Pressable onPressIn={press} onPressOut={release} accessible={false}>
          <Animated.View style={[styles.big, squish]}>
            <JellyBody size={BIG} color={ink} figure={figure} />
          </Animated.View>
        </Pressable>
        <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel={t("도우미 색")}>
          {HELPER_COLORS.map(([value, name], i) => (
            <Pressable
              key={value}
              style={[styles.swatch, i === color && { borderColor: value }]}
              hitSlop={{ top: 8, bottom: 8, left: 2, right: 2 }}
              onPress={() => {
                setColor(i);
                bounce();
              }}
              accessibilityRole="radio"
              accessibilityLabel={t(name)}
              aria-checked={i === color}
            >
              <View style={[styles.paint, { backgroundColor: value }]} />
            </Pressable>
          ))}
        </View>
      </View>
      <Picks title={t("캐릭터")}>
        {HELPER_FIGURES.map(({ key, name }, i) => (
          <Tile
            key={key}
            name={t(name)}
            on={i === figureAt}
            onPress={() => {
              setFigure(i);
              bounce();
            }}
          >
            <JellyBody size={28} color={ink} figure={key} />
          </Tile>
        ))}
      </Picks>
      <Picks title={t("테두리")}>
        {HELPER_RINGS.map(({ look, name }, i) => (
          <Tile key={look ?? "own"} name={t(name)} on={i === ringAt} onPress={() => setRing(i)}>
            <RingSample look={look ?? own} color={ink} width={40} />
            {look ? null : (
              <View style={styles.auto}>
                <Text style={styles.autoText} numberOfLines={1} allowFontScaling={false}>
                  {t("맞춤")}
                </Text>
              </View>
            )}
          </Tile>
        ))}
      </Picks>
    </View>
  );
}

function Picks({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.picks}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.tiles} accessibilityRole="radiogroup" accessibilityLabel={title}>
        {children}
      </View>
    </View>
  );
}

function Tile({ name, on, onPress, children }: { name: string; on: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable style={[styles.tile, on && styles.on]} onPress={onPress} accessibilityRole="radio" accessibilityLabel={name} aria-checked={on}>
      {children}
    </Pressable>
  );
}

const BIG = 72;

const styles = StyleSheet.create({
  looks: { gap: 14, paddingHorizontal: 12, paddingBottom: 16, paddingTop: 2 },
  top: { flexDirection: "row", alignItems: "center", gap: 18, paddingLeft: 4 },
  big: { width: BIG, height: BIG, transformOrigin: "50% 95%" },
  swatches: { flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", gap: 4 },
  swatch: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
  paint: { width: 20, height: 20, borderRadius: 10 },
  picks: { gap: 6 },
  title: { color: colors.textSub, fontSize: 12, fontWeight: "600", paddingLeft: 4 },
  tiles: { flexDirection: "row", gap: 2 },
  tile: { flex: 1, maxWidth: 60, height: 46, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  on: { backgroundColor: colors.surface3 },
  auto: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  autoText: { color: colors.text, fontSize: 9, fontWeight: "700" },
});
