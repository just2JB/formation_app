import type { ModalProps } from "react-native";
import { t } from "@/model/i18n";
import { openDialog, type DialogButton } from "./dialogQueue";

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

/** 알림 창 (웹 modal(message)) */
export const tell = (title: string, message?: string) => openDialog({ title, message, buttons: [{ text: t("확인"), cancel: true }] });

/** 여럿 가운데 고르는 창. 그만두는 버튼은 맨 뒤에 */
export const askChoice = (title: string, message: string, buttons: DialogButton[]) => openDialog({ title, message, buttons });

/** 확인 창 (웹 modal(message, "confirm")) */
export const confirmAsk = (title: string, message: string, okText: string, onOk: () => void) =>
  askChoice(title, message, [{ text: okText, onPress: onOk }, { text: t("취소"), cancel: true }]);

/** 확인 창을 띄우고 답을 기다린다 → 그러겠다고 했는지 */
export const confirmed = (title: string, message: string, okText: string) =>
  new Promise<boolean>((resolve) =>
    askChoice(title, message, [
      { text: okText, onPress: () => resolve(true) },
      { text: t("취소"), cancel: true, onPress: () => resolve(false) },
    ]),
  );

/** 지울지 묻는 확인 창: 버튼이 빨갛다 */
export const confirmRemove = (title: string, message: string, okText: string, onOk: () => void) =>
  askChoice(title, message, [{ text: okText, onPress: onOk, danger: true }, { text: t("취소"), cancel: true }]);
