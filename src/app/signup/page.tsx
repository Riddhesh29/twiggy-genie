import { AuthForm } from "@/components/AuthForm";
import { APP_CONFIG } from "@/lib/config";

export default function SignupPage() {
  return <AuthForm mode="signup" redirectTo="/" verificationRequired={APP_CONFIG.emailVerification.required} />;
}
