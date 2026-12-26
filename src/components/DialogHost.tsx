import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { Keyboard, Modal, Platform, StyleSheet } from "react-native";
import { FullWindowOverlay } from "react-native-screens";
import { closeDialog, currentDialog, subscribeDialogs, type DialogButton, type OpenDialog } from "@/lib/dialogQueue";
import { MODAL_PROPS } from "@/lib/dialogs";
import { colors } from "@/lib/theme";
import { DialogBackdrop, DialogCard } from "./DialogCard";
import { WordText } from "./WordText";

/** 뜨자마자 눌린 것은 앞 화면이나 앞 창의 버튼을 두 번 두드린 것이다 */
const EARLY_MS = 300;

/** 앱이 알리고 묻는 창 (lib/dialogs 의 tell · confirmAsk · confirmRemove · askChoice). 맨 바깥에 하나만 둔다 */
export function DialogHost() {
  const dialog = useSyncExternalStore(subscribeDialogs, currentDialog, currentDialog);
  useEffect(() => {
    if (dialog) Keyboard.dismiss();
  }, [dialog]);
  if (!dialog) return null;
  const cancel = () => closeDialog(dialog, dialog.buttons.find((one) => one.cancel));
  return (
    <OnTop onBack={cancel}>
      {/* 바깥을 눌러도 닫히지 않는다: 읽기 전에 사라지거나 묻던 일이 흐지부지되지 않게 */}
      <DialogBackdrop onEscape={cancel}>
        <Ask key={dialog.id} dialog={dialog} />
      </DialogBackdrop>
    </OnTop>
  );
}

/**
 * 열려 있는 시트 · 메뉴보다 위에 그린다.
 * 안드로이드와 웹 빌드는 나중에 뜬 Modal 이 위에 온다. iOS 는 Modal 이 떠 있는 동안 다른 Modal 을 띄우지 못해, 앱의 창에 바로 얹는다.
 */
function OnTop({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  if (Platform.OS === "ios") return <FullWindowOverlay>{children}</FullWindowOverlay>;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onBack} {...MODAL_PROPS}>
      {children}
    </Modal>
  );
}

function Ask({ dialog }: { dialog: OpenDialog }) {
  const { title, message, buttons } = dialog;
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, []);
  const press = (button: DialogButton) => {
    if (Date.now() - openedAt.current >= EARLY_MS) closeDialog(dialog, button);
  };
  return (
    <DialogCard role="alertdialog" title={title} buttons={buttons} onPress={press}>
      {message ? <WordText style={styles.message}>{message}</WordText> : null}
    </DialogCard>
  );
}

const styles = StyleSheet.create({ message: { color: colors.textSub, fontSize: 14.5, lineHeight: 22 } });
