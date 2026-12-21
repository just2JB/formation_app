import { Alert, Platform, type ModalProps } from "react-native";

/**
 * 편집기 창(Modal)이 가로 화면에서 열려도 세로로 돌리지 않게.
 * iOS Modal 기본값은 세로만이라, 앱이 가로를 허용(app.json orientation "default")하면
 * 창이 뜨는 순간 화면 전체가 세로로 돌아갔다가 닫으면 다시 돈다.
 */
export const MODAL_ORIENTATIONS: NonNullable<ModalProps["supportedOrientations"]> = [
  "portrait",
  "portrait-upside-down",
  "landscape",
  "landscape-left",
  "landscape-right",
];

/**
 * 확인 창: 앱은 Alert, 웹(react-native-web)은 Alert 가 아무것도 하지 않아 window.confirm 으로.
 * (웹 편집기는 modal(..., "confirm") 으로 같은 물음을 띄운다)
 */
export function confirmAsk(title: string, message: string, okText: string, onOk: () => void) {
  if (Platform.OS === "web") {
    const ask = (globalThis as { confirm?: (text: string) => boolean }).confirm;
    if (!ask || ask(`${title}\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: "취소", style: "cancel" },
    { text: okText, style: "destructive", onPress: onOk },
  ]);
}
