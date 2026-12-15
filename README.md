# 여기? 앱 (iOS · 안드로이드)

웹 여기?(`just2JB/manchui`의 `/formation`) 대형 편집기를 Expo + React Native로 새로 짠 앱입니다.

지금은 **로그인 없이** 쓰고, 대형은 **이 폰에만** 저장됩니다(AsyncStorage). 로그인 · 서버 저장은 나중에 붙일 수 있게
코드만 남겨 두었어요(아래 "로그인").

## 실행

```bash
npm install
npx expo start
```

휴대폰에 Expo Go를 깔고 터미널에 뜨는 QR 코드를 찍으면 iOS · 안드로이드 둘 다 바로 열립니다.
시뮬레이터: `i`(iOS, macOS 필요) · `a`(안드로이드 에뮬레이터).

```bash
npm run typecheck   # 타입 검사
npm test            # 대형 계산 단위 테스트 (웹과 같은 테스트)
```

## 구조

- `src/app/` 화면 (Expo Router)
  - `index.tsx` 내 대형 목록, 새 대형, 꾹 눌러 복사 · 삭제
  - `choreo/[id].tsx` 대형 편집 · 재생 (0.5초 뒤 폰에 자동 저장)
- `src/local/` 폰 저장소 · 자동 저장
- `src/components/` 무대(SVG) · 타임라인 · 입력 창
- `src/lib/` 재생 시계, 테마 (로그인 · 서버 자동 저장 코드도 여기, 지금은 안 씀)
- `src/api/` 서버 API (지금은 안 씀)
- `src/model/formationModel.js` 웹에서 그대로 가져온 대형 계산 (웹과 같은 파일, 같은 테스트)

## 로그인 (지금은 안 씀)

`src/features/LoginScreen.tsx`, `src/lib/AuthContext.tsx`, `src/lib/useAutosave.ts`, `src/api/`에 만들어 둔 코드가 있어요. 웹과 같은 `/api/auth/login` · `/api/auth/refresh`를 씁니다. refresh 토큰은 서버가 주는 httpOnly 쿠키를
iOS · 안드로이드 기본 쿠키 저장소가 들고 있어서, 서버를 고치지 않고도 앱을 다시 켜면 로그인이 이어집니다.
액세스 토큰은 메모리에만 둡니다.

서버에 저장할 때는 웹 편집기와 같이 고치고 1초 뒤 자동 저장(`PUT /api/choreography/:id`, `version` 확인)합니다.
다른 사람이 먼저 저장했으면(409) 최신본을 볼지, 서버 것을 백업으로 남기고 내 것으로 덮을지 고릅니다.
인터넷이 끊기면 5초마다 다시 저장을 시도합니다.

## 지금 웹에만 있는 것

로그인 · 서버 저장, 팀 대형, 음원 재생 · 올리기 · 박자 찍기, 휜 동선 그리기, 프리셋 대형, 무대 크기 · 마킹 편집,
3D 보기, 메트로놈 소리 · 카운트, 구간 반복, 백업 목록 · 되돌리기, 공유 링크, 휴지통, 내보내기.
