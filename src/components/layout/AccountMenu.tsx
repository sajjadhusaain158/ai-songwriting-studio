import Link from "next/link";
import { signOut } from "@/app/(studio)/settings/actions";
import { buttonClassName } from "@/components/ui/Button";
import { getAccount } from "@/lib/data";

export async function AccountMenu() {
  const account = await getAccount();

  if (account.status === "unconfigured") {
    return <p className="px-1 text-sm leading-6 text-muted">Supabase is not configured.</p>;
  }

  if (account.status === "unauthenticated") {
    return (
      <div className="space-y-2">
        <p className="px-1 text-sm leading-6 text-muted">You are not signed in.</p>
        <Link href="/login" className={buttonClassName("secondary", "w-full")}>
          Sign in
        </Link>
      </div>
    );
  }

  if (account.status === "error") {
    return (
      <p className="px-1 text-sm leading-6 text-danger" role="alert">
        {account.message}
      </p>
    );
  }

  return (
    <div className="rounded-2xl border border-line px-3 py-3">
      <p className="truncate text-sm font-medium text-ink">{account.data.displayName ?? "Your account"}</p>
      <p className="truncate text-sm text-muted">{account.data.email ?? "No email on this session"}</p>
      <form action={signOut} className="mt-3">
        <button type="submit" className={buttonClassName("ghost", "w-full")}>
          Sign out
        </button>
      </form>
    </div>
  );
}
