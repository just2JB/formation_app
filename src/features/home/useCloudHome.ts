import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { errorMessage } from "@/api/client";
import { useAuth } from "@/lib/account/AuthContext";
import { fetchAhead, readKept, sendUnsent, unsentIds, useUnsent } from "@/lib/cloud/cloudChoreo";
import { fetchCloudList, loadCloudList, useCloudList } from "@/lib/cloud/cloudList";
import { summarize } from "@/model/choreoShelf";
import { findDoc, type CloudList, type CloudSummary } from "@/model/cloudList";
import { t } from "@/model/i18n";

/** 보내지 못한 변경이 있는데 서버 목록에는 없는 대형 (그사이 지워졌거나 팀에서 나갔다). 기기에만 남은 것이라 꺼낼 길을 둔다 */
async function findLost(userId: string, list: CloudList): Promise<CloudSummary[]> {
  const ids = (await unsentIds(userId)).filter((id) => !findDoc(list, id));
  const kept = await Promise.all(ids.map((id) => readKept(userId, id).catch(() => null)));
  return ids.flatMap((_id, i) => {
    const doc = kept[i]?.doc;
    return doc ? [summarize({ ...doc, _id, updatedAt: "" })] : [];
  });
}

/** 클라우드 목록. 화면이 보일 때마다 새로 받고, 그동안은 지난번 목록을 보인다 */
export function useCloudHome(userId: string) {
  const { refreshAccount } = useAuth();
  const list = useCloudList(userId);
  const unsent = useUnsent(userId);
  const [lost, setLost] = useState<CloudSummary[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  /** 늦게 온 옛 답으로 새 것을 덮지 않게 */
  const turn = useRef(0);
  const load = useCallback(async () => {
    turn.current += 1;
    const mine = turn.current;
    const now = () => mine === turn.current;
    try {
      await loadCloudList(userId).catch(() => null);
      await sendUnsent(userId);
      const [next] = await Promise.all([fetchCloudList(userId), refreshAccount()]);
      const missing = next && (await findLost(userId, next));
      if (!missing || !now()) return;
      setLost(missing);
      setProblem(null);
      void fetchAhead(userId, next).catch(() => {});
    } catch (error) {
      if (now()) setProblem(errorMessage(error, t("목록을 불러오지 못했어요.")));
    } finally {
      if (now()) setRefreshing(false);
    }
  }, [userId, refreshAccount]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const refresh = useCallback(() => {
    setRefreshing(true);
    void load();
  }, [load]);

  return { list, lost, unsent, problem, refreshing, load, refresh };
}
