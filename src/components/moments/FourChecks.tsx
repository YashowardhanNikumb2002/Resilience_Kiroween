"use client";
import { FOUR_CHECK_ITEMS, MOMENT_LABELS } from "@/content/moment-labels";
import { LABELS, STANDARD_TEXTS } from "@/content/standard-texts";
/**
 * `fourChecksHeading` (R6.9, OD-21): our own four areas, with their items and "Something else". They
 * are prompts, never a cause (R6.7), and the clinician line always shows with them. `checked` maps
 * "area:item_key" to an optional note.
 */
export type Checked = Record<string, string>;
const AREAS = ["body", "needs", "surroundings", "approach"] as const;
export function FourChecks({
  checked,
  onChange,
  disabled,
}: {
  checked: Checked;
  onChange: (next: Checked) => void;
  disabled?: boolean;
}) {
  const toggle = (id: string) => {
    const next = { ...checked };
    if (id in next) delete next[id];
    else next[id] = "";
    onChange(next);
  };
  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="text-lg font-bold text-primary">
        {STANDARD_TEXTS.fourChecksHeading.text}
      </legend>
      <p className="text-sm">{STANDARD_TEXTS.fourChecksHelper.text}</p>
      <p className="rounded-2xl border border-accent/40 bg-accentbg p-3 text-sm font-semibold text-accent">
        {STANDARD_TEXTS.fourChecksClinicianStep.text}
      </p>
      {AREAS.map((area) => {
        const otherId = `${area}:other`;
        return (
          <div key={area} className="flex flex-col gap-1">
            <p className="font-semibold">{LABELS.causeCheckArea[area]}</p>
            {[
              ...FOUR_CHECK_ITEMS[area],
              { key: "other", label: MOMENT_LABELS.somethingElse },
            ].map((item) => {
              const id = `${area}:${item.key}`;
              return (
                <label
                  key={id}
                  className="flex min-h-11 cursor-pointer items-center gap-3"
                >
                  <input
                    type="checkbox"
                    checked={id in checked}
                    onChange={() => toggle(id)}
                    className="size-5 shrink-0"
                  />
                  <span>{item.label}</span>
                </label>
              );
            })}
            {otherId in checked && (
              <label className="flex flex-col gap-1 pl-8">
                <span className="text-sm">
                  {MOMENT_LABELS.somethingElseNote}
                </span>
                <input
                  type="text"
                  maxLength={500}
                  value={checked[otherId]}
                  onChange={(e) =>
                    onChange({ ...checked, [otherId]: e.target.value })
                  }
                  className="min-h-11 rounded-lg border border-border bg-surface px-3"
                />
              </label>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}
/** The saved list for save_abc_observation(): [{area, item_key, note}]. */
export function toCauseChecks(checked: Checked) {
  return Object.entries(checked).map(([id, note]) => {
    const [area, item_key] = id.split(":");
    return { area, item_key, note: note.trim() ? note.trim() : null };
  });
}
export function fromCauseChecks(
  list: { area: string; item_key: string; note: string | null }[],
): Checked {
  return Object.fromEntries(
    list.map((c) => [`${c.area}:${c.item_key}`, c.note ?? ""]),
  );
}
