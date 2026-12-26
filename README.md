# FormPlay 앱 (iOS · 안드로이드)

FormPlay 웹(`just2JB/manchui`의 `/formation`)의 대형 편집기를 Expo + React Native로 새로 짠 앱입니다.

대형은 **이 폰에 먼저** 저장되고(AsyncStorage) 로그인 없이 씁니다. 원하는 대형만 클라우드(웹과 같은 서버)에 올려
다른 기기 · 웹과 함께 편집할 수 있고, 그때만 로그인합니다(아래 "클라우드").

## 실행

```bash
npm install
npx expo start
```

휴대폰에 Expo Go를 깔고 터미널에 뜨는 QR 코드를 찍으면 iOS · 안드로이드 둘 다 바로 열립니다.
시뮬레이터: `i`(iOS, macOS 필요) · `a`(안드로이드 에뮬레이터).

```bash
npm run typecheck   # 타입 검사
npm run lint        # 문법 검사와 t() 없이 적은 글 찾기
npm test            # 대형 계산 단위 테스트 (웹과 같은 테스트), 영어 낱말표
```

## 구조

가져오는 방향은 `app` → `features` → `components` · `lib` → `api` · `model` 입니다.

- `src/app/` 주소마다 파일 하나 (Expo Router). 화면은 `features/`에 있고 여기서는 잇기만 합니다
  - `(tabs)/` 대형 · 플레이어 · 설정, `play/[id]` 플레이어, `trash` 휴지통, `licenses` 오픈소스 라이선스
  - `choreo/[id]` 대형 편집 · 재생. id가 `local_…`이면 기기 대형, 24자리 16진수면 클라우드 대형
  - `login` 로그인 (클라우드를 쓸 때만) · `auth` 브라우저 창에서 돌아오는 자리 · `open` 다른 앱에서 연 영상과 음원을 받는 자리 (`+native-intent.tsx` 참고)
- `src/features/` 기능마다 폴더 하나: `home` 목록 · `player` 영상과 음원만 재생 · `settings` · `trash` · `auth`
  - `editor` 편집기. `stage`(SVG 무대) · `stage3d` · `timeline` · `beat`(박자) · `playback`(재생) · `video` · `selection`(고른 사람 막대) · `preset`(프리셋 창) · `panels`(나머지 편집 창) · `export`(내보내기) · `hooks`(편집과 저장) · `ui`(편집기 안에서 같이 쓰는 것)
- `src/components/` 여러 기능이 같이 쓰는 화면 조각. 알리고 묻는 창은 `DialogHost` 가 그리고, `src/lib/dialogs.ts` 의 `tell` · `confirmAsk` · `confirmRemove`(지우는 일) · `askChoice` 로 띄웁니다. 시스템의 `Alert` 는 쓰지 않습니다
- `src/lib/` 화면이 아닌 일. `storage`(폰 저장소) · `cloud`(서버와 맞추기) · `account`(로그인) · `media`(파일 고르기 · 권한 · 소리 분석) · `hooks`, 켤 때 읽는 것은 `boot.ts`
- `src/api/` 서버 부르기
- `src/model/` 계산만 합니다(화면과 저장소를 모름). 대형 문서의 모양은 `types.ts`, 계산은 `formation/`에 쓰임새별로 있고 쓰는 쪽은 `formationModel.js`에서 가져옵니다. 이 둘과 `formationModel.test.mjs`는 웹과 같은 파일입니다
- `plugins/` 네이티브 프로젝트를 만들 때 `app.json`만으로는 고칠 수 없는 것을 고칩니다

## 언어

한국어와 영어가 있습니다. 처음에는 기기의 말을 따르고, 설정에서 바꿀 수 있습니다.

