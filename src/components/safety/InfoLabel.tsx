import { Icon } from "@/components/icons";
import { LABELS, type InformationLabel } from "@/content/standard-texts";

const styles: Record<InformationLabel, string> = {
  recorded: "border-primary/30 bg-primary/10 text-ink",
  pattern_noticed: "border-primary bg-primary/15 text-primary",
  suggestion: "border-accent/40 bg-accentbg text-accent",
};

/**
 * Shows which kind of information an item is: Recorded, Pattern noticed or Suggestion (S-5).
 * `kind` is required so a data card cannot leave it out. The word and the icon both show the
 * kind, so color is never the only signal.
 */
export function InfoLabel({ kind }: { kind: InformationLabel }) {
  return (
    <span
      className={`inline-flex min-h-7 items-center gap-1.5 rounded-full border px-3 py-0.5 text-base font-medium shadow-sm ${styles[kind]}`}
    >
      <Icon name={kind} className="shrink-0" />
      {LABELS.informationLabel[kind]}
    </span>
  );
}
