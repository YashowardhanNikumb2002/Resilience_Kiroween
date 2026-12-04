import {
  ESSENTIAL_SECTIONS,
  type IntakeSectionKey,
} from "@/content/intake-labels";

type FormState = { status: string; answers: Record<string, unknown> };

const filled = (v: unknown): boolean =>
  typeof v === "string" && v.trim() !== "";

/**
 * Whether a step 1 section is ready to save. A section is ready when it was sent before, when
 * "Nothing to add here" is ticked, or when it has at least one answer. "Who the person is" needs
 * the preferred name, because the first save makes the profile from it.
 */
function isReady(key: IntakeSectionKey, form: FormState): boolean {
  if (form.status === "submitted" || form.status === "reviewed") return true;
  const a = form.answers;
  if (key === "identity_connection") return filled(a.preferred_name);
  if (a.nothing_to_add === true) return true;
  const fields =
    typeof a.fields === "object" && a.fields !== null ? a.fields : {};
  if (Object.values(fields).some(filled)) return true;
  if (filled(a.other) || filled(a.notes)) return true;
  if (Array.isArray(a.situations) && a.situations.length > 0) return true;
  if (
    Array.isArray(a.routine) &&
    a.routine.some((t) => typeof t === "object" && t !== null && filled(t.name))
  )
    return true;
  return false;
}

/**
 * The step 1 sections the owner still has to fill in before "Save to the profile" (option B,
 * review on #113). The owner saves step 1 in one go, so once the owner has saved, step 1 is sent
 * and Today is open: no link to Today can loop back to the intake.
 */
export function essentialsMissing(
  forms: Record<IntakeSectionKey, FormState>,
): IntakeSectionKey[] {
  return ESSENTIAL_SECTIONS.filter((k) => !isReady(k, forms[k]));
}

const sent = (form: FormState) =>
  form.status === "submitted" || form.status === "reviewed";

/** Step 1 is sent: all four of its sections are submitted or reviewed. */
export function stepOneSent(
  forms: Record<IntakeSectionKey, FormState>,
): boolean {
  return ESSENTIAL_SECTIONS.every((k) => sent(forms[k]));
}

/**
 * A step 1 section is closed in the intake once step 1 is sent (task 2.9): the section page sends
 * the owner back to the intake list, and the summary shows no Edit link. Its details are changed
 * on the profile screen after that. Step 2 sections are never closed. The database refuses the
 * save too (step1_closed).
 */
export function stepOneSectionClosed(
  forms: Record<IntakeSectionKey, FormState>,
  section: IntakeSectionKey,
): boolean {
  return ESSENTIAL_SECTIONS.includes(section) && stepOneSent(forms);
}

/**
 * A step 2 (Later) section stays closed until step 1 is sent (R15.11, Yash 2026-12-02): the hub
 * lists only the Essentials, and the section page sends a Later section back to the hub.
 */
export function laterSectionWaiting(
  forms: Record<IntakeSectionKey, FormState>,
  section: IntakeSectionKey,
): boolean {
  return !ESSENTIAL_SECTIONS.includes(section) && !stepOneSent(forms);
}
