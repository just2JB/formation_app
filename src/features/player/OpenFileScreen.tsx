import { useNavigation, useRouter, type Href } from "expo-router";
import { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { tell } from "@/lib/dialogs";
import { useLeave } from "@/lib/hooks/useLeave";
import { useSlow } from "@/lib/hooks/useSlow";
import { forgetIncoming, lacksRoom, useIncoming } from "@/lib/media/incomingFile";
import { openIncoming } from "@/lib/storage/playerShelf";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";

const PLAYER = "/player" as Href;
/** 금방 끝나면 글을 보이지 않는다 */
const SLOW_MS = 500;

/** 다른 앱에서 영상 · 음원을 열었을 때: 플레이어에 넣고 바로 튼다 */
export function OpenFileScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const leave = useLeave(PLAYER);
  const file = useIncoming();
  const slow = useSlow(true, SLOW_MS);
  /** 다른 화면으로 넘어갔다 */
  const left = useRef(false);

  useEffect(() => {
    if (left.current) return undefined;
    let alive = true;
    const finish = (go: () => void) => {
      if (file) forgetIncoming(file);
      if (!alive) return;
      left.current = true;
      go();
    };
    // 파일 없이 이 주소로만 들어왔다
    if (!file) {
      finish(() => router.dismissTo(PLAYER));
      return undefined;
    }
    openIncoming(file.uri).then(
      ({ id }) =>
        finish(() => {
          const player = { pathname: "/play/[id]", params: { id } } as const;
          if (navigation.getState()!.routes.length > 2) {
            // 보던 화면이 아래에 있다: 뒤로 가면 그 화면이다. 플레이어를 보고 있었으면 그 화면이 새 파일로 바뀐다
            router.dismissTo(player);
          } else {
            // 목록뿐이면 플레이어 탭으로 바꿔 둔다: 뒤로 가면 방금 넣은 파일이 보인다
            router.dismissTo(PLAYER);
            router.push(player);
          }
        }),
      () =>
        finish(() => {
          leave();
          tell(t("파일을 열지 못했어요."), lacksRoom(file.uri) ? t("저장 공간이 부족해요.") : undefined);
        }),
    );
    return () => {
      alive = false;
    };
  }, [file, leave, navigation, router]);

  return (
    <View style={styles.screen}>
      <ActivityIndicator color={colors.text} />
      <Text style={styles.text}>{slow ? t("파일을 넣는 중") : " "}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: colors.bg },
  text: { color: colors.textSub, fontSize: 14 },
});
