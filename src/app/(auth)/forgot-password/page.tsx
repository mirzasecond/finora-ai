import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { isEmailConfigured } from "@/lib/env";

export const metadata = { title: "Lupa Password" };

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm mailConfigured={isEmailConfigured()} />;
}
