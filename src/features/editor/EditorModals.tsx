import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg from "react-native-svg";
import { PopMenu } from "@/components/PopMenu";
import { TextPrompt } from "@/components/TextPrompt";
import { trashNote } from "@/lib/cloud/cloudCopy";
import { confirmRemove } from "@/lib/dialogs";
import { colors, radius } from "@/lib/theme";
import {
  NAME_MAX,
  TITLE_MAX,
  formationLabel,
  markObject,
  renameFormation,
  resizeStage,
  setFormationCenter,
  setMarks,
  setNote,
} from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { ChoreoDoc } from "@/model/types";
import { useHelper } from "@/features/helper/helper";
import { EditorSheet } from "./EditorSheet";
import type { EditorState } from "./hooks/useEditor";
import type { SaveNotice } from "./hooks/useSave";
import type { Prompt } from "./hooks/useWindows";
import { AddFormationModal } from "./panels/AddFormationModal";
import { BackupPanel } from "./panels/BackupPanel";
import { DancerPanel } from "./panels/DancerPanel";
import { FormationNoteModal } from "./panels/FormationNoteModal";
import { StageSettings } from "./panels/StageSettings";
import { PresetModal } from "./preset/PresetModal";
import { MarkGlyph } from "./stage/MarkGlyph";
import { FormationCardMenu } from "./timeline/FormationCardMenu";

/** 편집 화면에서 여는 메뉴 · 창: 대형 추가 · 프리셋 · 인원 · 무대 · 메모 · 백업 · 이름. 닫혀 있는 것은 만들지 않는다 */
export function EditorModals({ editor }: { editor: EditorState }) {
  const { canEdit, now, view, selection, marks, moves, formations, dancers, save, startMarking } = editor;
  const { shown, open, close } = editor.windows;
  const { doc, commit } = editor.edits;
  const index = now.editIndex;
  const last = doc.formations.length - 1;
  const labelOf = (i: number): string => formationLabel(doc.formations[i], i);
  const { card, preset, stageMenu } = shown;
  const carded = card ? doc.formations[card.index] : null;
  const deleteNote = save.deviceBackups
    ? t("저장한 버전까지 모두 지워지고 되살릴 수 없어요.")
    : trashNote(editor.stageVideo.video != null);
  const noted = shown.note ? doc.formations.findIndex((f) => f.id === shown.note) : -1;

  return (
    <>
      {shown.add ? (
        <AddFormationModal
          anchor={shown.add}
          currentLabel={labelOf(index)}
          onDuplicateCurrent={() => formations.duplicate(index)}
          onDuplicateLast={() => formations.duplicate(last)}
          onPreset={() => open("preset", "new")}
          onClose={() => close("add")}
        />
      ) : null}

      {preset ? (
        <PresetModal
          doc={doc}
          basePositions={doc.formations[preset === "selection" ? index : last].positions}
          baseLabel={labelOf(preset === "selection" ? index : last)}
          flipped={view.flipped}
          view3d={view.view3d}
          onlyIds={preset === "selection" ? selection.ids : null}
          onConfirm={preset === "selection" ? moves.arrange : formations.append}
          onClose={() => close("preset")}
        />
      ) : null}

      {shown.dancers ? (
        <EditorSheet title={t("인원")} count={doc.dancers.length} tall onClose={() => close("dancers")}>
          <DancerPanel
            doc={doc}
            selectedIds={selection.ids}
            onSelectIds={selection.set}
            onRename={dancers.rename}
            onColor={dancers.recolor}
            onRemove={dancers.remove}
            onAddDancer={() => {
              close("dancers");
              open("prompt", { kind: "addDancer" });
            }}
            teamId={save.teamId}
            onAddMembers={dancers.addMembers}
            onSetCenter={(i, id) => commit(setFormationCenter(doc, i, id))}
          />
        </EditorSheet>
      ) : null}

      {shown.stage ? (
        <EditorSheet title={t("무대 설정")} onClose={() => close("stage")}>
          <StageSettings
            stage={doc.stage}
            flipped={view.flipped}
            onToggleFlipped={view.toggle.flipped}
            onResize={(stage) => commit(resizeStage(doc, stage))}
            onStartMarking={() => {
              close("stage");
              startMarking();
            }}
            onClearMarks={() =>
              confirmRemove(t("마킹 · 사물 모두 지우기"), t("{n}개를 모두 지울까요?", { n: doc.stage.marks?.length ?? 0 }), t("지우기"), () =>
                commit(setMarks(doc, [])),
              )
            }
            onDelete={() =>
              confirmRemove(t("이 대형 전체 삭제"), deleteNote, t("삭제"), () => {
                close("stage");
                void save.removeDoc();
              })
            }
          />
        </EditorSheet>
      ) : null}

      {noted >= 0 ? (
        <FormationNoteModal
          key={shown.note}
          index={noted}
          label={labelOf(noted)}
          note={doc.formations[noted].note ?? ""}
          canEdit={canEdit}
          onSave={(text) => commit(setNote(doc, noted, text))}
          onClose={() => close("note")}
        />
      ) : null}

      {card && carded ? (
        <FormationCardMenu
          x={card.x}
          y={card.y}
          index={card.index}
          count={doc.formations.length}
          name={carded.name}
          full={formations.full}
          holdMs={carded.holdMs}
          onDone={(action, name) => formations.onCard(card.index, action, name)}
          onClose={() => close("card")}
        />
      ) : null}

      {shown.backups ? (
        <EditorSheet title={t("백업 · 되돌리기")} side="right" onClose={() => close("backups")}>
          {save.notice.stuck ? <SaveAlert notice={save.notice} /> : null}
          {save.deviceBackups ? (
            <BackupPanel source={save.deviceBackups} flushSave={save.flush} />
          ) : (
            <BackupPanel source={save.cloudBackups} flushSave={save.flush} />
          )}
        </EditorSheet>
      ) : null}

      {/* 빈 무대 오른쪽 버튼 (웹 빌드에서만) */}
      {stageMenu ? (
        <PopMenu
          x={stageMenu.x}
          y={stageMenu.y}
          label={t("무대 메뉴")}
          onClose={() => close("stageMenu")}
          items={[
            {
              key: "mark",
              glyph: (
                <Svg width={16} height={16} viewBox="-0.3 -0.3 0.6 0.6">
                  <MarkGlyph {...marks.tool} strokeWidth={0.07} fit={0.44} />
                </Svg>
              ),
              label: markObject(marks.tool) ? t("여기에 {label} 놓기", { label: t(markObject(marks.tool)!.label) }) : t("여기에 마킹"),
              disabled: marks.full,
              onPress: () => marks.place(stageMenu.point),
            },
            { key: "marks", icon: "brush-outline", label: t("마킹 · 사물 편집"), onPress: startMarking },
            ...(moves.canPaste
              ? [{ key: "paste", icon: "clipboard-outline" as const, label: t("위치 붙여넣기"), onPress: moves.paste }]
              : []),
            {
              key: "all",
              icon: "checkmark-done-outline",
              label: t("모두 선택"),
              disabled: doc.dancers.length === 0,
              onPress: () => selection.set(doc.dancers.map((d) => d.id)),
            },
            { key: "stage", icon: "resize-outline", label: t("무대 설정"), onPress: () => open("stage") },
          ]}
        />
      ) : null}

      {shown.prompt ? (
        <DocPrompt
          prompt={shown.prompt}
          doc={doc}
          onTitle={(title) => commit({ ...doc, title })}
          onName={(index, name) => commit(renameFormation(doc, index, name))}
          onHold={formations.setHold}
          onAddDancers={dancers.addNames}
          onClose={() => close("prompt")}
        />
      ) : null}
    </>
  );
}

