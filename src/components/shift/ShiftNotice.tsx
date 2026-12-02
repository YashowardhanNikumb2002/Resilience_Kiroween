import Link from "next/link";
import { SHIFT_LABELS } from "@/content/shift-labels";
/**
 * The shift screen's own notice (review on #81): the page did not load, or the person is in no
 * care circle. It says what happened and what to do next, and nothing about why (E-3).
 */
export function ShiftNotice({
  kind,
  heading = "h1",
}: {
  kind: "error" | "not_member";
  /** "h2" when the notice sits inside Today, whose h1 is "Today". */
  heading?: "h1" | "h2";
}) {
  const error = kind === "error";
  const Heading = heading;
  return (
    <section
      role={error ? "alert" : undefined}
      className="card-surface flex flex-col gap-2"
    >
      <Heading className="text-[1.75rem] font-bold leading-tight text-primary">
        {error ? SHIFT_LABELS.errorTitle : SHIFT_LABELS.notMemberTitle}
      </Heading>
      <p>{error ? SHIFT_LABELS.errorBody : SHIFT_LABELS.notMemberBody}</p>
      {error && (
        <Link
          href="/today"
          className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
        >
          {SHIFT_LABELS.tryAgain}
        </Link>
      )}
    </section>
  );
}
