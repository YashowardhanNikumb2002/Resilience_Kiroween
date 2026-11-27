/**
 * Task 1.6: profile and care instructions.
 *
 * Done when (database part): a helper sees only the helper-visible fields, and nothing but the
 * owner's save_clinician_instruction() can write care instructions. The code-path part is
 * scripts/care-instructions-guard.test.mjs. This file also shows task 1.3's done-when on a real
 * profile field: an edit keeps the previous value readable with editor and time.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  createHarness,
  seedCircle,
  serviceClient,
  type Harness,
  type Persona,
  type SeededCircle,
} from "./harness";

let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
const SENTINEL = "ZQXSENTINEL";
const ids: Record<string, string> = {};

const rpc = (persona: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[persona].client.rpc(fn, args);

async function must(
  persona: Persona,
  fn: string,
  args: Record<string, unknown>,
) {
  const { data, error } = await rpc(persona, fn, args);
  if (error)
    throw new Error(`${fn} as ${persona}: ${error.message} (${error.hint})`);
  return data;
}

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  const c = circle.circleId;
  ids.person = await must("owner", "save_person_profile", {
    p_circle_id: c,
    p_preferred_name: "Hal",
    p_expected_version: null,
  });
  const field = (group: string, key: string, value: string) =>
    must("owner", "save_profile_field", {
      p_circle_id: c,
      p_group: group,
      p_field_key: key,
      p_value_text: value,
      p_expected_version: null,
    });
  ids.matters = await field(
    "identity_connection",
    "what_matters_to_me",
    "Likes to be called Hal.",
  );
  ids.hearing = await field(
    "daily_support",
    "hearing",
    "Wears a hearing aid in the left ear.",
  );
  ids.distress = await field(
    "known_context",
    "past_distress",
    `Loud rooms. ${SENTINEL}`,
  );
  ids.hidden = await field(
    "strengths_goals",
    "private_goal",
    "Owner chose to hide this one.",
  );
  await must("owner", "set_profile_field_sharing", {
    p_field_id: ids.hidden,
    p_helper_visible: false,
    p_usable_for_guidance: false,
    p_expected_version: 1,
  });
  // A draft from the intake (task 2.4 will write these). Marked visible, but not yet confirmed.
  const { rows } = await db.query(
    `insert into public.profile_fields (person_id, circle_id, "group", field_key, value_text,
       helper_visible, review_status, created_by, source_type)
     values ($1, $2, 'daily_support', 'intake_meals', 'Draft answer', true, 'draft_from_intake', $3, 'caregiver')
     returning id`,
    [ids.person, c, h.people.owner.userId],
  );
  ids.draft = rows[0].id;
  ids.appointment = await must("owner", "save_clinician_instruction", {
    p_circle_id: c,
    p_instruction_id: null,
    p_kind: "appointment",
    p_title: "Memory clinic",
    p_details: `Every third Tuesday. ${SENTINEL}`,
    p_recommended_by: "Dr. Patel's office (fictional)",
    p_recommended_on: "2026-11-01",
    p_expected_version: null,
  });
}, 30_000);

afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

async function fieldKeys(persona: Persona) {
  const { data, error } = await h.people[persona].client
    .from("profile_fields")
    .select("field_key");
  expect(error).toBeNull();
  return (data ?? []).map((r) => r.field_key).sort();
}

describe("who sees the profile (done-when)", () => {
  it("a helper sees only fields that are helper-visible and confirmed", async () => {
    expect(await fieldKeys("professionalHelper")).toEqual([
      "hearing",
      "what_matters_to_me",
    ]);
  });

  it("the owner and family caregivers see every field, drafts included", async () => {
    const all = [
      "hearing",
      "intake_meals",
      "past_distress",
      "private_goal",
      "what_matters_to_me",
    ];
    expect(await fieldKeys("owner")).toEqual(all);
    expect(await fieldKeys("familyCaregiver")).toEqual(all);
  });

  it("outsiders and removed members see no profile, field or instruction", async () => {
    for (const persona of ["nonMember", "removedMember"] as Persona[]) {
      for (const table of [
        "person_profiles",
        "profile_fields",
        "clinician_instructions",
      ]) {
        const { data } = await h.people[persona].client
          .from(table)
          .select("id");
        expect(data, `${persona} ${table}`).toHaveLength(0);
      }
    }
  });

  it("everyone in the circle sees the preferred name and the care instructions", async () => {
    for (const persona of [
      "owner",
      "familyCaregiver",
      "professionalHelper",
    ] as Persona[]) {
      const p = await h.people[persona].client
        .from("person_profiles")
        .select("preferred_name");
      expect(p.data).toEqual([{ preferred_name: "Hal" }]);
      const i = await h.people[persona].client
        .from("clinician_instructions")
        .select("title, source_note");
      expect(i.data).toEqual([
        {
          title: "Memory clinic",
          source_note: "Entered from clinician or care team",
        },
      ]);
    }
  });

  it("new 'Known context' fields start hidden from helpers, and guidance may not use any field yet", async () => {
    const { rows } = await db.query(
      "select field_key, helper_visible, usable_for_guidance from public.profile_fields where id = any($1) order by field_key",
      [[ids.matters, ids.distress]],
    );
    expect(rows).toEqual([
      {
        field_key: "past_distress",
        helper_visible: false,
        usable_for_guidance: false,
      },
      {
        field_key: "what_matters_to_me",
        helper_visible: true,
        usable_for_guidance: false,
      },
    ]);
  });
});

describe("editing and history (R3.3, task 1.3 done-when on a profile field)", () => {
  it("a field a family caregiver moves into 'Known context' is hidden from helpers again (review on #24)", async () => {
    const id = await must("owner", "save_profile_field", {
      p_circle_id: circle.circleId,
      p_group: "daily_support",
      p_field_key: "moved_field",
      p_value_text: "Fictional.",
      p_expected_version: null,
    });
    const before = await db.query(
      "select helper_visible from public.profile_fields where id = $1",
      [id],
    );
    expect(before.rows[0].helper_visible).toBe(true);
    await must("familyCaregiver", "save_profile_field", {
      p_circle_id: circle.circleId,
      p_group: "known_context",
      p_field_key: "moved_field",
      p_value_text: "Fictional.",
      p_expected_version: 1,
    });
    const after = await db.query(
      "select helper_visible from public.profile_fields where id = $1",
      [id],
    );
    expect(after.rows[0].helper_visible).toBe(false);
    const seen = await h.people.professionalHelper.client
      .from("profile_fields")
      .select("id")
      .eq("id", id);
    expect(seen.data).toEqual([]);
  });
  it("a family caregiver's edit keeps the previous value readable with editor and time", async () => {
    await must("familyCaregiver", "save_profile_field", {
      p_circle_id: circle.circleId,
      p_group: "daily_support",
      p_field_key: "hearing",
      p_value_text: "Wears hearing aids in both ears.",
      p_expected_version: 1,
    });
    const { data, error } = await h.people.owner.client
      .from("record_versions")
      .select("version, data, changed_by, changed_at")
      .eq("table_name", "profile_fields")
      .eq("record_id", ids.hearing);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0]).toMatchObject({
      version: 1,
      changed_by: h.people.familyCaregiver.userId,
      data: { value_text: "Wears a hearing aid in the left ear." },
    });
    expect(data![0].changed_at).toBeTruthy();
  });

  it("an edit based on an old version is refused", async () => {
    const { error } = await rpc("owner", "save_profile_field", {
      p_circle_id: circle.circleId,
      p_group: "daily_support",
      p_field_key: "hearing",
      p_value_text: "Overwrite",
      p_expected_version: 1,
    });
    expect(error?.hint).toBe("version_conflict");
  });

  it("helpers do not read profile history", async () => {
    const { data } = await h.people.professionalHelper.client
      .from("record_versions")
      .select("id")
      .eq("table_name", "profile_fields");
    expect(data).toHaveLength(0);
  });
});

describe("who may change what (matrix 1.6)", () => {
  it("helpers and outsiders cannot edit the profile", async () => {
    for (const persona of [
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      const { error } = await rpc(persona, "save_profile_field", {
        p_circle_id: circle.circleId,
        p_group: "identity_connection",
        p_field_key: "what_matters_to_me",
        p_value_text: "changed",
        p_expected_version: 1,
      });
      expect(error?.message, persona).toBe("You don't have access.");
    }
  });

  it("only the owner decides sharing", async () => {
    const { error } = await rpc(
      "familyCaregiver",
      "set_profile_field_sharing",
      {
        p_field_id: ids.distress,
        p_helper_visible: true,
        p_usable_for_guidance: true,
        p_expected_version: 1,
      },
    );
    expect(error?.message).toBe("You don't have access.");
  });
});

describe("care instructions are protected (R3.5, S-10, done-when)", () => {
  it("only the owner can save one, and it records who confirmed it and the clinician source", async () => {
    for (const persona of [
      "familyCaregiver",
      "professionalHelper",
      "nonMember",
    ] as Persona[]) {
      const { error } = await rpc(persona, "save_clinician_instruction", {
        p_circle_id: circle.circleId,
        p_instruction_id: null,
        p_kind: "dietary",
        p_title: "Soft foods",
        p_details: "x",
        p_recommended_by: "Dr. Patel's office (fictional)",
        p_recommended_on: "2026-11-01",
        p_expected_version: null,
      });
      expect(error?.message, persona).toBe("You don't have access.");
    }
    const { rows } = await db.query(
      "select confirmed_by, confirmed_at is not null as confirmed, source_type, created_by, recommended_by, to_char(recommended_on, 'YYYY-MM-DD') as recommended_on from public.clinician_instructions where id = $1",
      [ids.appointment],
    );
    expect(rows[0]).toEqual({
      confirmed_by: h.people.owner.userId,
      confirmed: true,
      source_type: "clinician_summary",
      created_by: h.people.owner.userId,
      recommended_by: "Dr. Patel's office (fictional)",
      recommended_on: "2026-11-01",
    });
  });
  it("every care instruction says who recommended it and when (product-safety, R13.4)", async () => {
    const base = {
      p_circle_id: circle.circleId,
      p_instruction_id: null,
      p_kind: "dietary",
      p_title: "Soft foods",
      p_details: "x",
      p_expected_version: null,
    };
    for (const [by, on] of [
      [null, "2026-11-01"],
      ["   ", "2026-11-01"],
      ["Dr. Patel's office (fictional)", null],
    ]) {
      const { error } = await rpc("owner", "save_clinician_instruction", {
        ...base,
        p_recommended_by: by,
        p_recommended_on: on,
      });
      expect(error?.hint, `${by} ${on}`).toBe("recommender_missing");
    }
    const future = await rpc("owner", "save_clinician_instruction", {
      ...base,
      p_recommended_by: "Dr. Patel's office (fictional)",
      p_recommended_on: "2099-01-01",
    });
    expect(future.error?.hint).toBe("recommended_on_future");
  });

  it("nobody can write the table directly, not even the owner", async () => {
    const owner = h.people.owner.client;
    const ins = await owner.from("clinician_instructions").insert({
      circle_id: circle.circleId,
      kind: "dietary",
      title: "x",
      details: "x",
    });
    expect(ins.error?.code).toBe("42501");
    const upd = await owner
      .from("clinician_instructions")
      .update({ title: "y" })
      .eq("id", ids.appointment);
    expect(upd.error?.code).toBe("42501");
  });

  it("the medication schedule reference cannot be entered from the app in P0", async () => {
    const { error } = await rpc("owner", "save_clinician_instruction", {
      p_circle_id: circle.circleId,
      p_instruction_id: null,
      p_kind: "medication_schedule_reference",
      p_title: "Morning",
      p_details: "x",
      p_recommended_by: "Dr. Patel's office (fictional)",
      p_recommended_on: "2026-11-01",
      p_expected_version: null,
    });
    expect(error?.hint).toBe("medication_entry_off");
  });

  it("the trusted-source flag does not outlive the instruction insert", async () => {
    await db.query("begin");
    try {
      await db.query("grant insert on public.consents to authenticated");
      await db.query(
        "create policy tmp_i on public.consents for insert to authenticated with check (true)",
      );
      await db.query("select set_config('role', 'authenticated', true)");
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: h.people.owner.userId, role: "authenticated" }),
      ]);
      await db.query(
        "select public.save_clinician_instruction($1, null, 'care_contact', 'Clinic phone', 'Call the front desk', 'Clinic front desk', '2026-11-01', null)",
        [circle.circleId],
      );
      await expect(
        db.query(
          `insert into public.consents (circle_id, given_by, source_type, decision_maker_type, assent_status,
             consent_date, purpose_care_coordination, purpose_personalized_guidance, revoked_at)
           values ($1, $2, 'clinician_summary', 'person', 'given', current_date, true, true, now())`,
          [circle.circleId, h.people.owner.userId],
        ),
      ).rejects.toThrow(/can only be set by the system/);
    } finally {
      await db.query("rollback");
    }
  });
});

describe("audit (R2.8, P-4)", () => {
  it("profile and instruction edits are audited with keys only, never the text", async () => {
    const { rows } = await db.query(
      "select action, metadata from public.audit_log where circle_id = $1 and action in ('profile_edited', 'clinician_instruction_edited')",
      [circle.circleId],
    );
    expect(rows.some((r) => r.action === "clinician_instruction_edited")).toBe(
      true,
    );
    expect(rows.some((r) => r.metadata.field_key === "past_distress")).toBe(
      true,
    );
    const all = JSON.stringify(rows);
    expect(all).not.toContain(SENTINEL);
    expect(all).not.toContain("Hal");
    expect(all).not.toContain("hearing aid");
  });

  it("the service role can still seed a medication reference (seed path)", async () => {
    const { error } = await serviceClient(h.stack)
      .from("clinician_instructions")
      .insert({
        circle_id: circle.circleId,
        kind: "medication_schedule_reference",
        title: "Fictional morning reference",
        details: "As written by the care team.",
        recommended_by: "Dr. Patel's office (fictional)",
        recommended_on: "2026-11-01",
        confirmed_by: h.people.owner.userId,
        confirmed_at: new Date().toISOString(),
        created_by: h.people.owner.userId,
        source_type: "seed",
      });
    expect(error).toBeNull();
    // Even the seed path must say who recommended it.
    const unlabeled = await serviceClient(h.stack)
      .from("clinician_instructions")
      .insert({
        circle_id: circle.circleId,
        kind: "medication_schedule_reference",
        title: "Unlabeled reference",
        details: "x",
        confirmed_by: h.people.owner.userId,
        confirmed_at: new Date().toISOString(),
        created_by: h.people.owner.userId,
        source_type: "seed",
      });
    expect(unlabeled.error?.code).toBe("23502");
  });
});
