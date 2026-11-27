import { AUDIT_LABELS } from "@/content/owner-labels";

export type AuditRow = {
  id: number;
  action: string;
  actorName: string | null;
  isSystem: boolean;
  when: string;
};

function actionText(action: string): string {
  const known = AUDIT_LABELS.actions as Record<string, string>;
  return known[action] ?? AUDIT_LABELS.otherAction;
}

/**
 * Read-only list of audit entries (R2.8). Shows the kind of change, who and when, never the
 * content of what was written. Rendered as a list of cards so it fits a 360 px screen.
 */
export function AuditTable({ rows }: { rows: AuditRow[] }) {
  if (rows.length === 0) return <p>{AUDIT_LABELS.empty}</p>;
  return (
    <>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li
            key={r.id}
            className="surface-tint rounded-2xl border border-primary/30 p-4 shadow-sm"
          >
            <p className="font-medium">{actionText(r.action)}</p>
            <p className="text-sm text-muted">
              {AUDIT_LABELS.whoColumn}:{" "}
              {r.isSystem
                ? AUDIT_LABELS.system
                : (r.actorName ?? AUDIT_LABELS.unknownPerson)}
              . {AUDIT_LABELS.whenColumn}: {r.when}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-muted">{AUDIT_LABELS.showingLatest}</p>
    </>
  );
}
