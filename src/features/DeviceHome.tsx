import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, StyleSheet, Text } from "react-native";
import { ChoreoList, type CardTag } from "@/components/ChoreoList";
import { HomeHeader, type HomeTabs } from "@/components/HomeHeader";
import { PopMenu } from "@/components/PopMenu";
import { useAuth } from "@/lib/AuthContext";
import { dropLinks, readLinks } from "@/lib/cloudCopy";
import { confirmAsk } from "@/lib/dialogs";
import {
  copyChoreography,
  createChoreography,
  deleteChoreography,
  listChoreographies,
  type ChoreoSummary,
} from "@/lib/localChoreo";
import { pickShareFile } from "@/lib/pickShareFile";
import { colors } from "@/lib/theme";
import { copyTitle, uniqueTitle } from "@/lib/uniqueTitle";
import { useJob } from "@/lib/useJob";
import { createInitialDoc } from "@/model/formationModel";
import { parseShareFile } from "@/model/formationShare";
import { useUpload } from "./useUpload";

const UPLOADED: CardTag = { icon: "cloud-done-outline", text: "올림" };

/** 기기에 저장한 대형. 로그인과 인터넷 없이 쓴다 (웹 PersonalFormations.jsx 이식) */
export function DeviceHome({ tab, onTab }: HomeTabs) {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?._id;
  const [items, setItems] = useState<ChoreoSummary[]>([]);
  /** 지금 로그인한 사람이 클라우드에 올린 대형 */
  const [uploaded, setUploaded] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { busy, doing, run } = useJob();
  // 새 대형 메뉴 · 카드 메뉴: 누른 자리
  const [addMenu, setAddMenu] = useState<{ x: number; y: number } | null>(null);
  const [cardMenu, setCardMenu] = useState<{ item: ChoreoSummary; x: number; y: number } | null>(null);

  const load = useCallback(async () => {
    try {
      const [list, links] = await Promise.all([listChoreographies(), readLinks()]);
      setItems(list);
      setUploaded(new Set(Object.keys(links).filter((id) => links[id].userId === userId)));
      setLoadError(null);
    } catch {
      setLoadError("목록을 불러오지 못했어요.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const upload = useUpload(run, load);
  const open = (id: string, mode: "edit" | "play") => router.push({ pathname: "/choreo/[id]", params: { id, mode } });

  const create = () =>
    run(async () => {
      const people = Array.from({ length: 4 }, () => ({}));
      const created = await createChoreography(createInitialDoc(uniqueTitle("새 대형", items), people));
      open(created._id, "edit");
    }, "대형을 만들지 못했어요.");

  // 다른 팀에서 내보낸 데이터 파일로 새 안무 만들기 (웹 TeamFormationTab handleImport)
  const importFile = () =>
    run(async () => {
      const text = await pickShareFile();
      if (text == null) return;
      const source = parseShareFile(text);
      const created = await createChoreography({ ...source, title: uniqueTitle(source.title, items) });
      open(created._id, "edit");
    }, "파일을 가져오지 못했어요.");

  const copy = (item: ChoreoSummary) =>
    run(async () => {
      await copyChoreography(item._id, copyTitle(item.title, items));
      await load();
    }, "대형을 복사하지 못했어요.");

  const remove = (item: ChoreoSummary) =>
    confirmAsk(
      `'${item.title}' 삭제`,
      `기기에서 바로 삭제돼요. 저장한 버전도 함께 지워져요.${uploaded.has(item._id) ? " 클라우드에 올린 대형은 그대로 있어요." : ""}`,
      "삭제",
      () =>
        void run(async () => {
          await deleteChoreography(item._id);
          await dropLinks((localId) => localId === item._id).catch(() => {});
          await load();
        }, "대형을 지우지 못했어요."),
    );

  if (loading) return <ActivityIndicator style={styles.loading} color={colors.text} />;
  return (
    <>
      <ChoreoList
        sections={[{ key: "device", items, empty: "아직 대형이 없어요" }]}
        header={
          <HomeHeader
            tab={tab}
            onTab={onTab}
            busy={busy}
            doing={doing}
            action={{
              icon: "add",
              text: "새 대형",
              label: "새 대형 추가",
              onPress: (e) => setAddMenu({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }),
            }}
          >
            {loadError ? <Text style={styles.error}>{loadError}</Text> : null}
          </HomeHeader>
        }
        refreshing={refreshing}
        onRefresh={() => {
          setRefreshing(true);
          void load();
        }}
        onOpen={(item, mode) => open(item._id, mode)}
        onMenu={(item, x, y) => setCardMenu({ item, x, y })}
        tag={(item) => (uploaded.has(item._id) ? UPLOADED : null)}
      />

      {addMenu ? (
        <PopMenu
          {...addMenu}
          label="새 대형"
          onClose={() => setAddMenu(null)}
          items={[
            { key: "new", icon: "add", label: "빈 대형으로 시작", onPress: () => void create() },
            { key: "import", icon: "document-attach-outline", label: "파일에서 가져오기", onPress: () => void importFile() },
          ]}
        />
      ) : null}
      {cardMenu ? (
        <PopMenu
          x={cardMenu.x}
          y={cardMenu.y}
          label={`${cardMenu.item.title} 메뉴`}
          title={cardMenu.item.title}
          onClose={() => setCardMenu(null)}
          items={[
            { key: "play", icon: "play", label: "재생", onPress: () => open(cardMenu.item._id, "play") },
            { key: "copy", icon: "copy-outline", label: "복사", onPress: () => void copy(cardMenu.item) },
            { key: "upload", icon: "cloud-upload-outline", label: "클라우드에 올리기", onPress: () => void upload(cardMenu.item) },
            { key: "delete", icon: "trash-outline", label: "삭제", danger: true, onPress: () => remove(cardMenu.item) },
          ]}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: 48 },
  error: { color: colors.danger, marginBottom: 12 },
});
