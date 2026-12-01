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
 * The data comes from read_handoff(), which leaves out what a helper may not see; this view only
 * says that some parts are not shared. Each task shows its status and its support level, and a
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
  const sections = (
    Object.keys(SHIFT_LABELS.handoffSections) as (keyof Handoff &
      keyof typeof SHIFT_LABELS.handoffSections)[]
  )
    // A section not shared with this helper is left out, not shown as empty.
    .filter((key) => !(handoff.hidden_sections ?? []).includes(key));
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
                    {fromMap(
                      LABELS.taskStatus as Record<string, string>,
                      item.status,
                    )}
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
      {(handoff.hidden_sections ?? []).length > 0 && (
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
      {footer}
    </div>
  );
}
