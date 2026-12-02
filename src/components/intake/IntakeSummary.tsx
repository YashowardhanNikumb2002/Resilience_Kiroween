import Link from "next/link";
import {
  ESSENTIAL_SECTIONS,
  INTAKE_LABELS as L,
  INTAKE_SECTIONS,
  INTAKE_SECTION_KEYS,
  SITUATION_OPTIONS,
  type IntakeSectionKey,
} from "@/content/intake-labels";
import type { IntakeForm } from "@/lib/intake-types";
type Task = {
  name: string;
  timeGroup: string;
  dueTime: string;
  medication: boolean;
  details: string;
};
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
function tasksOf(answers: Record<string, unknown>): Task[] {
  if (!Array.isArray(answers.routine)) return [];
  return (answers.routine as unknown[]).filter(isObject).map((t) => ({
    name: text(t.name),
    timeGroup: text(t.time_group),
    dueTime: text(t.due_time).slice(0, 5),
    medication: t.is_medication_related === true,
    details: text(t.details),
  }));
}
function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <dt className="font-semibold">{label}</dt>
      <dd className="whitespace-pre-wrap">{children}</dd>
    </div>
  );
}
const empty = <span className="text-muted">{L.checkNotAnswered}</span>;
/**
 * Everything the person typed in the intake, section by section, read only (task 2.4). It comes
 * before the send button, so nothing is sent unseen. Each section links back to its form. The
 * answers are free text about a person, so this page logs nothing.
 */
export function IntakeSummary({
  forms,
  flag = "",
  isOwner = false,
}: {
  forms: Record<IntakeSectionKey, IntakeForm>;
  /** The owner's saves go straight into the profile, so the owner sees "Saved", not "Sent for review". */
  isOwner?: boolean;
  /** "?welcome=1" during setup, so Edit and its Back stay in setup, not More. */
  flag?: string;
}) {
  // Only answered rows show, so the real answers are easy to find; a section with none says
  // "Not answered" once. Step 1 and step 2 are listed apart, as on the intake list (review on #113).
  // Once step 1 is sent, its sections cannot be opened from the intake: their details are changed
  // on the profile screen (task 2.9; the database refuses the save too).
  const essentialsDone = ESSENTIAL_SECTIONS.every(
    (k) => forms[k].status === "submitted" || forms[k].status === "reviewed",
  );
  const sectionCard = (key: IntakeSectionKey) => {
    const def = INTAKE_SECTIONS[key];
    const form = forms[key];
    const locked = essentialsDone && ESSENTIAL_SECTIONS.includes(key);
    const answers = form.answers;
    const fields = isObject(answers.fields) ? answers.fields : {};
    const picked = Array.isArray(answers.situations)
      ? (answers.situations as unknown[])
      : [];
    const tasks = tasksOf(answers);
    const rows: { key: string; label: string; value: string }[] = [];
    if (def.preferredName)
      rows.push({
        key: "preferred_name",
        label: L.preferredNameLabel,
        value: text(answers.preferred_name),
      });
    for (const f of def.fields)
      rows.push({ key: f.key, label: f.label, value: text(fields[f.key]) });
    if (def.situations) {
      rows.push({
        key: "situations",
        label: L.situationsLegend,
        value: SITUATION_OPTIONS.filter((o) => picked.includes(o.key))
          .map((o) => o.label)
          .join("\n"),
      });
      rows.push({
        key: "other",
        label: L.otherSituations,
        value: text(answers.other),
      });
    }
    if (def.notes)
      rows.push({
        key: "notes",
        label: L.notesLabel,
        value: text(answers.notes),
      });
    if (def.routine)
      rows.push({
        key: "routine",
        label: L.routineHeading,
        value: tasks
          .map(
            (t) =>
              `${t.name || L.noTaskName} · ${
                L.groups[t.timeGroup as keyof typeof L.groups] ?? t.timeGroup
              }${t.dueTime ? ` · ${t.dueTime}` : ""}${
                t.medication ? ` · ${L.medicationReminderTag}` : ""
              }${t.details ? `\n  ${t.details}` : ""}`,
          )
          .join("\n"),
      });
    const answered = rows.filter((r) => r.value !== "");
    return (
      <section
        key={key}
        aria-labelledby={`check-${key}`}
        className="card-surface flex flex-col gap-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col">
            <h3 id={`check-${key}`} className="text-xl font-bold text-primary">
              {def.title}
            </h3>
            <span className="text-base text-muted">
              {(isOwner ? L.ownerStatus : L.status)[form.status]}
            </span>
          </div>
          {locked ? null : (
            <Link
              href={`/more/intake/${key}${flag}`}
              className="inline-flex min-h-11 items-center px-2 font-semibold text-primary underline"
            >
              {L.checkEdit}
            </Link>
          )}
        </div>
        {answers.nothing_to_add === true ? (
          <p>{L.checkNothingToAdd}</p>
        ) : answered.length === 0 ? (
          empty
        ) : (
          <dl className="flex flex-col gap-3">
            {answered.map((r) => (
              <Row key={r.key} label={r.label}>
                {r.value}
              </Row>
            ))}
          </dl>
        )}
      </section>
    );
  };
  const later = INTAKE_SECTION_KEYS.filter(
    (k) => !ESSENTIAL_SECTIONS.includes(k),
  );
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold text-primary">
          {L.essentialsHeading}
        </h2>
        {ESSENTIAL_SECTIONS.map(sectionCard)}
      </div>
      <div className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold text-primary">{L.laterHeading}</h2>
        {later.map(sectionCard)}
      </div>
    </div>
  );
}
