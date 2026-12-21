This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Performance & Zero-Lag Rules (React Native / Expo Go)

Expo Go runs a development JS bundle with native bridge serialization. Every high-frequency interaction (dancer/curve drag, playback clock, timeline scrub, formation jump animation) must obey these rules so the UI never stutters:

1. **Split static vs dynamic SVG layers**: Never re-render static stage geometry (floor, outline, grid lines, distance marks, stage marks) on drag or playback frames. Wrap static SVG subtrees in `React.memo` and memoize computed geometry with `useMemo`.
2. **Memoize list & thumbnail cards**: Every `Timeline` card and `FormationThumb` SVG must be wrapped in `React.memo` with stable props so `timeMs` ticks or editing one formation never re-renders untouched thumbnails.
3. **Freeze sibling previews during active drag**: While dragging dancers, curves, or marks (`history.preview`), do not cascade every pixel update to `Timeline` cards or unrelated panels; sync them on drag end (`onDragEnd`).
4. **Throttle native scroll & playback bridge calls**: Never call `ScrollView.scrollTo` at 60Hz during playback. Gate programmatic `scrollTo` by both a pixel threshold (`>= 2px`) and minimum interval (`>= 32ms`), and skip while the user is scrolling.
5. **Keep props referentially stable**: Any callback or derived object/array passed to `Stage`, `Timeline`, or memoized overlays must use `useCallback` / `useMemo` (no fresh inline lambdas/arrays on every frame).
6. **Avoid allocating heavy React trees on every frame**: Do not mount/reconcile closed modals or compute full-document stats when a modal is closed (`if (!visible) return null` before heavy memos, or guard mounting).

## Web Editor Parity Rules (`manchuiWeb`)

- The canonical reference for editor behavior, settings, and PC/iPad (`width >= 820`) UI is `C:\Users\just_JB\projects\manchuiWeb\manchui\manchui_web\client\src\pages\ClubRoom\Team\Formation\` (both `.jsx` and `styles/*.css`).
- Always read the exact reference `.jsx` and `.css` before implementing or modifying editor features — never approximate or invent behavior from memory.
- Tablet/iPad (`width >= 820`) must match the PC web layout (`PC = Pad`), while phone (`width < 820`) follows the mobile CSS rules (`20-memo-mobile.css`, `23-mobile-selection.css`).
- When a task ports a subset of web features, explicitly audit and report every remaining Web vs App gap instead of claiming full parity.
