/**
 * 오픈소스 라이선스 목록(src/features/settings/licenses.json)을 만든다.
 * 패키지를 더하거나 판을 올렸으면 스토어에 올리기 전에 한 번 돌린다: npm run licenses
 *
 * 설치한 패키지가 아니라 앱 번들에 실제로 들어간 패키지만 적는다: 안드로이드와 iOS 번들의 소스맵에서 이름을 모은다.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const target = join(root, "src/features/settings/licenses.json");
const licenseFile = /^(licen[cs]e|copying|notice)([-.].*)?$/i;

/** 번들에 들어간 패키지 폴더들 */
function bundledPackages() {
  const out = mkdtempSync(join(tmpdir(), "app-licenses-"));
  try {
    const args = ["expo", "export", "--platform", "android", "--platform", "ios", "--source-maps", "--no-minify", "--no-bytecode", "--output-dir", out];
    const { status } = spawnSync("npx", args, { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
    if (status !== 0) throw new Error("번들을 만들지 못했습니다.");
    const maps = readdirSync(out, { recursive: true }).filter((name) => String(name).endsWith(".map"));
    const folders = new Set();
    for (const name of maps) {
      const map = JSON.parse(readFileSync(join(out, String(name)), "utf8"));
      const sources = map.sections ? map.sections.flatMap((section) => section.map.sources) : map.sources;
      for (const source of sources) {
        const at = source.replaceAll("\\", "/").match(/^(.*\bnode_modules\/(?:@[^/]+\/)?[^/]+)\//);
        if (at) folders.add(at[1].replace(/^.*?node_modules\//, "node_modules/"));
      }
    }
    return [...folders];
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

const isCopyright = (line) => /^[\s#]*(copyright\b|\(c\)|©)/i.test(line);

/** 저작권자 줄과 나머지 글로 나눈다: 나머지 글은 패키지마다 거의 같아 한 벌만 둔다 */
function split(text) {
  const lines = text.replaceAll("\r", "").split("\n");
  const owners = lines.filter(isCopyright).map((line) => line.replace(/^[\s#]+|\s+$/g, ""));
  const body = lines
    .filter((line) => !isCopyright(line))
    .join("\n")
    .split(/\n\s*\n/)
    .map((part) => part.split("\n").map((line) => line.trim()).join(" ").trim())
    .filter(Boolean)
    .join("\n\n");
  return { owners: [...new Set(owners)], body };
}

/** 같은 글인지 볼 때: 대소문자 · 문장 부호 · 제목 줄의 차이는 보지 않는다 */
const same = (body) => body.toLowerCase().replace(/^(the )?(mit|isc|bsd|apache).{0,40}?license.{0,20}?\n\n/, "").replace(/[^a-z0-9]+/g, "");

/** 자바스크립트가 아니라 네이티브 빌드에 들어가는 것들 (설치한 모듈의 build.gradle · podspec 에서) */
const NATIVE = [
  ["AndroidX", "Apache-2.0", "The Android Open Source Project"],
  ["Material Components for Android", "Apache-2.0", "Google LLC"],
  ["Kotlin, kotlinx.coroutines", "Apache-2.0", "JetBrains s.r.o."],
  ["OkHttp, Okio", "Apache-2.0", "Square, Inc."],
  ["Commons IO, Commons Codec", "Apache-2.0", "The Apache Software Foundation"],
  ["Android Image Cropper", "Apache-2.0", "Arthur Teplitzki, CanHub, Niklas Baudy"],
  ["Glide", "BSD-2-Clause", "Copyright 2014 Google, Inc."],
  ["Folly, fbjni, SoLoader", "Apache-2.0", "Meta Platforms, Inc. and affiliates"],
  ["Fresco, Hermes, Yoga", "MIT", "Meta Platforms, Inc. and affiliates"],
  ["{fmt}", "MIT", "Copyright (c) 2012 - present, Victor Zverovich and {fmt} contributors"],
  ["glog", "BSD-3-Clause", "Copyright (c) 2008, Google Inc."],
  ["double-conversion", "BSD-3-Clause", "Copyright 2006-2011, the V8 project authors"],
];
/** 위의 라이선스 글을 가져올 설치된 패키지 */
const SAMPLES = { "Apache-2.0": "typescript/LICENSE.txt", "BSD-2-Clause": "esutils/LICENSE.BSD", "BSD-3-Clause": "hyphenate-style-name/LICENSE" };

const nameOf = (owner) => (typeof owner === "string" ? owner : owner?.name)?.replace(/\s*[<(].*$/, "");

const texts = [];
const keys = new Map();
/** 글의 번호. 처음 보는 글이면 더한다 */
function textId(body) {
  if (!body) return null;
  const key = same(body);
  if (!keys.has(key)) keys.set(key, texts.push(body) - 1);
  return keys.get(key);
}

const packages = new Map();
for (const folder of bundledPackages()) {
  const path = join(root, folder, "package.json");
  if (!existsSync(path)) continue;
  const { name, version, license, licenses, author } = JSON.parse(readFileSync(path, "utf8"));
  if (!name || packages.has(`${name}@${version}`)) continue;
  const kind = typeof license === "string" ? license : (license?.type ?? licenses?.map((item) => item.type).join(" OR "));
  const file = readdirSync(join(root, folder)).find((item) => licenseFile.test(item));
  const { owners, body } = file ? split(readFileSync(join(root, folder, file), "utf8")) : { owners: [], body: "" };
  if (!owners.length && nameOf(author)) owners.push(nameOf(author));
  packages.set(`${name}@${version}`, { name, version, license: kind ?? "", owners, text: textId(body) });
}
for (const [name, license, owner] of NATIVE) {
  const sample = SAMPLES[license];
  const text = sample ? textId(split(readFileSync(join(root, "node_modules", sample), "utf8")).body) : null;
  packages.set(name, { name, version: "", license, owners: [owner], text });
}

const list = [...packages.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
// 라이선스 파일을 빼고 올린 패키지: 같은 라이선스의 글을 붙인다
for (const item of list) {
  item.text ??= list.find((other) => other.license === item.license && other.text != null)?.text ?? null;
}
writeFileSync(target, `${JSON.stringify({ texts, packages: list })}\n`);

const kinds = {};
for (const { license } of list) kinds[license] = (kinds[license] ?? 0) + 1;
console.log(`패키지 ${list.length}개 · 글 ${texts.length}벌 · ${Math.round(readFileSync(target).length / 1024)}KB`);
console.log(kinds);
const missing = list.filter((item) => item.text == null).map((item) => item.name);
if (missing.length) console.log("글을 찾지 못한 패키지:", missing.join(", "));
