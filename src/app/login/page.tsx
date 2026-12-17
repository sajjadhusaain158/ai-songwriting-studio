import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthScreen } from "@/components/auth/AuthScreen";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your MelodyAI account.",
};

export default function LoginPage() {
  return (
    <AuthScreen
      title="Sign in"
      description="Use the email and password stored in Supabase Auth."
      footer={
        <>
          New to MelodyAI?{" "}
          <Link href="/signup" className="font-medium text-violet-2 underline-offset-4 hover:underline">
            Create an account
          </Link>
          <span aria-hidden className="mx-2">
            ·
          </span>
          <Link href="/dashboard" className="font-medium text-violet-2 underline-offset-4 hover:underline">
            Browse the studio
          </Link>
        </>
      }
    >
      <AuthForm mode="sign-in" />
    </AuthScreen>
  );
}