/** 저장이 막혔을 때 백업 창 위의 안내 */
function SaveAlert({ notice }: { notice: SaveNotice }) {
  return (
    <View style={styles.alert} accessibilityRole="alert">
      <Text style={styles.alertText}>{notice.help}</Text>
      <Pressable style={styles.alertBtn} onPress={notice.fix.run} accessibilityRole="button">
        <Text style={styles.alertBtnText}>{notice.fix.label}</Text>
      </Pressable>
    </View>
  );
}

type DocPromptProps = {
  prompt: Prompt;
  doc: ChoreoDoc;
  onTitle: (title: string) => void;
  onName: (index: number, name: string) => void;
  onHold: (index: number, sec: number) => void;
  onAddDancers: (names: string) => void;
  onClose: () => void;
};

/** 글자를 적는 창의 제목 · 처음 글자 · 최대 길이 */
function promptOf(prompt: Prompt, doc: ChoreoDoc, practicing: boolean) {
  switch (prompt.kind) {
    case "title":
      return { title: t("대형 이름#문서"), initial: doc.title, maxLength: TITLE_MAX };
    case "name": {
      const index = doc.formations.findIndex((f) => f.id === prompt.id);
      return { title: t("대형 이름"), initial: doc.formations[index]?.name ?? "", placeholder: t("대형 {n}", { n: index + 1 }), maxLength: NAME_MAX };
    }
    case "hold":
      return { title: t("이 대형 길이 (초)"), initial: String((doc.formations[prompt.index]?.holdMs ?? 0) / 1000), maxLength: 6 };
    case "addDancer":
      // 연습에서는 확인만 눌러도 넘어가게 이름을 채워 둔다
      return { title: t("인원 추가 (쉼표로 여러 명)"), initial: practicing ? t("인원 {n}#이름", { n: doc.dancers.length + 1 }) : "", maxLength: 400 };
  }
}

function DocPrompt({ prompt, doc, onTitle, onName, onHold, onAddDancers, onClose }: DocPromptProps) {
  const practicing = useHelper((now) => now.practice != null);
  const submit = (value: string) => {
    onClose();
    const text = value.trim();
    if (prompt.kind === "name") {
      // 비우면 "대형 3"처럼 번호로 부른다
      const index = doc.formations.findIndex((f) => f.id === prompt.id);
      if (index >= 0 && text !== doc.formations[index].name) onName(index, text);
      return;
    }
    if (!text) return;
    if (prompt.kind === "title") {
      const title = text.slice(0, TITLE_MAX);
      if (title !== doc.title) onTitle(title);
    } else if (prompt.kind === "addDancer") onAddDancers(text);
    else {
      const sec = Number(text.replace(",", "."));
      if (Number.isFinite(sec) && sec > 0) onHold(prompt.index, sec);
    }
  };
  return (
    <TextPrompt
      {...promptOf(prompt, doc, practicing)}
      keyboardType={prompt.kind === "hold" ? "decimal-pad" : "default"}
      onCancel={onClose}
      onSubmit={submit}
    />
  );
}

const styles = StyleSheet.create({
  alert: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "rgba(239,68,68,0.12)",
  },
  alertText: { flex: 1, color: colors.text, fontSize: 13, fontWeight: "600" },
  alertBtn: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.08)",
  },
  alertBtnText: { color: colors.text, fontSize: 12.5, fontWeight: "600" },
});
