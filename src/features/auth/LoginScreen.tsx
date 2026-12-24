import { useLeave } from "@/lib/hooks/useLeave";
import { useScreenLayout } from "@/lib/hooks/usePageLayout";
import { SignInPanel } from "./SignInPanel";

/** 클라우드를 쓸 때만 여는 로그인. 끝나면 보던 화면으로 돌아간다 */
export function LoginScreen() {
  return <SignInPanel layout={useScreenLayout()} onDone={useLeave()} />;
}
