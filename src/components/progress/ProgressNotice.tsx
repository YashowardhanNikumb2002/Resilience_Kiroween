import Link from "next/link";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";

/** The screen could not show progress: no access, not in a circle, or a load error (E-3). */
export function ProgressNotice({
  kind,
}: {
  kind: "no_access" | "not_member" | "error";
}) {
  const [title, body] =
    kind === "no_access"
      ? [L.noAccessTitle, L.noAccessBody]
      : kind === "not_member"
        ? [L.notMemberTitle, L.notMemberBody]
        : [L.errorTitle, L.errorBody];
  return (
    <section
      role={kind === "error" ? "alert" : undefined}
      className="card-surface flex flex-col gap-2"
    >
      <h1 className="text-[1.75rem] font-bold leading-tight text-primary">
        {title}
      </h1>
      <p>{body}</p>
      {kind === "error" && (
        <Link
          href="/progress"
          className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
        >
          {L.tryAgain}
        </Link>
      )}
    </section>
  );
}
