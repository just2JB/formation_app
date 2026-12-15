import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from "react-native";
import {
  createPersonal,
  createTeamChoreography,
  deleteChoreography,
  fetchMyTeams,
  fetchPersonal,
  fetchTeamPeople,
  type ChoreoSummary,
  type TeamSummary,
} from "@/api/choreography";
import { errorMessage } from "@/api/client";
import { StagePreview } from "@/components/StagePreview";
import { useAuth } from "@/lib/AuthContext";
import { colors, radius } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import { TITLE_MAX, createInitialDoc } from "@/model/formationModel";

type Section = { key: string; title: string; color: string | null; team: TeamSummary | null; canEdit: boolean; data: ChoreoSummary[] };

function uniqueTitle(base: string, list: ChoreoSummary[]) {
  const taken = new Set(list.map((item) => item.title));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i += 1) {
    const name = `${base} ${i}`.slice(0, TITLE_MAX);
    if (!taken.has(name)) return name;
  }
}

export default function HomeScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { logout } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);

  const teamsQuery = useQuery({ queryKey: ["formation", "my-teams"], queryFn: fetchMyTeams });
  const personalQuery = useQuery({ queryKey: ["choreography", "personal"], queryFn: fetchPersonal });

  const sections = useMemo<Section[]>(() => {
    const teams = teamsQuery.data?.teams ?? [];
    const all = teamsQuery.data?.choreographies ?? [];
    const teamSections = teams.map((team) => ({
      key: team._id,
      title: team.name,
      color: team.teamColor,
      team,
      canEdit: team.canEdit,
      data: all.filter((c) => c.teamId === team._id),
    }));
    return [
      ...teamSections,
      { key: "personal", title: "내 대형", color: null, team: null, canEdit: true, data: personalQuery.data ?? [] },
    ];
  }, [teamsQuery.data, personalQuery.data]);

  const refreshing = teamsQuery.isRefetching || personalQuery.isRefetching;
  const refresh = () => {
    void teamsQuery.refetch();
    void personalQuery.refetch();
  };

  const create = async (section: Section) => {
    if (busy) return;
    setBusy(section.key);
    try {
      const title = uniqueTitle("새 대형", section.data);
      const created = section.team
        ? await createTeamChoreography(section.team._id, createInitialDoc(title, await fetchTeamPeople(section.team._id)))
        : await createPersonal(createInitialDoc(title, []));
      void queryClient.invalidateQueries({ queryKey: section.team ? ["formation", "my-teams"] : ["choreography", "personal"] });
      router.push({ pathname: "/choreo/[id]", params: { id: created._id } });
    } catch (e) {
      Alert.alert("대형을 만들지 못했어요", errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const confirmDelete = (item: ChoreoSummary, section: Section) => {
    if (!section.canEdit) return;
    Alert.alert(`'${item.title}' 삭제`, "휴지통으로 옮겨요. 웹 여기?의 휴지통에서 되살릴 수 있어요.", [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteChoreography(item._id);
            refresh();
          } catch (e) {
            Alert.alert("삭제하지 못했어요", errorMessage(e));
          }
        },
      },
    ]);
  };

  const loading = (teamsQuery.isLoading || personalQuery.isLoading) && !teamsQuery.data && !personalQuery.data;
  const loadError = teamsQuery.error || personalQuery.error;

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              hitSlop={10}
              onPress={() =>
                Alert.alert("로그아웃할까요?", undefined, [
                  { text: "취소", style: "cancel" },
                  { text: "로그아웃", style: "destructive", onPress: () => void logout() },
                ])
              }
            >
              <Text style={styles.headerAction}>로그아웃</Text>
            </Pressable>
          ),
        }}
      />
      {loading ? (
        <ActivityIndicator style={{ marginTop: 48 }} color={colors.text} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.list}
          stickySectionHeadersEnabled={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.text} />}
          ListHeaderComponent={
            loadError ? <Text style={styles.error}>{errorMessage(loadError, "목록을 불러오지 못했어요.")}</Text> : undefined
          }
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                {section.color ? <View style={[styles.teamDot, { backgroundColor: section.color }]} /> : null}
                <Text style={styles.sectionTitle}>{section.title}</Text>
              </View>
              {section.canEdit ? (
                <Pressable onPress={() => void create(section)} disabled={Boolean(busy)} hitSlop={8}>
                  {busy === section.key ? (
                    <ActivityIndicator color={colors.text} />
                  ) : (
                    <Text style={styles.sectionAction}>+ 새 대형</Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          )}
          renderSectionFooter={({ section }) =>
            section.data.length === 0 ? <Text style={styles.empty}>아직 대형이 없어요</Text> : null
          }
          renderItem={({ item, section }) => (
            <Pressable
              style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.surface2 }]}
              onPress={() => router.push({ pathname: "/choreo/[id]", params: { id: item._id } })}
              onLongPress={() => confirmDelete(item, section)}
            >
              <View style={styles.thumb}>
                <StagePreview preview={item.preview} />
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.cardMeta}>
                  인원 {item.dancerCount} · 대형 {item.formationCount}
                  {item.updatedAt ? ` · ${timeAgo(item.updatedAt)}` : ""}
                </Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { padding: 16, paddingBottom: 48 },
  headerAction: { color: colors.textSub, fontSize: 15 },
  error: { color: colors.danger, marginBottom: 12 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 20, marginBottom: 10 },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  teamDot: { width: 10, height: 10, borderRadius: 5 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: "700" },
  sectionAction: { color: colors.accent, fontSize: 15, fontWeight: "600" },
  empty: { color: colors.textMuted, fontSize: 14, paddingVertical: 8 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 8,
  },
  thumb: { width: 64, alignItems: "center" },
  cardBody: { flex: 1, gap: 4 },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: "600" },
  cardMeta: { color: colors.textSub, fontSize: 13 },
});
