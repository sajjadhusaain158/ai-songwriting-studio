import Link from "next/link";
import { signOut } from "@/app/(studio)/settings/actions";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { Alert } from "@/components/ui/Alert";
import { buttonClassName } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { getAccount } from "@/lib/data";

export async function AccountSettings() {
  const account = await getAccount();

  if (account.status === "unconfigured") {
    return (
      <Card>
        <h2 className="font-display text-xl text-ink">Account</h2>
        <p className="mt-3 text-sm leading-6 text-muted">{account.message}</p>
      </Card>
    );
  }

  if (account.status === "unauthenticated") {
    return (
      <Card>
        <h2 className="font-display text-xl text-ink">Account</h2>
        <p className="mt-3 text-sm leading-6 text-muted">
          Sign in to read the profile attached to your Supabase user.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/login" className={buttonClassName("primary")}>
            Sign in
          </Link>
          <Link href="/signup" className={buttonClassName("secondary")}>
            Create an account
          </Link>
        </div>
      </Card>
    );
  }

  if (account.status === "error") {
    return (
      <Card>
        <h2 className="font-display text-xl text-ink">Account</h2>
        <div className="mt-4">
          <Alert tone="error">{account.message}</Alert>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="font-display text-xl text-ink">Account</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-muted">Email</dt>
          <dd className="mt-1 break-all text-ink">{account.data.email ?? "No email on this session"}</dd>
        </div>
        <div>
          <dt className="text-muted">User ID</dt>
          <dd className="mt-1 break-all font-mono text-xs text-ink">{account.data.id}</dd>
        </div>
      </dl>
      {account.data.profileWarning ? (
        <div className="mt-4">
          <Alert tone="warning">{account.data.profileWarning}</Alert>
        </div>
      ) : null}
      <div className="mt-6">
        <SettingsForm initialDisplayName={account.data.displayName ?? ""} />
      </div>
      <form action={signOut} className="mt-4">
        <button type="submit" className={buttonClassName("ghost")}>
          Sign out
        </button>
      </form>
    </Card>
  );
}
