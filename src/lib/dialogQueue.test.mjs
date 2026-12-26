import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { closeDialog, currentDialog, openDialog, subscribeDialogs } from "./dialogQueue.ts";

const notice = (title, onPress) => ({ title, buttons: [{ text: "확인", onPress }] });
const titles = () => {
  const seen = [];
  for (let one = currentDialog(); one; one = currentDialog()) {
    seen.push(one.title);
    closeDialog(one);
  }
  return seen;
};

afterEach(titles);

describe("알리고 묻는 창", () => {
  it("한꺼번에 불러도 부른 차례로 하나씩 뜬다", () => {
    openDialog(notice("하나"));
    openDialog(notice("둘"));
    assert.equal(currentDialog().title, "하나");
    assert.deepEqual(titles(), ["하나", "둘"]);
    assert.equal(currentDialog(), null);
  });

  it("똑같은 창은 떠 있는 동안 더하지 않고, 닫은 뒤에는 다시 뜬다", () => {
    openDialog(notice("하나"));
    openDialog(notice("하나"));
    assert.deepEqual(titles(), ["하나"]);
    openDialog(notice("하나"));
    assert.deepEqual(titles(), ["하나"]);
  });

  it("설명이나 버튼이 다르면 다른 창이다", () => {
    openDialog(notice("하나"));
    openDialog({ ...notice("하나"), message: "설명" });
    openDialog({ title: "하나", buttons: [{ text: "삭제" }, { text: "취소", cancel: true }] });
    assert.equal(titles().length, 3);
  });

  it("닫은 뒤에 버튼의 일을 한다. 그 일이 부른 창은 기다리던 창 다음에 뜬다", () => {
    let open = "";
    openDialog(
      notice("하나", () => {
        open = currentDialog().title;
        openDialog(notice("셋"));
      }),
    );
    openDialog(notice("둘"));
    const first = currentDialog();
    closeDialog(first, first.buttons[0]);
    assert.equal(open, "둘");
    assert.deepEqual(titles(), ["둘", "셋"]);
  });

  it("닫은 창의 버튼을 또 눌러도 다시 하지 않는다", () => {
    let done = 0;
    openDialog(notice("하나", () => (done += 1)));
    const first = currentDialog();
    closeDialog(first, first.buttons[0]);
    closeDialog(first, first.buttons[0]);
    assert.equal(done, 1);
  });

  it("뜨고 닫힐 때마다 알린다", () => {
    let told = 0;
    const stop = subscribeDialogs(() => (told += 1));
    openDialog(notice("하나"));
    closeDialog(currentDialog());
    stop();
    openDialog(notice("둘"));
    assert.equal(told, 2);
  });
});
