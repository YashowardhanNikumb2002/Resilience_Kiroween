import { Suspense } from "react";
import { ShiftNextSection } from "@/components/shift/ShiftNextSection";
import Link from "next/link";
import { redirect } from "next/navigation";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { ShiftActionButton } from "@/components/shift/ShiftActionButton";
import { ShiftNotice } from "@/components/shift/ShiftNotice";
import {
  PROFILE_FIELD_DEFS,
  PROFILE_GROUP_LABELS,
} from "@/content/profile-labels";
import { SHIFT_LABELS } from "@/content/shift-labels";
import {
  BEHAVIOR_TAGS,
  LABELS,
  STANDARD_TEXTS,
} from "@/content/standard-texts";
import {
  loadShiftStart,
  type Handoff,
  type PanelItem,
} from "@/server/shift-start";

// The shift start screen (task 3.6, R5.1 to R5.3, J1 steps 3 and 9). What the caregiver needs
// before anything else comes first: carried-over items, then the last handoff, then open
// follow-ups and recent profile updates. Every list is read as the caregiver, so row-level
// security and read_handoff() decide what shows. Nothing here blocks starting the shift.
export const dynamic = "force-dynamic";

type Fmt = { date: (iso: string) => string; time: (iso: string) => string };
const formatters = (timeZone: string): Fmt => ({
  date: (iso) =>
    new Date(iso).toLocaleDateString("en-US", {
      timeZone,
      weekday: "long",
      month: "short",
      day: "numeric",
    }),
  time: (iso) =>
    new Date(iso).toLocaleTimeString("en-US", {
      timeZone,
      hour: "numeric",
      minute: "2-digit",
    }),
});
const FIELD_LABELS = new Map(
  Object.values(PROFILE_FIELD_DEFS)
    .flat()
    .map((f) => [f.key, f.label]),
);
// A field key with no label yet (for example from the seed) still reads as words.
// A note added from a handoff is stored as "handoff_note:<id>". Its title is "Note from {name},
// {when}" (Nishita, 2026-11-29), made where the person and the date are known.
const isHandoffNote = (key: string) => key.startsWith("handoff_note:");
const fieldLabel = (key: string) =>
  FIELD_LABELS.get(key) ??
  key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
// Updates from a handoff come first (shift_start_panel orders them so); the list stays short.
const MAX_PROFILE_UPDATES = 5;
const tagLabel = (key: string) =>
  (BEHAVIOR_TAGS as Record<string, { label: string } | undefined>)[key]
    ?.label ?? key;
const reasonLabel = (key: string) =>
  (LABELS.notDoneChoice as Record<string, string | undefined>)[key] ?? key;
const statusLabel = (key: string | undefined) =>
  key
    ? ((LABELS.taskStatus as Record<string, string | undefined>)[key] ?? key)
    : null;

function ItemCard({
  item,
  names,
  fmt,
}: {
  item: PanelItem;
  names: Map<string, string>;
  fmt: Fmt;
}) {
  const reasons = (item.reason_choices ?? []).map(reasonLabel);
  const when = item.recorded_at
    ? `${fmt.date(item.recorded_at)}, ${fmt.time(item.recorded_at)}`
    : null;
  return (
    <li className="card-surface flex flex-col gap-1">
      <p className="text-sm font-semibold uppercase tracking-wide text-muted">
        {SHIFT_LABELS.kind[item.kind]}
      </p>
      <p className="text-lg font-semibold">{item.task_name}</p>
      {statusLabel(item.status) && <p>{statusLabel(item.status)}</p>}
      {reasons.length > 0 && (
        <p className="text-muted">
          {SHIFT_LABELS.reasons}: {reasons.join(", ")}
        </p>
      )}
      {(item.kind === "medication_check" || item.is_medication_related) && (
        <p>{STANDARD_TEXTS.medicationUncertainty.text}</p>
      )}
      {when && (
        <p className="text-sm text-muted">
          {item.carried_over_item_id
            ? SHIFT_LABELS.carriedOn(
                when,
                item.recorded_by
                  ? (names.get(item.recorded_by) ?? SHIFT_LABELS.someone)
                  : undefined,
              )
            : item.recorded_by
              ? SHIFT_LABELS.recordedBy(
                  names.get(item.recorded_by) ?? SHIFT_LABELS.someone,
                  when,
                )
              : SHIFT_LABELS.carriedOn(when)}
        </p>
      )}
    </li>
  );
}

function HandoffCard({
  handoff,
  readByMe,
  names,
  fmt,
}: {
  handoff: Handoff;
  readByMe: boolean;
  names: Map<string, string>;
  fmt: Fmt;
}) {
  const nameOf = (id: string) => names.get(id) ?? SHIFT_LABELS.someone;
  const sections = (
    Object.keys(SHIFT_LABELS.handoffSections) as (keyof Handoff &
      keyof typeof SHIFT_LABELS.handoffSections)[]
  )
    // A section not shared with this helper is left out, not shown as empty (review on #81).
    .filter((key) => !(handoff.hidden_sections ?? []).includes(key));
  const toFinish = (handoff.observations ?? []).filter(
    (o) => o.needs_finishing,
  );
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
            {(handoff[key] as string | null) || SHIFT_LABELS.nothingWritten}
          </p>
        </div>
      ))}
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
                {nameOf(a.author_id)}, {fmt.time(a.created_at)}:{" "}
              </span>
              {a.text}
            </p>
          ))}
        </div>
      )}
      <div id="handoff-read-status" role="status" tabIndex={-1}>
        {readByMe ? (
          <p className="font-semibold">{SHIFT_LABELS.youReadThis}</p>
        ) : (
          <ShiftActionButton
            url={`/api/handoffs/${handoff.id}/read`}
            label={STANDARD_TEXTS.markReadButton.text}
            busyLabel={SHIFT_LABELS.marking}
            variant="secondary"
            focusId="handoff-read-status"
          />
        )}
      </div>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-bold text-primary">{title}</h2>
        <InfoLabel kind="recorded" />
      </div>
      {children}
    </section>
  );
}

