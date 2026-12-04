import type { ReactNode } from "react";
import { SHIFT_LABELS, HANDOFF_LABELS } from "@/content/shift-labels";
import {
  BEHAVIOR_TAGS,
  LABELS,
  STANDARD_TEXTS,
} from "@/content/standard-texts";
import type { Handoff } from "@/server/shift-start";
import type { Fmt } from "./format";

/**
 * A submitted handoff as this person may see it (tasks 3.6 and 3.7, R5.5, R5.7, R5.11, R5.12).
 * The data comes from read_handoff() and handoff_signoff(), which leave out the parts this reader
 * may not see (R20); this view only says that some parts are not shared. Each task shows its status and its support level, and a
 * support level only where the database recorded one. Addenda come last, with author and time.
 */
const tagLabel = (key: string) =>
  (BEHAVIOR_TAGS as Record<string, { label: string } | undefined>)[key]
    ?.label ?? key;
const fromMap = (map: Record<string, string>, key: string | null) =>
  key ? (map[key] ?? key) : null;

export function HandoffView({
  handoff,
  names,
  fmt,
  footer,
}: {
  handoff: Handoff;
  names: Map<string, string>;
  fmt: Fmt;
  footer?: ReactNode;
}) {
  const nameOf = (id: string) => names.get(id) ?? SHIFT_LABELS.someone;
  const signoff = handoff.signoff ?? null;
  // OD-44 handoffs (task 3.10) have a note and initials instead of the old text sections. The old
  // sections show only for handoffs written before, and only those with something in them.
  const legacy = !signoff?.signed_initials;
  const sections = (
    Object.keys(SHIFT_LABELS.handoffSections) as (keyof Handoff &
      keyof typeof SHIFT_LABELS.handoffSections)[]
  )
    // A section not shared with this helper is left out, not shown as empty.
    .filter((key) => !(handoff.hidden_sections ?? []).includes(key))
    .filter((key) => legacy || Boolean(handoff[key]));
  const taskLine = (t: {
    task_name: string;
    status: string | null;
    not_done_choices: string[] | null;
  }) => {
    const reasons = (t.not_done_choices ?? [])
      .map((r) => fromMap(LABELS.notDoneChoice as Record<string, string>, r))
      .join(", ");
    const status = t.status
      ? fromMap(LABELS.taskStatus as Record<string, string>, t.status)
      : HANDOFF_LABELS.notRecorded;
    return reasons ? `${status} (${reasons})` : status;
  };
  // Something is left out for this reader: an old section, or an OD-44 part (R20).
  const somethingHidden =
    (handoff.hidden_sections ?? []).length > 0 ||
    (handoff.hidden_parts ?? []).length > 0 ||
    (signoff?.hidden_parts ?? []).length > 0;
  const toFinish = (handoff.observations ?? []).filter(
    (o) => o.needs_finishing,
  );
  const items = handoff.items ?? [];
  return (
    <div className="card-surface flex flex-col gap-3">
      {handoff.submitted_at && (
        <p className="text-muted">
          {SHIFT_LABELS.handoffFrom(
            nameOf(handoff.author_id),
            `${fmt.date(handoff.submitted_at)}, ${fmt.time(handoff.submitted_at)}`,
          )}
        </p>
      )}
      {signoff?.note && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold">{HANDOFF_LABELS.noteHeading}</h3>
          <p className="whitespace-pre-line">{signoff.note}</p>
        </div>
      )}
      {signoff?.prep && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold">{HANDOFF_LABELS.prepHeading}</h3>
          <p>
            {HANDOFF_LABELS.prepStatus[signoff.prep.status] ??
              HANDOFF_LABELS.prepStatus.pending}
          </p>
        </div>
      )}
      {signoff && signoff.added.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold">{HANDOFF_LABELS.addedHeading}</h3>
          <ul className="flex flex-col gap-1">
            {signoff.added.map((t, i) => (
              <li key={i}>
                <span className="font-semibold">{t.task_name}</span>
                {" · "}
                {t.is_medication_related
                  ? SHIFT_LABELS.kind.medication_check
                  : t.status === "declined"
                    ? HANDOFF_LABELS.offerAgain
                    : taskLine(t)}
                {t.is_medication_related && (
                  <span className="block">
                    {STANDARD_TEXTS.medicationUncertainty.text}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {signoff?.not_added && signoff.not_added.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold">{HANDOFF_LABELS.notAddedHeading}</h3>
          <ul className="flex flex-col gap-1">
            {signoff.not_added.map((t, i) => (
              <li key={i}>
                <span className="font-semibold">{t.task_name}</span>
                {" · "}
                {taskLine(t)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {sections.map((key) => (
        <div key={key} className="flex flex-col gap-1">
          <h3 className="font-semibold">{SHIFT_LABELS.handoffSections[key]}</h3>
          <p className="whitespace-pre-line">
            {(handoff[key] as string | null) ||
              ((key === "next_shift_priorities" &&
                handoff.confirmed_nothing_in_priorities) ||
              (key === "exceptions" && handoff.confirmed_nothing_in_exceptions)
                ? SHIFT_LABELS.nothingToReport
                : SHIFT_LABELS.nothingWritten)}
          </p>
        </div>
      ))}
      {items.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold">{HANDOFF_LABELS.tasksHeading}</h3>
          <ul className="flex flex-col gap-2">
            {items.map((item, i) => {
              const support = fromMap(
                LABELS.supportLevel as Record<string, string>,
                item.support_level,
              );
              const reasons = (item.not_done_choices ?? [])
                .map((r) =>
                  fromMap(LABELS.notDoneChoice as Record<string, string>, r),
                )
                .join(", ");
              return (
                <li key={i} className="rounded-2xl border border-border p-3">
                  <p className="font-semibold">{item.task_name}</p>
                  <p>
                    {item.status
                      ? fromMap(
                          LABELS.taskStatus as Record<string, string>,
                          item.status,
                        )
                      : HANDOFF_LABELS.notRecorded}
                    {support && ` · ${HANDOFF_LABELS.supportLevel}: ${support}`}
                  </p>
                  {reasons && (
                    <p className="text-muted">
                      {SHIFT_LABELS.reasons}: {reasons}
                    </p>
                  )}
                  {item.is_medication_related &&
                    item.status !== "completed" && (
                      <p>{STANDARD_TEXTS.medicationUncertainty.text}</p>
                    )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {(handoff.observations ?? []).length > 0 && (
        <ul className="flex flex-col gap-2">
          {(handoff.observations ?? []).map((o, i) => (
            <li key={i} className="rounded-2xl border border-border p-3">
              <p className="text-sm text-muted">
                {fmt.time(o.observed_at)}
                {o.tag_keys.length > 0 &&
                  ` · ${o.tag_keys.map(tagLabel).join(", ")}`}
              </p>
              {o.behavior && <p>{o.behavior}</p>}
              {o.escalation_shown && (
                <p className="font-semibold">{SHIFT_LABELS.urgentShown}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {toFinish.length > 0 && (
        <p className="text-muted">
          {SHIFT_LABELS.observationsToFinish}: {toFinish.length}
        </p>
      )}
      {somethingHidden && (
        <p className="text-sm text-muted">{SHIFT_LABELS.hiddenSections}</p>
      )}
      {(handoff.addenda ?? []).length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold">{SHIFT_LABELS.addenda}</h3>
          {(handoff.addenda ?? []).map((a, i) => (
            <p key={i} className="whitespace-pre-line">
              <span className="text-muted">
                {nameOf(a.author_id)}, {fmt.date(a.created_at)},{" "}
                {fmt.time(a.created_at)}:{" "}
              </span>
              {a.text}
            </p>
          ))}
        </div>
      )}
      {signoff?.signed_initials && signoff.signed_at && (
        <p className="text-sm text-muted">
          {HANDOFF_LABELS.signedBy(
            signoff.signed_initials,
            `${fmt.date(signoff.signed_at)}, ${fmt.time(signoff.signed_at)}`,
          )}
        </p>
      )}
      {footer}
    </div>
  );
}
