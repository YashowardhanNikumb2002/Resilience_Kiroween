import Link from "next/link";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { Icon } from "@/components/icons";
import { BackLink } from "@/components/shell/BackLink";
import {
  ESSENTIAL_SECTIONS,
  INTAKE_LABELS as L,
  INTAKE_SECTIONS,
  INTAKE_SECTION_KEYS,
} from "@/content/intake-labels";
import { OWNER_LABELS } from "@/content/owner-labels";
import { loadIntakeForms } from "@/server/intake";
import { loadMyCircle } from "@/server/my-circle";
// Always read fresh: a saved section must show at once.
export const dynamic = "force-dynamic";
const row =
  "card-surface flex min-h-14 items-center justify-between gap-3 font-semibold text-ink transition duration-200 hover:-translate-y-0.5";
// The intake (task 2.4, R15). Owner and family caregivers. Hiding this page from a helper is a
// convenience: the database lets only those two roles read or write the answers.
export default async function IntakePage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const { welcome } = await searchParams;
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  const canUse = me.role === "owner" || me.role === "family_caregiver";
  if (!canUse) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink href="/more" label={OWNER_LABELS.backToMore} />
        <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
          {L.lockedHeading}
        </h1>
        <p className="card-surface">{L.noAccess}</p>
        <Link href="/more/availability" className={row}>
          {L.availabilityLink}
        </Link>
      </div>
    );
  }
  const loaded = await loadIntakeForms(me.supabase, me.circleId);
  if (loaded.status !== "ok") return <OwnerNotice kind="error" />;
  const forms = loaded.forms;
  const canSend = INTAKE_SECTION_KEYS.some(
    (k) => forms[k].status === "in_progress",
  );
  const sectionLink = (key: (typeof INTAKE_SECTION_KEYS)[number]) => {
    const def = INTAKE_SECTIONS[key];
    const status = forms[key].status;
    return (
      <li key={key}>
        <Link href={`/more/intake/${key}`} className={row}>
          <span>{def.title}</span>
          <span className="flex items-center gap-1 text-base font-medium text-muted">
            <Icon
              name={
                status === "submitted" || status === "reviewed"
                  ? "check"
                  : "info"
              }
              className="shrink-0"
            />
            {L.status[status]}
          </span>
        </Link>
      </li>
    );
  };
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/more" label={OWNER_LABELS.backToMore} />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {L.heading}
      </h1>
      {welcome === "1" ? (
        <section
          className="card-surface flex flex-col gap-1"
          aria-labelledby="welcome-h"
        >
          <h2 id="welcome-h" className="text-lg font-bold">
            {L.welcomeTitle}
          </h2>
          <p>{L.welcomeBody}</p>
        </section>
      ) : null}
      <p>{L.intro}</p>
      <section className="flex flex-col gap-2" aria-labelledby="essentials-h">
        <h2 id="essentials-h" className="text-2xl font-bold text-primary">
          {L.essentialsHeading}
        </h2>
        <p>{L.essentialsHelp}</p>
        <ul className="flex flex-col gap-2">
          {ESSENTIAL_SECTIONS.map(sectionLink)}
        </ul>
      </section>
      <section className="flex flex-col gap-2" aria-labelledby="later-h">
        <h2 id="later-h" className="text-2xl font-bold text-primary">
          {L.laterHeading}
        </h2>
        <p>{L.laterHelp}</p>
        <ul className="flex flex-col gap-2">
          {INTAKE_SECTION_KEYS.filter(
            (k) => !ESSENTIAL_SECTIONS.includes(k),
          ).map(sectionLink)}
        </ul>
      </section>
      <section className="card-surface flex flex-col gap-3">
        <p>{L.checkLinkHelp}</p>
        {canSend ? null : <p className="text-muted">{L.nothingToSend}</p>}
        <Link
          href="/more/intake/check"
          className="btn-primary inline-flex min-h-11 items-center justify-center self-start px-5 font-semibold"
        >
          {L.checkLink}
        </Link>
      </section>
      {me.role === "owner" ? (
        <Link href="/more/intake/review" className={row}>
          {L.reviewLink}
        </Link>
      ) : null}
    </div>
  );
}
