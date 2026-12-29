import { useRef, type ComponentRef, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SpotScroll } from "@/features/helper/HelperWindow";
import { DeckContext } from "@/features/helper/spots";
import { colors } from "@/lib/theme";
import type { Landscape } from "./hooks/useLandscape";
import { TimelineDock } from "./TimelineDock";
import { DismissZone } from "./ui/DismissZone";

type Props = {
  land: Landscape;
  /** 무대 위 도구 줄 · 마킹 막대 */
  top: ReactNode;
  stage: ReactNode;
  /** 무대 아래 (스크롤하면 보인다) */
  under: ReactNode;
  timeline: ReactNode;
  /** 맨 아래 재생 줄 */
  dock: ReactNode;
  /** 고른 사람 띠가 타임라인 자리에 떠 있다 */
  covered: boolean;
  onDismiss: () => void;
};

/** 폰 가로: 본문은 세로로 스크롤하고, 맨 아래 재생 줄 위에 타임라인을 띄운다 (웹 21-landscape.css) */
export function LandscapeBody({ land, top, stage, under, timeline, dock, covered, onDismiss }: Props) {
  const { body, dock: dockBox } = land;
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  return (
    <>
      <View {...body.box} style={styles.body}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          scrollEnabled={land.scrolls}
          bounces={false}
          alwaysBounceVertical={false}
          overScrollMode="never"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onContentSizeChange={land.onContentSize}
        >
          {top}
          {/* 재생 모드의 무대는 이 칸의 높이를 그대로 쓴다: 잰 뒤에 그려야 크기가 한 번에 맞는다 */}
          {body.size.h > 0 ? stage : null}
          {/* 타임라인이 덮고 있어서, 젤리가 가리킬 때는 타임라인을 내린다 */}
          <DeckContext value="down">
            <SpotScroll scroll={scrollRef}>
              <DismissZone onDismiss={onDismiss}>{under}</DismissZone>
            </SpotScroll>
          </DeckContext>
        </ScrollView>
      </View>

      <TimelineDock
        hidden={covered}
        bottom={dockBox.size.h}
        folded={land.folded}
        onToggleFold={land.toggleFold}
        onHeight={land.onTimelineHeight}
        onDismiss={onDismiss}
      >
        <DeckContext value="up">{timeline}</DeckContext>
      </TimelineDock>

      <View {...dockBox.box} style={styles.dock}>
        <DismissZone onDismiss={onDismiss}>{dock}</DismissZone>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  content: { flexGrow: 1 },
  dock: { zIndex: 20, backgroundColor: colors.bg },
});
