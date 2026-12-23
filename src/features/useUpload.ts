import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef } from "react";
import { useAuth } from "@/lib/AuthContext";
import { readLinks, uploadChoreography, type CloudLink } from "@/lib/cloudCopy";
import { askChoice, tell } from "@/lib/dialogs";
import { getStageVideo } from "@/lib/localVideo";
import type { RunJob } from "@/lib/useJob";

type Item = { _id: string; title: string };

/** 기기 대형을 클라우드에 올린다 (기기 탭의 카드 메뉴와 클라우드 탭의 올리기 버튼) */
export function useUpload(run: RunJob, onDone: () => Promise<void>) {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?._id;
  /** 로그인하고 돌아오면 이어서 올릴 대형 */
  const waiting = useRef<Item | null>(null);

  const upload = async (item: Item) => {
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
          await onDone();
          tell(
            over ? "클라우드 대형을 바꿨어요." : "클라우드에 올렸어요.",
            [
              audioProblem && `음원은 올리지 못했어요. ${audioProblem}`,
              hasVideo && "영상은 올리지 않아요. 이 기기에서만 볼 수 있어요.",
            ]
              .filter(Boolean)
              .join("\n") || undefined,
          );
        },
        "클라우드에 올리지 못했어요.",
        `'${item.title}' 올리는 중이에요…`,
      );
    const link = (await readLinks())[item._id];
    if (link?.userId !== userId) return send();
    askChoice(
      `'${item.title}'은(는) 이미 올린 대형이에요`,
      "올려 둔 대형을 지금 기기의 내용으로 바꾸거나, 새 대형으로 하나 더 올릴 수 있어요. 바꾸기 전 모습은 클라우드 백업에 남아요.",
      [
        { text: "올린 대형 바꾸기", onPress: () => void send(link) },
        { text: "새로 올리기", onPress: () => void send() },
        { text: "취소", cancel: true },
      ],
    );
    return undefined;
  };

  const uploadRef = useRef(upload);
  uploadRef.current = upload;
  useFocusEffect(
    useCallback(() => {
      const item = waiting.current;
      waiting.current = null;
      if (item && userId) void uploadRef.current(item);
    }, [userId]),
  );

  return upload;
}
