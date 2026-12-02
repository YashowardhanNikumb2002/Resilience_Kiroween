import { STANDARD_TEXTS } from "@/content/standard-texts";
import { TASK_LABELS } from "@/content/task-labels";
import type { CareContact } from "@/lib/today-plan-types";
/**
 * Shown when a caregiver is unsure about a dose (R4.13, S-4). It gives the approved line and
 * the care contacts from the profile. It never says what to do about the dose. With no care
 * contact recorded, only the line shows.
 */
export function MedicationUncertaintyNotice({
  contacts,
}: {
  contacts: CareContact[];
}) {
  return (
    <div
      role="status"
      className="flex flex-col gap-2 rounded-2xl border-2 border-primary/40 bg-primary/10 p-4"
    >
      <p className="font-semibold">
        {STANDARD_TEXTS.medicationUncertainty.text}
      </p>
      {contacts.length > 0 ? (
        <div>
          <p className="font-medium">{TASK_LABELS.medContactsTitle}</p>
          <ul className="list-disc pl-5">
            {contacts.map((c, i) => (
              <li key={i}>
                {c.title}
                {c.details ? `: ${c.details}` : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
