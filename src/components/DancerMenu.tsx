import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { MODAL_ORIENTATIONS } from "@/lib/dialogs";
import { colors } from "@/lib/theme";
import { DANCER_COLORS, NAME_MAX } from "@/model/formationModel";
import type { Dancer } from "./Stage";

type Props = {
  dancers: Dancer[];
  /** 누른 자리 (pageX · pageY) */
  x: number;
  y: number;
  onClose: () => void;
  onColor: (color: string) => void;
  onRename: (id: string, name: string) => void;
  onRemove: () => void;
  /** 3D 설정 (방향 · 높이) 열기. 편집 권한이 없으면 없음 */
  onPose3d?: () => void;
};

const MENU_W = 260;
const EDGE = 8;

/** 키보드 높이 (이름 칸을 고칠 때 메뉴가 가리지 않게 위로 민다) */
function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const a = Keyboard.addListener(showEvt, (e) => setHeight(e.endCoordinates?.height ?? 0));
    const b = Keyboard.addListener(hideEvt, () => setHeight(0));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return height;
}

/**
 * 웹 DancerMenu.jsx 그대로: 댄서를 꾹 누르면 그 자리에 뜨는 메뉴.
 * 고른 사람들의 이름(한 명씩) · 색(한꺼번에)을 바꾸거나 3D 설정(방향 · 높이)을 열거나 인원에서 뺀다.
 * 모양: .fmMenu (11-edit-polish.css: 16px 둥근 상자 · 8px 안쪽 여백) · 너비 260 · 손가락에 가리지 않게 누른 곳 위로, 자리가 없으면 아래로.
 */
export function DancerMenu({ dancers, x, y, onClose, onColor, onRename, onRemove, onPose3d }: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  const count = dancers.length;
  // 쓰다 만 이름: 메뉴 항목(빼기 · 3D 설정)을 누르면 먼저 반영한다 (웹은 입력칸이 먼저 blur 되어 반영)
  const flushers = useRef(new Set<() => void>());
  const flushNames = () => flushers.current.forEach((f) => f());

  // 창 크기가 바뀌면 닫는다 (웹 window resize → onClose).
  // 웹(react-native-web)의 창 크기는 visualViewport 를 따라 키보드가 올라와도 바뀌므로 window 'resize' 를 직접 듣는다
  // (레이아웃 뷰포트: 키보드로는 안 바뀜 — 그러지 않으면 이름 칸을 누르자마자 메뉴가 닫힌다)
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    window.addEventListener("resize", onClose);
    return () => window.removeEventListener("resize", onClose);
  }, [onClose]);
  const [dims] = useState({ W, H });
  useEffect(() => {
    if (Platform.OS === "web") return;
    if (Math.abs(dims.W - W) > 1 || Math.abs(dims.H - H) > 1) onClose();
  }, [W, H, dims, onClose]);

  if (count === 0) return null;
  // 자리 잡기 기준 크기: 웹은 모달이 붙은 레이아웃 뷰포트(window.innerWidth/innerHeight, 웹 DancerMenu.jsx 그대로).
  // useWindowDimensions 는 키보드가 올라오면 줄어들어(visualViewport) 메뉴가 키보드 뒤로 밀려난다
  const web = Platform.OS === "web" && typeof window !== "undefined";
  const PW = web ? window.innerWidth : W;
  const PH = web ? window.innerHeight : H;
  const sharedColor = dancers.every((d) => d.color === dancers[0].color) ? dancers[0].color : null;
  const width = Math.min(MENU_W, PW - EDGE * 2);
  const left = Math.min(Math.max(EDGE, x - width / 2), PW - width - EDGE);
  const above = y > PH * 0.45;
  // 키보드가 올라오면 그 위로 (네이티브: 웹은 Keyboard 이벤트가 없어 늘 0)
  const place =
    keyboard > 0
      ? { bottom: Math.max(keyboard + EDGE, above ? PH - y + 16 : 0) }
      : above
        ? { bottom: PH - y + 16 }
        : { top: y + 16 };
  const room = keyboard > 0 ? PH - keyboard - EDGE * 2 : above ? y - 16 - EDGE : PH - y - 16 - EDGE;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      supportedOrientations={MODAL_ORIENTATIONS}
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="메뉴 닫기" />
      <View
        style={[styles.menu, { left, width, maxHeight: Math.max(160, room) }, place]}
        accessibilityRole="menu"
        accessibilityLabel={count === 1 ? `${dancers[0].name} 옵션` : `${count}명 옵션`}
      >
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Text style={styles.title}>{count === 1 ? "이름" : `이름 (${count}명)`}</Text>
          <View style={styles.names}>
            {dancers.map((dancer) => (
              <View key={dancer.id} style={styles.nameRow}>
                <View style={[styles.swatchDot, { backgroundColor: dancer.color }]} />
                <DancerNameInput dancer={dancer} onRename={onRename} flushers={flushers.current} />
              </View>
            ))}
          </View>

          <Text style={styles.title}>색{count > 1 ? " (모두)" : ""}</Text>
          <View style={styles.swatches} accessibilityLabel="색 고르기">
            {DANCER_COLORS.map((color: string) => (
              <Pressable
                key={color}
                onPress={() => onColor(color)}
                accessibilityRole="button"
                accessibilityLabel={`색 ${color}`}
                accessibilityState={{ selected: sharedColor === color }}
                style={({ pressed }) => [
                  styles.swatch,
                  { backgroundColor: color },
                  sharedColor === color && styles.swatchActive,
                  pressed && styles.swatchPressed,
                ]}
              >
                <View style={styles.swatchInset} />
              </Pressable>
            ))}
          </View>

          {onPose3d ? (
            <Pressable
              style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
              onPress={() => {
                flushNames();
                onClose();
                onPose3d();
              }}
            >
              <Ionicons name="cube-outline" size={16} color={colors.text} />
              <Text style={styles.itemText}>3D 설정 (방향 · 높이)</Text>
            </Pressable>
          ) : null}
          <Pressable
            style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
            onPress={() => {
              flushNames();
              onClose();
              onRemove();
            }}
          >
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
            <Text style={[styles.itemText, { color: colors.danger }]}>인원에서 빼기</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

