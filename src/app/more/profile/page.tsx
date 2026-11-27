import Link from "next/link";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { AddField } from "@/components/profile/AddField";
import { FieldCard, type FieldView } from "@/components/profile/FieldCard";
import { InstructionForm } from "@/components/profile/InstructionForm";
import { PreferredName } from "@/components/profile/PreferredName";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { OWNER_LABELS } from "@/content/owner-labels";
import {
  INSTRUCTION_KIND_LABELS,
  INSTRUCTION_LABELS,
  PROFILE_FIELD_DEFS,
  PROFILE_GROUP_LABELS,
  PROFILE_GROUPS,
  PROFILE_LABELS,
} from "@/content/profile-labels";
import { STANDARD_TEXTS } from "@/content/standard-texts";
import { loadMyCircle } from "@/server/my-circle";
import { formatDate } from "@/server/owner-format";

// Always read fresh: an edit or a change in sharing must show at once.
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;

export default async function ProfilePage() {
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  const { supabase, circleId, role } = me;
  const isOwner = role === "owner";
  const canEdit = role === "owner" || role === "family_caregiver";

  // Row-level security decides which fields come back: a helper gets only confirmed fields the
  // owner shared. These queries ask for everything this person may read.
  const [person, fields, instructions] = await Promise.all([
    supabase
      .from("person_profiles")
      .select("preferred_name, version")
      .eq("circle_id", circleId)
      .maybeSingle(),
    supabase
      .from("profile_fields")
      .select(
        '"group", id, field_key, value_text, helper_visible, usable_for_guidance, review_status, version, updated_by, updated_at',
      )
      .eq("circle_id", circleId)
      .order("created_at"),
    supabase
      .from("clinician_instructions")
      .select(
        "id, kind, title, details, recommended_by, recommended_on, confirmed_by, confirmed_at, version",
      )
      .eq("circle_id", circleId)
      .order("created_at"),
  ]);
  if (person.error || fields.error || instructions.error)
    return <OwnerNotice kind="error" />;

  // Earlier versions are for owners and family caregivers only. Helpers do not read profile
  // history (database rule), so the query is not even made for them.
  const earlierById = new Map<string, Row[]>();
  if (canEdit && (fields.data ?? []).length > 0) {
    const { data: versions, error } = await supabase
      .from("record_versions")
      .select("record_id, version, data, changed_by, changed_at")
      .eq("circle_id", circleId)
      .eq("table_name", "profile_fields")
      .in(
        "record_id",
        (fields.data ?? []).map((f) => f.id as string),
      )
      .order("version", { ascending: false });
    if (error) return <OwnerNotice kind="error" />;
    for (const v of versions ?? []) {
      const list = earlierById.get(v.record_id as string) ?? [];
      list.push(v as Row);
      earlierById.set(v.record_id as string, list);
    }
  }

  const ids = new Set<string>();
  for (const f of fields.data ?? []) ids.add(f.updated_by as string);
  for (const i of instructions.data ?? []) ids.add(i.confirmed_by as string);
  for (const list of earlierById.values())
    for (const v of list) if (v.changed_by) ids.add(v.changed_by as string);
  const names = ids.size
    ? await supabase
        .from("user_profiles")
        .select("id, display_name")
        .in("id", [...ids])
    : { data: [], error: null };
  if (names.error) return <OwnerNotice kind="error" />;
  const nameOf = new Map(
    (names.data ?? []).map((p) => [p.id as string, p.display_name as string]),
  );
  const who = (id: unknown) =>
    (typeof id === "string" && nameOf.get(id)) || "A former member";

  const today = new Date().toISOString().slice(0, 10);
  const byGroup = new Map<string, FieldView[]>();
  for (const f of fields.data ?? []) {
    const earlier = canEdit
      ? (earlierById.get(f.id as string) ?? []).map((v) => ({
          version: v.version as number,
          value: String((v.data as Row | null)?.value_text ?? ""),
          by: who(v.changed_by),
          on: formatDate(v.changed_at as string),
        }))
      : null;
    const view: FieldView = {
      id: f.id as string,
      group: f.group as FieldView["group"],
      key: f.field_key as string,
      value: f.value_text as string,
      version: f.version as number,
      helperVisible: f.helper_visible as boolean,
      usableForGuidance: f.usable_for_guidance as boolean,
      confirmed: f.review_status === "confirmed",
      recordedBy: who(f.updated_by),
      recordedOn: formatDate(f.updated_at as string),
      earlier,
    };
    byGroup.set(view.group, [...(byGroup.get(view.group) ?? []), view]);
  }

  const profileName = person.data
    ? (person.data.preferred_name as string)
    : null;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/more"
        className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
      >
        {OWNER_LABELS.backToMore}
      </Link>
      <PreferredName
        circleId={circleId}
        name={profileName}
        version={person.data ? (person.data.version as number) : null}
        canCreate={isOwner}
        canEdit={canEdit}
      />
      {role === "professional_helper" && profileName && (
        <p>{PROFILE_LABELS.helperNote}</p>
      )}

      {profileName &&
        PROFILE_GROUPS.map((group) => {
          const items = byGroup.get(group) ?? [];
          // Helpers do not need empty groups. Owners and family caregivers see them, to add to.
          if (!canEdit && items.length === 0) return null;
          const have = new Set(items.map((i) => i.key));
          const choices = PROFILE_FIELD_DEFS[group].filter(
            (d) => !have.has(d.key),
          );
          return (
            <section key={group} className="flex flex-col gap-3">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-primary">
                  {PROFILE_GROUP_LABELS[group].title}
                </h2>
                <p className="text-sm text-muted">
                  {PROFILE_GROUP_LABELS[group].help}
                </p>
              </div>
              {items.length === 0 ? (
                <p>{PROFILE_LABELS.noFieldsInGroup}</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {items.map((f) => (
                    <FieldCard
                      key={f.id}
                      circleId={circleId}
                      field={f}
                      canEdit={canEdit}
                      isOwner={isOwner}
                    />
                  ))}
                </ul>
              )}
              {canEdit && (
                <AddField circleId={circleId} group={group} choices={choices} />
              )}
            </section>
          );
        })}

      {profileName && (
        <section
          aria-labelledby="care-instructions"
          className="flex flex-col gap-3 rounded-2xl border-2 border-primary/60 bg-primary/5 p-4"
        >
          <div>
            <h2
              id="care-instructions"
              className="text-2xl font-bold tracking-tight text-primary"
            >
              {STANDARD_TEXTS.careInstructionsSource.text}
            </h2>
            <p className="text-sm text-muted">{INSTRUCTION_LABELS.intro}</p>
          </div>
          {(instructions.data ?? []).length === 0 ? (
            <p>{INSTRUCTION_LABELS.none}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {(instructions.data ?? []).map((i) => {
                const isMedication = i.kind === "medication_schedule_reference";
                return (
                  <li
                    key={i.id as string}
                    className="flex flex-col gap-2 surface-tint rounded-2xl border border-primary/30 p-4 shadow-sm"
                  >
                    <p className="text-sm font-medium text-muted">
                      {INSTRUCTION_KIND_LABELS[i.kind as string] ?? ""}
                    </p>
                    <h3 className="font-semibold">{i.title as string}</h3>
                    <p className="whitespace-pre-wrap break-words">
                      {i.details as string}
                    </p>
                    {isMedication && (
                      <p className="font-medium">
                        {STANDARD_TEXTS.medicationUncertainty.text}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                      <InfoLabel kind="recorded" />
                      <span>
                        {INSTRUCTION_LABELS.recommendedBy}{" "}
                        {i.recommended_by as string},{" "}
                        {formatDate(`${i.recommended_on as string}T00:00:00Z`)}.{" "}
                        {INSTRUCTION_LABELS.confirmedBy} {who(i.confirmed_by)},{" "}
                        {formatDate(i.confirmed_at as string)}.
                      </span>
                    </div>
                    {isOwner &&
                      (isMedication ? (
                        <p className="text-sm">
                          {INSTRUCTION_LABELS.medicationNote}
                        </p>
                      ) : (
                        <InstructionForm
                          circleId={circleId}
                          today={today}
                          initial={{
                            id: i.id as string,
                            kind: i.kind as string,
                            title: i.title as string,
                            details: i.details as string,
                            recommendedBy: i.recommended_by as string,
                            recommendedOn: i.recommended_on as string,
                            version: i.version as number,
                          }}
                        />
                      ))}
                  </li>
                );
              })}
            </ul>
          )}
          {isOwner && <InstructionForm circleId={circleId} today={today} />}
        </section>
      )}
    </div>
  );
}