export default async function ShiftPage() {
  const data = await loadShiftStart();
  if (data.status === "signed_out")
    redirect(`/sign-in?returnTo=${encodeURIComponent("/shift")}`);
  if (data.status === "error" || data.status === "not_member")
    return <ShiftNotice kind={data.status} />;
  if (data.status === "no_shift")
    return (
      <section className="card-surface flex flex-col gap-2">
        <h1 className="text-[1.75rem] font-bold leading-tight text-primary">
          {SHIFT_LABELS.title}
        </h1>
        <p>{data.isOwner ? SHIFT_LABELS.noShiftOwner : SHIFT_LABELS.noShift}</p>
      </section>
    );
  const fmt = formatters(data.timeZone);
  const { shift } = data;
  const nameOf = (id: string) => data.names.get(id) ?? SHIFT_LABELS.someone;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-[1.75rem] font-bold leading-tight text-primary">
          {shift.label ?? SHIFT_LABELS.title}
        </h1>
        <p>
          {SHIFT_LABELS.shiftTime(
            fmt.date(shift.starts_at),
            fmt.time(shift.starts_at),
            fmt.time(shift.ends_at),
          )}
        </p>
        <p id="shift-status" role="status" tabIndex={-1} className="text-muted">
          {shift.started_at
            ? SHIFT_LABELS.startedAt(fmt.time(shift.started_at))
            : SHIFT_LABELS.notStarted}
          {data.opensAt && ` ${SHIFT_LABELS.opensAt(fmt.time(data.opensAt))}`}
        </p>
        {data.canStart && (
          <ShiftActionButton
            url={`/api/shifts/${shift.id}/start`}
            label={SHIFT_LABELS.startButton}
            busyLabel={SHIFT_LABELS.starting}
            focusId="shift-status"
          />
        )}
      </header>
      {/* Task 3.12 (R16): time left, who is next and the preparation task. */}
      <Suspense fallback={null}>
        <ShiftNextSection
          shiftId={shift.id}
          startsAt={shift.starts_at}
          endsAt={shift.ends_at}
          timeZone={data.timeZone}
        />
      </Suspense>

      <Section title={STANDARD_TEXTS.carriedOverHeading.text}>
        <p className="text-muted">{SHIFT_LABELS.carriedOverIntro}</p>
        {data.carriedOver.length === 0 ? (
          <p>{SHIFT_LABELS.nothingCarriedOver}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.carriedOver.map((item, i) => (
              <ItemCard
                key={item.carried_over_item_id ?? item.task_entry_id ?? i}
                item={item}
                names={data.names}
                fmt={fmt}
              />
            ))}
          </ul>
        )}
      </Section>

      <Section title={SHIFT_LABELS.latestHandoff}>
        {data.handoff ? (
          <HandoffCard
            handoff={data.handoff}
            readByMe={data.readByMe}
            names={data.names}
            fmt={fmt}
          />
        ) : (
          <p>{SHIFT_LABELS.noHandoff}</p>
        )}
      </Section>

      <Section title={SHIFT_LABELS.followUps}>
        {data.followUps.length === 0 ? (
          <p>{SHIFT_LABELS.noFollowUps}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.followUps.map((item, i) => (
              <ItemCard
                key={item.task_entry_id ?? i}
                item={item}
                names={data.names}
                fmt={fmt}
              />
            ))}
          </ul>
        )}
      </Section>

      <Section title={SHIFT_LABELS.profileUpdates}>
        {data.profileUpdates.length === 0 ? (
          <p>{SHIFT_LABELS.noProfileUpdates}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.profileUpdates.slice(0, MAX_PROFILE_UPDATES).map((p) => (
              <li key={p.profile_field_id} className="card-surface">
                <p className="font-semibold">
                  {isHandoffNote(p.field_key)
                    ? SHIFT_LABELS.handoffNoteLabel(
                        nameOf(p.updated_by),
                        fmt.date(p.updated_at),
                      )
                    : fieldLabel(p.field_key)}
                </p>
                <p className="text-sm text-muted">
                  {(
                    PROFILE_GROUP_LABELS as Record<
                      string,
                      { title: string } | undefined
                    >
                  )[p.group]?.title ?? p.group}
                  {!isHandoffNote(p.field_key) && (
                    <>
                      {" · "}
                      {nameOf(p.updated_by)}, {fmt.date(p.updated_at)}
                    </>
                  )}
                  {p.from_handoff &&
                    !isHandoffNote(p.field_key) &&
                    ` · ${SHIFT_LABELS.fromHandoff}`}
                </p>
              </li>
            ))}
          </ul>
        )}
        {data.profileUpdates.length > MAX_PROFILE_UPDATES && (
          <p className="text-muted">
            {SHIFT_LABELS.moreProfileUpdates(
              data.profileUpdates.length - MAX_PROFILE_UPDATES,
            )}
          </p>
        )}
        <Link
          href="/more/profile"
          className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
        >
          {SHIFT_LABELS.openProfile}
        </Link>
      </Section>
    </div>
  );
}