/**
 * 웹 DancerPanel.jsx DancerNameInput 그대로: 다 쓰면(포커스가 빠지면) 반영, 비우면 원래 이름으로.
 * 앱: 쓰는 중에 메뉴를 닫아도(바깥 누르기 · 뒤로) 쓴 이름을 잃지 않게 사라질 때도 반영한다
 * (웹은 닫힐 때 입력칸이 먼저 blur 되어 반영된다).
 */
function DancerNameInput({
  dancer,
  onRename,
  flushers,
}: {
  dancer: Dancer;
  onRename: (id: string, name: string) => void;
  flushers: Set<() => void>;
}) {
  const [value, setValue] = useState(dancer.name);
  const [focused, setFocused] = useState(false);
  // 사라질 때 쓰는 최신 값 (쓴 뒤 아직 반영 안 됨 = dirty)
  const latest = useRef({ value, dancer, onRename, dirty: false });
  latest.current.value = value;
  latest.current.dancer = dancer;
  latest.current.onRename = onRename;
  // 되돌리기로 이름이 바뀌면 입력칸도 다시 채운다
  useEffect(() => {
    setValue(dancer.name);
    latest.current.dirty = false;
  }, [dancer.name]);
  const commit = () => {
    const L = latest.current;
    L.dirty = false;
    const next = L.value.trim().slice(0, NAME_MAX);
    if (!next) {
      setValue(L.dancer.name);
      return;
    }
    if (next !== L.dancer.name) L.onRename(L.dancer.id, next);
  };
  useEffect(() => {
    const flush = () => {
      if (latest.current.dirty) commit();
    };
    flushers.add(flush);
    return () => {
      flushers.delete(flush);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flushers]);
  return (
    <TextInput
      value={value}
      onChangeText={(t) => {
        latest.current.dirty = true;
        setValue(t);
      }}
      maxLength={NAME_MAX}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onSubmitEditing={() => Keyboard.dismiss()}
      returnKeyType="done"
      selectTextOnFocus
      accessibilityLabel={`${dancer.name} 이름`}
      placeholderTextColor={colors.textMuted}
      style={[styles.nameInput, focused && styles.nameInputFocused]}
    />
  );
}

const styles = StyleSheet.create({
  // .fmMenu + 11-edit-polish.css: 8px 여백 · 16px 둥근 · 옅은 테두리 + 그림자
  menu: {
    position: "absolute",
    padding: 8,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "rgba(236, 236, 238, 0.08)",
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 18 },
    elevation: 16,
  },
  // .fmMenu__title: 2px 8px 6px · 0.75rem · muted
  title: { marginTop: 2, marginHorizontal: 8, marginBottom: 6, fontSize: 12, color: colors.textMuted },
  // .fmSelOpts__names
  names: { gap: 4, marginBottom: 8 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  swatchDot: { width: 14, height: 14, borderRadius: 7 },
  // .fmPanel__nameInput (+ .fmSelOpts__nameRow 테두리 surface-2)
  nameInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 5,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: colors.surface2,
    borderRadius: 8,
    backgroundColor: "transparent",
    color: colors.text,
    fontSize: 14,
  },
  nameInputFocused: { borderColor: colors.textMuted, backgroundColor: colors.surface },
  // .fmSelOpts__swatches · .fmSwatch
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 },
  swatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  swatchInset: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(0, 0, 0, 0.25)",
  },
  swatchActive: { borderColor: colors.text },
  swatchPressed: { transform: [{ scale: 0.88 }] },
  // .fmMenu__item: 10px · 10px 둥근 · 0.875rem
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  itemPressed: { backgroundColor: "rgba(242, 242, 243, 0.06)" },
  itemText: { color: colors.text, fontSize: 14 },
});
