import Link from "next/link";
import {
  ESSENTIAL_SECTIONS,
  INTAKE_LABELS as L,
  INTAKE_SECTIONS,
  INTAKE_SECTION_KEYS,
  SITUATION_OPTIONS,
  type IntakeSectionKey,
} from "@/content/intake-labels";
import type { IntakeForm } from "@/server/intake";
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
}: {
  forms: Record<IntakeSectionKey, IntakeForm>;
}) {
  // Once step 1 is sent, its sections cannot be opened from the intake (profile screen instead).
  const essentialsDone = ESSENTIAL_SECTIONS.every(
    (k) => forms[k].status === "submitted" || forms[k].status === "reviewed",
  );
  return (
    <div className="flex flex-col gap-4">
      {INTAKE_SECTION_KEYS.map((key) => {
        const def = INTAKE_SECTIONS[key];
        const form = forms[key];
        const locked = essentialsDone && ESSENTIAL_SECTIONS.includes(key);
        const answers = form.answers;
        const fields = isObject(answers.fields) ? answers.fields : {};
        const picked = Array.isArray(answers.situations)
          ? (answers.situations as unknown[])
          : [];
        const tasks = tasksOf(answers);
        return (
          <section
            key={key}
            aria-labelledby={`check-${key}`}
            className="card-surface flex flex-col gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col">
                <h2
                  id={`check-${key}`}
                  className="text-2xl font-bold text-primary"
                >
                  {def.title}
                </h2>
                <span className="text-base text-muted">
                  {L.status[form.status]}
                </span>
              </div>
              {locked ? null : (
                <Link
                  href={`/more/intake/${key}`}
                  className="inline-flex min-h-11 items-center px-2 font-semibold text-primary underline"
                >
                  {L.checkEdit}
                </Link>
              )}
            </div>
            {answers.nothing_to_add === true ? (
              <p>{L.checkNothingToAdd}</p>
            ) : (
              <dl className="flex flex-col gap-3">
                {def.preferredName ? (
                  <Row label={L.preferredNameLabel}>
                    {text(answers.preferred_name) || empty}
                  </Row>
                ) : null}
                {def.fields.map((f) => (
                  <Row key={f.key} label={f.label}>
                    {text(fields[f.key]) || empty}
                  </Row>
                ))}
                {def.situations ? (
                  <>
                    <Row label={L.situationsLegend}>
                      {picked.length === 0
                        ? empty
                        : SITUATION_OPTIONS.filter((o) =>
                            picked.includes(o.key),
                          )
                            .map((o) => o.label)
                            .join("\n")}
                    </Row>
                    <Row label={L.otherSituations}>
                      {text(answers.other) || empty}
                    </Row>
                  </>
                ) : null}
                {def.notes ? (
                  <Row label={L.notesLabel}>{text(answers.notes) || empty}</Row>
                ) : null}
                {def.routine ? (
                  <Row label={L.routineHeading}>
                    {tasks.length === 0
                      ? L.checkNoTasks
                      : tasks
                          .map(
                            (t) =>
                              `${t.name || "(no name)"} · ${
                                L.groups[
                                  t.timeGroup as keyof typeof L.groups
                                ] ?? t.timeGroup
                              }${t.dueTime ? ` · ${t.dueTime}` : ""}${
                                t.medication ? " · Medication reminder" : ""
                              }${t.details ? `\n  ${t.details}` : ""}`,
                          )
                          .join("\n")}
                  </Row>
                ) : null}
              </dl>
            )}
          </section>
        );
      })}
    </div>
  );
}
