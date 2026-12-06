import { LoginClient } from "@/components/LoginClient";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const showDemoQuickFill =
    process.env.RENDER !== "true" && process.env.HIDE_DEMO_LOGIN !== "true";

  return <LoginClient showDemoQuickFill={showDemoQuickFill} />;
}
