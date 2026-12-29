import { account } from "./account.js";
import { common } from "./common.js";
import { editor } from "./editor.js";
import { helper } from "./helper.js";
import { home } from "./home.js";
import { playback } from "./playback.js";
import { player } from "./player.js";
import { stage } from "./stage.js";

/** 영어 낱말표: 한국어 글 → 영어. 배열은 [하나일 때, 여럿일 때] */
export const en = { ...common, ...account, ...home, ...editor, ...stage, ...playback, ...player, ...helper };