- 화면의 글은 한국어로 적고 `t("…")` 로 감쌉니다. 그 한국어가 영어 낱말표(`src/lib/i18n/en/`)에서 찾는 말이 됩니다. 자세한 쓰임은 `src/model/i18n.js` 맨 위에 있습니다.
- `t()` 를 빠뜨린 글은 `npm run lint` 가, 낱말표에 없거나 이제 쓰지 않는 글은 `npm test` 가 알려 줍니다.
- 권한 안내처럼 기기가 보여 주는 글은 `languages/` 에 있습니다.
- 서버 안내문은 서버가 옮깁니다. 앱은 한국어가 아닐 때 `X-Formation-Lang` 을 붙여 부릅니다.
- 말을 더할 때 고치는 곳: `src/model/i18n.js` 의 `LANGS`, `src/lib/i18n/` 의 낱말표, `languages/`, `app.json` 의 `locales` 와 `supportedLocales`, 서버의 `utils/formation/english.js`.

## 클라우드

- **계정**: 대형 앱 · 대형 웹이 함께 쓰는 계정이고, 구글 · 카카오 · 애플로 로그인합니다(서버 `routes/formationAuth.js`). 앱은 브라우저 창으로
  서버를 열고, 돌아온 표를 창을 열기 전에 만든 비밀값과 함께 보내 로그인을 마칩니다(`src/lib/account/authReturn.ts`).
- **동아리 계정 연동**: 1:1. 동아리 웹 마이페이지에서만 연동합니다. 앱과 대형 웹에서는 이미 한 연동을 풀 수만 있습니다.
  연동하면 동아리 팀 대형과 두 계정의 내 대형이 함께 보이고, 풀면 각자 만든 것이 각자에게 남습니다.
- **세션**: refresh 토큰은 서버가 주는 httpOnly 쿠키를 iOS · 안드로이드 기본 쿠키 저장소가 들고 있어서 앱을 다시 켜도 이어지고, 액세스 토큰은 메모리에만 둡니다. 앱을 켤 때 서버를 부르지 않습니다.
- **올리기 · 받기**: 한 벌을 더 만들고 원래 것은 그대로 둡니다. 올렸던 대형을 다시 올리면 덮어쓸지 새로 올릴지 고릅니다
  (덮어쓰기 전 모습은 클라우드 백업에). 음원은 같이 올라가고 **영상은 올라가지 않습니다**. 같은 폰에서는 클라우드 대형에서도 그 영상이 보입니다.
- **편집**: 고치고 1초 뒤 폰에 먼저 남기고 서버에 저장합니다(`PUT /api/choreography/:id`, `version` 확인). 인터넷이 끊기면
  폰에 남겨 두었다가 10초마다, 또는 홈의 클라우드 목록을 열 때 다시 보냅니다. 다른 사람이 먼저 저장했으면(409) 최신본을 볼지,
  서버 것을 백업으로 남기고 내 것으로 저장할지 고릅니다.
- **로그아웃**: 폰에 받아 둔 클라우드 대형과 음원을 지웁니다. 로그인이 풀렸을 뿐이면 지우지 않습니다.
- 다른 서버로 시험: `EXPO_PUBLIC_API_URL=http://localhost:3900 npx expo start`. Expo Go · 웹 빌드에서 로그인하려면 돌아올 주소
  (`exp://<주소>:8081/--/auth`, `http://localhost:8081/auth`)를 그 서버의 `FORMATION_APP_RETURN_URLS` 에 적어야 합니다.

## 안드로이드 출시용 빌드

출시용 빌드는 쓰지 않는 코드를 지우고 이름을 줄입니다(R8). 이름으로 불리는 네이티브 코드까지 지워지면, 개발할 때는 잘 되던 기능이 출시용에서만 앱을 끕니다. `expo-gl` 의 3D 가 그랬습니다.

- 지우지 않을 코드는 `app.json` 의 `expo-build-properties` 아래 `extraProguardRules` 에 적습니다.
- 네이티브 패키지를 더하거나 판을 올렸으면 출시용 빌드에서 한 번씩 열어 봅니다: 3D, 영상 · 음원 고르기, 사진 앱에 저장, 공유, 로그인 창, 박자 분석.
