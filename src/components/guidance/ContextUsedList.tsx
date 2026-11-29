import Link from "next/link";
import { PROFILE_FIELD_DEFS } from "@/content/profile-labels";
import { GUIDANCE_LABELS } from "@/content/guidance-labels";
import type { GuidanceAnswer } from "./types";
/**
 * Which profile details shaped this response (R7.8), in a list the caregiver can open. Only fields
 * that are confirmed, marked usable for guidance and readable by this caregiver ever reach it.
 */
const LABELS = new Map(
  Object.values(PROFILE_FIELD_DEFS)
    .flat()
    .map((f) => [f.key, f.label]),
);
export function ContextUsedList({
  refs,
}: {
  refs: GuidanceAnswer["contextRefs"];
}) {
  if (refs.length === 0) return null;
  const names = [
    ...new Set(
      refs.map((r) => LABELS.get(r.field) ?? r.field.replace(/_/g, " ")),
    ),
  ];
  return (
    <details className="card-surface">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-primary">
        {GUIDANCE_LABELS.contextUsed} ({names.length})
      </summary>
      <p className="mt-2 text-muted">{GUIDANCE_LABELS.contextUsedHelp}</p>
      <ul className="mt-2 list-disc pl-6">
        {names.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <Link
        href="/more/profile"
        className="mt-2 inline-flex min-h-11 items-center font-semibold text-primary underline"
      >
        {GUIDANCE_LABELS.openProfile}
      </Link>
    </details>
  );
}
