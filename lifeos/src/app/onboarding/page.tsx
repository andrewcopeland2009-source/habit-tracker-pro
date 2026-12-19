import { redirect } from "next/navigation";
import { getCtx } from "@/server/context";
import { Onboarding } from "@/components/modules/Onboarding";

export default async function OnboardingPage() {
  const { c, ctx } = await getCtx();
  if (c.mode === "demo") redirect("/");
  return <Onboarding already={ctx.profile.onboarded} />;
}
