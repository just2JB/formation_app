import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Keyboard, StyleSheet, TextInput } from "react-native";
import { useEvent } from "@/lib/hooks/useEvent";
import { useSteadyInput } from "@/lib/hooks/useSteadyInput";
import { colors } from "@/lib/theme";
import { NAME_MAX } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { Dancer } from "@/model/types";

type Props = {
  dancer: Dancer;
  onRename: (id: string, name: string) => void;
  /** 쓰다 만 이름을 먼저 반영하고 해야 하는 일이 있으면, 반영하는 함수를 여기에 모아 부른다 */
  flushers?: Set<() => void>;
  autoFocus?: boolean;
  /** 다 썼다 (포커스가 빠졌다) */
  onDone?: () => void;
};

/**
 * 웹 DancerNameInput.jsx 그대로: 다 쓰면(포커스가 빠지면) 반영, 비우면 원래 이름으로.
 * 앱: 쓰는 중에 창을 닫아도(바깥 누르기 · 뒤로) 쓴 이름을 잃지 않게 사라질 때도 반영한다
 * (웹은 닫힐 때 입력칸이 먼저 blur 되어 반영된다).
 */
export function DancerNameInput({ dancer, onRename, flushers, autoFocus, onDone }: Props) {
  const [value, setValue] = useState(dancer.name);
  const [focused, setFocused] = useState(false);
  const steady = useSteadyInput(33);
  /** 쓴 이름이 아직 반영되지 않았다 */
  const dirtyRef = useRef(false);
  // 되돌리기로 이름이 바뀌면 입력칸도 다시 채운다
  const [saved, setSaved] = useState(dancer.name);
  if (saved !== dancer.name) {
    setSaved(dancer.name);
    setValue(dancer.name);
  }
  useEffect(() => {
    dirtyRef.current = false;
  }, [dancer.name]);
  const commit = useEvent(() => {
    dirtyRef.current = false;
    const next = value.trim().slice(0, NAME_MAX);
    if (!next) setValue(dancer.name);
    else if (next !== dancer.name) onRename(dancer.id, next);
  });
  // layout effect: 화면을 나갈 때(뒤로) 편집기의 마지막 저장(useAutosave 정리)보다 먼저 이름을 넘긴다
  useLayoutEffect(() => {
    const flush = () => {
      if (dirtyRef.current) commit();
    };
    flushers?.add(flush);
    return () => {
      flushers?.delete(flush);
      flush();
    };
  }, [flushers, commit]);
  return (
    <TextInput
      value={value}
      onChangeText={(t) => {
        dirtyRef.current = true;
        setValue(t);
      }}
      maxLength={NAME_MAX}
      autoFocus={autoFocus}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        commit();
        onDone?.();
      }}
      onSubmitEditing={() => Keyboard.dismiss()}
      returnKeyType="done"
      selectTextOnFocus
      accessibilityLabel={t("{name} 이름", { name: dancer.name })}
      placeholderTextColor={colors.textMuted}
      style={[styles.input, steady, focused && styles.focused]}
    />
  );
}

// .fmPanel__nameInput (+ .fmSelOpts__nameRow 테두리 surface-2)
const styles = StyleSheet.create({
  input: {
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
  focused: { borderColor: colors.textMuted, backgroundColor: colors.surface },
});
