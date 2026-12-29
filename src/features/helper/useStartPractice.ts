import { useRouter } from "expo-router";
import { useCallback } from "react";
import { uniqueTitle } from "@/features/home/uniqueTitle";
import type { RunJob } from "@/lib/hooks/useJob";
import { loadShelf, useDeviceList } from "@/lib/storage/choreoShelf";
import { createChoreography } from "@/lib/storage/localChoreo";
import { createInitialDoc } from "@/model/formationModel";
import { t } from "@/model/i18n";
import { startPractice } from "./helper";

/** 연습할 대형을 하나 만들어 연다. 끝나면 그 대형을 이어서 고칠 수 있다 */
export function useStartPractice(run: RunJob) {
  const router = useRouter();
  const items = useDeviceList();
  return useCallback(
    () =>
      void run(async () => {
        if (!items) await loadShelf();
        const people = Array.from({ length: 4 }, () => ({}));
        const { _id } = await createChoreography(createInitialDoc(uniqueTitle(t("연습"), items ?? []), people));
        startPractice(_id);
        router.push({ pathname: "/choreo/[id]", params: { id: _id, mode: "edit" } });
      }, t("대형을 만들지 못했어요.")),
    [items, router, run],
  );
}
