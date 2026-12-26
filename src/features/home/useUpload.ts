import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef } from "react";
import { useAuth } from "@/lib/account/AuthContext";
import { cloudLinks, uploadChoreography, type CloudLink } from "@/lib/cloud/cloudCopy";
import { askChoice, tell } from "@/lib/dialogs";
import { useEvent } from "@/lib/hooks/useEvent";
import type { RunJob } from "@/lib/hooks/useJob";
import { getStageVideo } from "@/lib/storage/localVideo";
import { t } from "@/model/i18n";

type Item = { _id: string; title: string };

/** 기기 대형을 클라우드에 올린다 (기기 탭의 카드 메뉴와 클라우드 탭의 올리기 버튼) */
export function useUpload(run: RunJob) {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?._id;
  /** 로그인하고 돌아오면 이어서 올릴 대형 */
  const waiting = useRef<Item | null>(null);

  const upload = useEvent(async (item: Item) => {
    if (!userId) {
      waiting.current = item;
      router.push("/login");
      return;
    }
    const send = (over?: CloudLink) =>
      run(
        async () => {
          const { audioProblem } = await uploadChoreography(userId, item._id, over);
          const hasVideo = Boolean(await getStageVideo(item._id));
          tell(
            over ? t("클라우드 대형을 바꿨어요.") : t("클라우드에 올렸어요."),
            [
              audioProblem && t("음원은 올리지 못했어요. {audioProblem}", { audioProblem }),
              hasVideo && t("영상은 이 기기에만 있어요."),
            ]
              .filter(Boolean)
              .join("\n") || undefined,
          );
        },
        t("클라우드에 올리지 못했어요."),
        t("'{title}' 올리는 중이에요…", { title: item.title }),
      );
    const link = (await cloudLinks.load())[item._id];
    if (link?.userId !== userId) return send();
    askChoice(
      t("'{title}'은(는) 이미 올린 대형이에요", { title: item.title }),
      t("바꾸기 전 모습은 클라우드 백업에 남아요."),
      [
        { text: t("올린 대형 바꾸기"), onPress: () => void send(link) },
        { text: t("새로 올리기"), onPress: () => void send() },
        { text: t("취소"), cancel: true },
      ],
    );
    return undefined;
  });

  useFocusEffect(
    useCallback(() => {
      const item = waiting.current;
      waiting.current = null;
      if (item && userId) void upload(item);
    }, [userId, upload]),
  );

  return upload;
}
