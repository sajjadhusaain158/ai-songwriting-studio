import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthScreen } from "@/components/auth/AuthScreen";

export const metadata: Metadata = {
  title: "Create account",
  description: "Create a MelodyAI account with Supabase Auth.",
};

export default function SignupPage() {
  return (
    <AuthScreen
      title="Create an account"
      description="A new account starts with the credit balance stored by the database trigger, which is 0."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-violet-2 underline-offset-4 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <AuthForm mode="sign-up" />
    </AuthScreen>
  );
}
