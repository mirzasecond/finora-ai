import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/auth-form";
import { getServerSession } from "@/lib/session";

export const metadata = { title: "Masuk" };

export default async function LoginPage() {
  const session = await getServerSession();
  if (session?.user) redirect("/dashboard");
  return <AuthForm mode="login" />;
}
