import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FOLDER_NAME_MAX, byName, cleanPlayerFolders, folderName, groupByFolder } from "./playerFolder.js";

const names = (folders) => folders.map((one) => one.name);

describe("플레이어 폴더", () => {
  it("깨진 줄과 겹친 줄은 버리고 이름순으로 둔다", () => {
    assert.deepEqual(cleanPlayerFolders(null), []);
    assert.deepEqual(cleanPlayerFolders("x"), []);
    const folders = cleanPlayerFolders([null, { name: "번호 없음" }, { id: "b", name: " 정기공연 " }, { id: "a", name: "" }, { id: "b", name: "또" }]);
    assert.deepEqual(folders, [
      { id: "a", name: "새 폴더" },
      { id: "b", name: "정기공연" },
    ]);
  });

  it("숫자는 크기대로 놓는다", () => {
    assert.deepEqual(names(byName([{ name: "10주차" }, { name: "2주차" }, { name: "1주차" }])), ["1주차", "2주차", "10주차"]);
  });

  it("비워 두면 새 폴더, 같은 이름이 있으면 번호를 붙인다", () => {
    assert.equal(folderName("  ", []), "새 폴더");
    assert.equal(folderName("", [{ name: "새 폴더" }]), "새 폴더 2");
    assert.equal(folderName(" 연습 ", [{ name: "연습" }, { name: "연습 2" }]), "연습 3");
    assert.equal(folderName("가".repeat(50), []).length, FOLDER_NAME_MAX);
  });

  it("파일을 폴더별로 나누고, 순서는 그대로 둔다", () => {
    const items = [
      { id: "1", folder: "a" },
      { id: "2", folder: null },
      { id: "3", folder: "a" },
      { id: "4", folder: "gone" },
    ];
    const { loose, folders } = groupByFolder(items, [
      { id: "a", name: "가" },
      { id: "b", name: "나" },
    ]);
    // 없어진 폴더에 들어 있던 파일도 사라지지 않는다
    assert.deepEqual(loose.map((one) => one.id), ["2", "4"]);
    assert.deepEqual(folders.map((one) => [one.name, one.items.map((item) => item.id)]), [
      ["가", ["1", "3"]],
      ["나", []],
    ]);
  });
});
