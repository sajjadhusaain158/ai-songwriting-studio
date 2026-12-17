import { Card } from "@/components/ui/Card";
import { getIntegrationReport } from "@/lib/integration.server";

function supabaseLabel(report: Awaited<ReturnType<typeof getIntegrationReport>>) {
  if (report.supabase.state === "missing") {
    return `Missing ${report.supabase.missing.join(" and ")}.`;
  }
  if (report.supabase.state === "invalid") {
    return "The Supabase URL or public key is present, but it is not valid.";
  }
  if (report.supabase.state === "unreachable") {
    return "The variables are set, but the Auth health check did not respond.";
  }
  if (report.supabase.state === "rejected") {
    return `The Auth health check returned status ${report.supabase.status}.`;
  }
  return "Auth health check succeeded.";
}

export async function IntegrationStatus() {
  const report = await getIntegrationReport();

  return (
    <Card>
      <h2 className="font-display text-xl text-ink">Integrations</h2>
      <dl className="mt-4 space-y-4 text-sm leading-6">
        <div>
          <dt className="font-medium text-ink">Supabase</dt>
          <dd className="mt-1 text-muted">{supabaseLabel(report)}</dd>
        </div>
        <div>
          <dt className="font-medium text-ink">AI</dt>
          <dd className="mt-1 text-muted">{report.providerMessage}</dd>
        </div>
        <div>
          <dt className="font-medium text-ink">Runtime</dt>
          <dd className="mt-1 text-muted">
            {report.nodeEnv === "production"
              ? "The server keeps the provider key private. Generation requires a signed-in user and refunds a credit hold if the model fails."
              : "Generation requires a signed-in user. A credit hold is refunded when the model fails."}
          </dd>
        </div>
      </dl>
    </Card>
  );
}
