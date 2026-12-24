import { shareChoreography } from "@/api/choreography";
import { errorMessage } from "@/api/client";
import { dropKept } from "@/lib/cloud/cloudChoreo";
import { copyInCloud, createTeamChoreography, deleteInCloud, saveToDevice, trashNote } from "@/lib/cloud/cloudCopy";
import { patchCloudList } from "@/lib/cloud/cloudList";
import { askChoice, confirmAsk, tell } from "@/lib/dialogs";
import type { RunJob } from "@/lib/hooks/useJob";
import { listChoreographies } from "@/lib/storage/localChoreo";
import { getStageVideo } from "@/lib/storage/localVideo";
import type { CloudList, CloudSummary, TeamSummary } from "@/model/cloudList";
import { sendLink } from "./shareLink";
import { copyTitle, uniqueTitle } from "./uniqueTitle";

type Options = {
  userId: string;
  list: CloudList | null;
  run: RunJob;
  /** 목록을 새로 받는다 */
  load: () => Promise<void>;
  open: (id: string, mode: "edit" | "play") => void;
};

/** 클라우드 대형으로 하는 일. 목록은 서버의 답을 받는 대로 바로 바뀌고(cloudList.ts), 새로 받는 일은 뒤에서 한다 */
export function useCloudActions({ userId, list, run, load, open }: Options) {
  const docsOf = (teamId: string) => list?.teamDocs.filter((item) => item.teamId === teamId) ?? [];

  const createIn = (team: TeamSummary) =>
    run(async () => {
      open(await createTeamChoreography(userId, team._id, uniqueTitle("새 대형", docsOf(team._id))), "edit");
    }, "대형을 만들지 못했어요.");

  /** 내 대형으로 복사 */
  const copy = (item: CloudSummary) =>
    run(() => copyInCloud(userId, item._id, copyTitle(item.title, list?.personal ?? [])), "대형을 복사하지 못했어요.");
  const copyToTeam = (item: CloudSummary, team: TeamSummary) =>
    run(async () => {
      const inTeam = docsOf(team._id);
      const same = item.teamId === team._id;
      await copyInCloud(userId, item._id, same ? copyTitle(item.title, inTeam) : uniqueTitle(item.title, inTeam), team._id);
      if (!same) tell(`'${team.name}' 팀 대형으로 복사했어요.`);
    }, "팀 대형으로 복사하지 못했어요.");

  const sendUrl = (item: CloudSummary, url: string) =>
    void run(() => sendLink(item.title, url), "링크를 보내지 못했어요.");
  const startShare = (item: CloudSummary) =>
    askChoice(
      `'${item.title}' 링크로 공유`,
      "받은 사람은 로그인한 뒤 웹에서 대형과 메모를 볼 수 있어요. 편집은 할 수 없어요.",
      [
        {
          text: "링크 보내기",
          onPress: () =>
            void run(async () => {
              const shareUrl = await shareChoreography(item._id, true);
              patchCloudList(userId, item._id, { shareUrl });
              if (shareUrl) await sendLink(item.title, shareUrl);
              else tell("링크를 만들지 못했어요.", "잠시 뒤 다시 해 주세요.");
            }, "링크로 공유하지 못했어요."),
        },
        { text: "취소", cancel: true },
      ],
    );
  const stopShare = (item: CloudSummary) =>
    confirmAsk(`'${item.title}' 링크 공유 끄기`, "이미 보낸 링크도 더는 열리지 않아요.", "공유 끄기", () =>
      void run(async () => {
        await shareChoreography(item._id, false);
        patchCloudList(userId, item._id, { shareUrl: null });
      }, "링크 공유를 끄지 못했어요."),
    );

  const keep = (item: CloudSummary) =>
    run(
      async () => {
        const { audioProblem } = await saveToDevice(userId, item._id, uniqueTitle(item.title, await listChoreographies()));
        tell("기기에 저장했어요.", audioProblem ? `음원은 받지 못했어요. ${audioProblem}` : undefined);
      },
      "기기에 저장하지 못했어요.",
      `'${item.title}' 받는 중이에요…`,
    );

  /** 서버에 없는 대형의 변경: 기기 대형으로 옮기고 사본은 치운다 */
  const rescue = (item: CloudSummary) =>
    run(async () => {
      await saveToDevice(userId, item._id, uniqueTitle(item.title, await listChoreographies()));
      await dropKept(userId, item._id);
      void load();
      tell("기기에 저장했어요.");
    }, "기기에 저장하지 못했어요.");
  const discard = (item: CloudSummary) =>
    confirmAsk(`'${item.title}' 삭제`, "이 기기에만 남아 있는 변경이라 되살릴 수 없어요.", "삭제", () =>
      void run(async () => {
        await dropKept(userId, item._id);
        void load();
      }, "지우지 못했어요."),
    );

  /** 카드를 먼저 치우고 지운다. 그동안 다른 일을 할 수 있게 버튼을 잠그지 않는다 */
  const remove = async (item: CloudSummary) => {
    const hasVideo = Boolean(await getStageVideo(item._id).catch(() => null));
    confirmAsk(`'${item.title}' 삭제`, trashNote(hasVideo), "삭제", () => {
      deleteInCloud(userId, item._id).catch((error) => tell(errorMessage(error, "대형을 지우지 못했어요.")));
    });
  };

  return { createIn, copy, copyToTeam, sendUrl, startShare, stopShare, keep, rescue, discard, remove };
}
