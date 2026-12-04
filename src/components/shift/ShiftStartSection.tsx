import { Suspense, type ReactNode } from "react";
import { ShiftNextSection } from "@/components/shift/ShiftNextSection";
import Link from "next/link";
import { InfoPoint } from "@/components/help/InfoPoint";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { CloseItemControls } from "@/components/shift/CloseItemControls";
import { formatters, type Fmt } from "@/components/shift/format";
import { HandoffView } from "@/components/shift/HandoffView";
import { ShiftActionButton } from "@/components/shift/ShiftActionButton";
import { ShiftNotice } from "@/components/shift/ShiftNotice";
import { ThoughtForTodayClient } from "@/components/shift/ThoughtForTodayClient";
import {
  PROFILE_FIELD_DEFS,
  PROFILE_GROUP_LABELS,
} from "@/content/profile-labels";
import { SHIFT_LABELS } from "@/content/shift-labels";
import { CARRIED_OVER_INFO } from "@/content/ui-labels";
import { LABELS, STANDARD_TEXTS } from "@/content/standard-texts";
import {
  loadShiftStart,
  type Handoff,
  type PanelItem,
} from "@/server/shift-start";

// The shift start part of Today (task 3.6, R5.1 to R5.3, J1 steps 3 and 9). It was the Shift tab
// until the tabs went from six to five; /shift now sends people to /today. What the caregiver
// needs before anything else comes first: carried-over items, then the last handoff, then open
// follow-ups and recent profile updates. Every list is read as the caregiver, so row-level
// security and read_handoff() decide what shows. Nothing here blocks starting the shift.
// The page's own h1 is "Today", so the shift name is an h2, a sibling of the section headings.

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
      {item.carried_over_item_id && item.kind !== "information" && (
        <CloseItemControls itemId={item.carried_over_item_id} />
      )}
    </li>
  );
}

function HandoffCard({
  handoff,
  readByMe,
  names,
  timeZone,
}: {
  handoff: Handoff;
  readByMe: boolean;
  names: Map<string, string>;
  timeZone: string;
}) {
  return (
    <HandoffView
      handoff={handoff}
      names={names}
      fmt={formatters(timeZone)}
      footer={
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
      }
    />
  );
}

function Section({
  title,
  headingId,
  info,
  children,
}: {
  title: string;
  /** Takes focus after an action removes the item that had it (WCAG 2.4.3). */
  headingId?: string;
  /** An "i" beside the heading (R17.5). */
  info?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <div className="relative flex flex-wrap items-center gap-2">
        <h2
          id={headingId}
          tabIndex={headingId ? -1 : undefined}
          className="text-2xl font-bold text-primary"
        >
          {title}
        </h2>
        {info}
        <InfoLabel kind="recorded" />
      </div>
      {children}
    </section>
  );
}

/**
 * `children` (the day's plan) shows after the shift sections and before the thought for today,
 * which stays last (R5.16). With no shift, or if the shift part fails, the children still show.
 */
export async function ShiftStartSection({
  children,
}: {
  children?: ReactNode;
}) {
  const data = await loadShiftStart();
  // Signed out: the route guard sends the person to sign-in before the page renders.
  if (data.status === "signed_out") return <>{children}</>;
  if (data.status === "error" || data.status === "not_member")
    return (
      <>
        <ShiftNotice kind={data.status} heading="h2" />
        {children}
      </>
    );
  if (data.status === "no_shift")
    return (
      <>
        <section className="card-surface flex flex-col gap-2">
          <h2 className="text-2xl font-bold leading-tight text-primary">
            {SHIFT_LABELS.title}
          </h2>
          <p>
            {data.isOwner ? SHIFT_LABELS.noShiftOwner : SHIFT_LABELS.noShift}
          </p>
        </section>
        {children}
      </>
    );
  const fmt = formatters(data.timeZone);
  const { shift } = data;
  const nameOf = (id: string) => data.names.get(id) ?? SHIFT_LABELS.someone;
  return (
    <>
      <header className="flex flex-col gap-2">
        <h2 className="text-[1.75rem] font-bold leading-tight text-primary">
          {shift.label ?? SHIFT_LABELS.title}
        </h2>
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
        {data.canWriteHandoff && (
          <Link
            href="/shift/handoff"
            className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
          >
            {SHIFT_LABELS.writeHandoff}
          </Link>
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

      <Section
        title={STANDARD_TEXTS.carriedOverHeading.text}
        headingId="carried-over-heading"
        info={
          <InfoPoint topic="carriedOver" variant="quiet">
            <p className="text-base">{CARRIED_OVER_INFO}</p>
          </InfoPoint>
        }
      >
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
            timeZone={data.timeZone}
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

      <Section
        title={SHIFT_LABELS.profileUpdates}
        headingId="profile-updates-heading"
      >
        {data.profileUpdates.length === 0 ? (
          <p>{SHIFT_LABELS.noProfileUpdates}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.profileUpdates.slice(0, MAX_PROFILE_UPDATES).map((p) => (
              <li key={p.profile_field_id} className="card-surface">
                <p className="font-semibold">
                  {p.from_handoff
                    ? SHIFT_LABELS.handoffNoteLabel(
                        nameOf(p.updated_by),
                        fmt.date(p.updated_at),
                      )
                    : fieldLabel(p.field_key)}
                </p>
                {p.from_handoff &&
                  data.handoffNoteTexts.get(p.profile_field_id) && (
                    <p className="whitespace-pre-line">
                      {data.handoffNoteTexts.get(p.profile_field_id)}
                    </p>
                  )}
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

      {data.proposedNotes.length > 0 && (
        <Section title={SHIFT_LABELS.notesWaiting}>
          <p className="text-muted">{SHIFT_LABELS.notesWaitingIntro}</p>
          <ul className="flex flex-col gap-3">
            {data.proposedNotes.map((n) => (
              <li key={n.id} className="card-surface flex flex-col gap-2">
                <p className="text-sm text-muted">
                  {(
                    PROFILE_GROUP_LABELS as Record<
                      string,
                      { title: string } | undefined
                    >
                  )[n.group]?.title ?? n.group}
                  {" · "}
                  {SHIFT_LABELS.proposedBy(
                    nameOf(n.created_by),
                    fmt.date(n.created_at),
                  )}
                </p>
                <p className="whitespace-pre-line">{n.text}</p>
                <div className="flex flex-wrap gap-2">
                  <ShiftActionButton
                    url={`/api/handoff-notes/${n.id}/decide`}
                    body={{ decision: "confirm" }}
                    label={SHIFT_LABELS.confirmNote}
                    focusId="profile-updates-heading"
                    busyLabel={SHIFT_LABELS.closing}
                  />
                  <ShiftActionButton
                    url={`/api/handoff-notes/${n.id}/decide`}
                    body={{ decision: "decline" }}
                    label={SHIFT_LABELS.declineNote}
                    focusId="profile-updates-heading"
                    busyLabel={SHIFT_LABELS.closing}
                    variant="secondary"
                  />
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {children}
      {/* Last, below everything R5.2 shows first (R5.16). No escalation notice shows on this page; if one
          is ever added, the thought stays below it. */}
      <ThoughtForTodayClient shiftId={shift.id} />
    </>
  );
}
