import { Alert, Platform, type ModalProps } from "react-native";
import { t } from "@/model/i18n";

/**
 * 편집기 창(Modal)이 가로 화면에서 열려도 세로로 돌리지 않게.
 * iOS Modal 기본값은 세로만이라, 앱이 가로를 허용(app.json orientation "default")하면
 * 창이 뜨는 순간 화면 전체가 세로로 돌아갔다가 닫으면 다시 돈다.
 */
const MODAL_ORIENTATIONS: NonNullable<ModalProps["supportedOrientations"]> = [
  "portrait",
  "portrait-upside-down",
  "landscape",
  "landscape-left",
  "landscape-right",
];

/**
 * 편집기 창(Modal)이 모두 같이 쓰는 값.
 * 안드로이드 두 값: 실제 빌드(edge-to-edge)의 창은 화면 끝까지 차고 키보드가 올라와도 줄지 않는데,
 * Expo Go 에서는 시스템 막대를 피하고 키보드만큼 스스로 줄어든다. 켜 두면 어디서나 앞의 것이라
 * 막대(useBarInsets · SafeAreaView)와 키보드(useKeyboardInset)를 우리가 한 번만 비키면 된다.
 */
export const MODAL_PROPS: Pick<ModalProps, "supportedOrientations" | "statusBarTranslucent" | "navigationBarTranslucent"> = {
  supportedOrientations: MODAL_ORIENTATIONS,
  statusBarTranslucent: true,
  navigationBarTranslucent: true,
};

/** 알림 창 (웹 modal(message)). 웹 빌드는 Alert 가 아무것도 하지 않아 window.alert 로 */
export function tell(title: string, message?: string) {
  if (Platform.OS === "web") {
    (globalThis as { alert?: (text: string) => void }).alert?.(message ? `${title}\n${message}` : title);
    return;
  }
  Alert.alert(title, message, [{ text: t("확인") }]);
}

/**
 * 확인 창: 앱은 Alert, 웹(react-native-web)은 Alert 가 아무것도 하지 않아 window.confirm 으로.
 * (웹 편집기는 modal(..., "confirm") 으로 같은 물음을 띄운다)
 */
function ask(title: string, message: string, okText: string, onOk: () => void, style: "default" | "destructive") {
  if (Platform.OS === "web") {
    const confirm = (globalThis as { confirm?: (text: string) => boolean }).confirm;
    if (!confirm || confirm(message ? `${title}\n${message}` : title)) onOk();
    return;
  }
  Alert.alert(title, message || undefined, [
    { text: t("취소"), style: "cancel" },
    { text: okText, style, onPress: onOk },
  ]);
}

export const confirmAsk = (title: string, message: string, okText: string, onOk: () => void) => ask(title, message, okText, onOk, "default");

/** 지울지 묻는 확인 창 */
export const confirmRemove = (title: string, message: string, okText: string, onOk: () => void) => ask(title, message, okText, onOk, "destructive");

type Choice = { text: string; onPress?: () => void; cancel?: boolean; danger?: boolean };

/** 여럿 가운데 고르기 (안드로이드 Alert 는 세 개까지). 웹 빌드는 차례로 하나씩 묻는다 */
export function askChoice(title: string, message: string, choices: Choice[]) {
  if (Platform.OS === "web") {
    const confirm = (globalThis as { confirm?: (text: string) => boolean }).confirm;
    choices.find((c) => !c.cancel && confirm?.(`${title}\n${message}\n\n${t("확인")}: ${c.text}`))?.onPress?.();
    return;
  }
  Alert.alert(
    title,
    message,
    choices.map(({ text, onPress, cancel, danger }) => ({ text, onPress, style: cancel ? "cancel" : danger ? "destructive" : "default" })),
  );
}
