import { useRouter } from "expo-router";
import { SignInPanel } from "./SignInPanel";

/** 클라우드를 쓸 때만 여는 로그인. 끝나면 보던 화면으로 돌아간다 */
export function LoginScreen() {
  const router = useRouter();
  return (
    <SignInPanel
      onDone={() => {
        if (router.canGoBack()) router.back();
        else router.replace("/");
      }}
    />
  );
}
