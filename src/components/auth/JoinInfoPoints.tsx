import { InfoPoint } from "@/components/help/InfoPoint";
import {
  CARE_CIRCLE_INFO,
  INVITE_LINK_INFO,
  JOIN_INFO_LABELS,
  WHAT_YOU_WRITE_INFO,
  YOUR_ROLE_INFO,
} from "@/content/ui-labels";

/**
 * The four info points on the join screen (task 1.11, R2.10): care circle, your role, what you
 * write and the invite link. They show in both states of the invite page, signed out and signed
 * in. The screen does not know the invite's role (invite_is_open() answers only true or false),
 * so "Your role" explains roles in general. Each opens on tap, or on Enter or Space (R17.5), and
 * the words come from src/content/ui-labels.ts.
 */
const ROWS = [
  {
    topic: "careCircle",
    label: JOIN_INFO_LABELS.careCircle,
    text: CARE_CIRCLE_INFO,
  },
  { topic: "yourRole", label: JOIN_INFO_LABELS.yourRole, text: YOUR_ROLE_INFO },
  {
    topic: "whatYouWrite",
    label: JOIN_INFO_LABELS.whatYouWrite,
    text: WHAT_YOU_WRITE_INFO,
  },
  {
    topic: "inviteLink",
    label: JOIN_INFO_LABELS.inviteLink,
    text: INVITE_LINK_INFO,
  },
] as const;

export function JoinInfoPoints() {
  return (
    <section aria-labelledby="join-info-heading" className="flex flex-col">
      <h2 id="join-info-heading" className="text-lg font-bold text-primary">
        {JOIN_INFO_LABELS.heading}
      </h2>
      <ul className="flex flex-col">
        {ROWS.map((row) => (
          <li
            key={row.topic}
            className="flex flex-wrap items-start justify-between gap-x-2 border-b border-border last:border-b-0"
          >
            <span className="flex min-h-11 items-center font-medium">
              {row.label}
            </span>
            <InfoPoint topic={row.topic} variant="compact">
              <p className="text-base">{row.text}</p>
            </InfoPoint>
          </li>
        ))}
      </ul>
    </section>
  );
}
