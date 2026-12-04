"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MEMBER_LABELS } from "@/content/owner-labels";
import { LABELS } from "@/content/standard-texts";
import { RoleSelect } from "./RoleSelect";
import { useOwnerPost } from "./useOwnerPost";
import { Button } from "@/components/ui/button";

export type MemberRow = {
  id: string;
  name: string;
  role: "owner" | "family_caregiver" | "professional_helper";
  canVerifyMedication: boolean;
  joinedOn: string;
  isYou: boolean;
};
export type OpenInvite = {
  id: string;
  role: MemberRow["role"];
  expiresOn: string;
};

const ROLES = ["owner", "family_caregiver", "professional_helper"] as const;

function Member({ m }: { m: MemberRow }) {
  const router = useRouter();
  const { post, busy, error } = useOwnerPost();
  const [role, setRole] = useState(m.role);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function saveRole() {
    setNote(null);
    if (await post(`/api/members/${m.id}/role`, { role })) {
      setNote(MEMBER_LABELS.roleSaved);
      router.refresh();
    }
  }
  async function remove() {
    if (await post(`/api/members/${m.id}/remove`)) {
      setAsking(false);
      router.refresh();
    }
  }

  return (
    <li className="flex flex-col gap-3 card-surface">
      <div>
        <p className="font-medium">
          {m.name}
          {m.isYou && (
            <span className="font-normal text-muted">
              {" "}
              ({MEMBER_LABELS.you})
            </span>
          )}
        </p>
        <p className="text-base text-muted">
          {LABELS.role[m.role]}. {MEMBER_LABELS.joined} {m.joinedOn}.{" "}
          {MEMBER_LABELS.medicationYes}.
        </p>
      </div>
      {m.isYou ? (
        <p className="text-base text-muted">{MEMBER_LABELS.ownRoleLocked}</p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-48 flex-1 flex-col gap-1">
            <label htmlFor={`role-${m.id}`} className="text-base font-medium">
              {MEMBER_LABELS.roleSelectLabel}
            </label>
            <RoleSelect
              id={`role-${m.id}`}
              value={role}
              onChange={(e) => setRole(e.target.value as MemberRow["role"])}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {LABELS.role[r]}
                </option>
              ))}
            </RoleSelect>
          </div>
          <Button
            variant="outline"
            type="button"
            onClick={saveRole}
            disabled={busy || role === m.role}
          >
            {busy && !asking
              ? MEMBER_LABELS.savingRole
              : MEMBER_LABELS.saveRole}
          </Button>
          {!m.isYou && !asking && (
            <>
              <Button
                variant="outline"
                type="button"
                onClick={() => setAsking(true)}
              >
                {MEMBER_LABELS.removeButton}
              </Button>
              <Link
                href={`/more/members/${m.id}/access`}
                className="btn-primary inline-flex min-h-11 items-center justify-center px-5 font-semibold"
              >
                {MEMBER_LABELS.accessSettings}
              </Link>
            </>
          )}
        </div>
      )}
      {asking && (
        <div
          role="group"
          aria-label={MEMBER_LABELS.removeAsk}
          className="flex flex-col gap-2 rounded-2xl border border-primary/30 bg-primary/5 p-4"
        >
          <p className="font-medium">{MEMBER_LABELS.removeAsk}</p>
          <p className="text-base">{MEMBER_LABELS.removeExplain}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={remove} disabled={busy}>
              {busy ? MEMBER_LABELS.removing : MEMBER_LABELS.removeConfirm}
            </Button>
            <Button
              variant="outline"
              type="button"
              onClick={() => setAsking(false)}
            >
              {MEMBER_LABELS.removeCancel}
            </Button>
          </div>
        </div>
      )}
      <p role="status" className="text-base">
        {note}
      </p>
      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
    </li>
  );
}

function OpenInviteRow({ invite }: { invite: OpenInvite }) {
  const router = useRouter();
  const { post, busy, error } = useOwnerPost();
  async function cancel() {
    if (await post(`/api/members/invitations/${invite.id}/cancel`)) {
      router.refresh();
    }
  }
  return (
    <li className="flex flex-col gap-2 card-surface">
      <p>
        {MEMBER_LABELS.invitedAs} {LABELS.role[invite.role]}.{" "}
        {MEMBER_LABELS.expires} {invite.expiresOn}.
      </p>
      <Button
        variant="outline"
        type="button"
        onClick={cancel}
        disabled={busy}
        aria-label={`${MEMBER_LABELS.cancelInviteName}, ${LABELS.role[invite.role]}, ${MEMBER_LABELS.expires} ${invite.expiresOn}`}
        className="self-start"
      >
        {busy ? MEMBER_LABELS.cancelingInvite : MEMBER_LABELS.cancelInvite}
      </Button>
      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
    </li>
  );
}

/** Active members with role change and removal, and the open invite links (R2.4, R2.5). */
export function MemberList({
  members,
  openInvites,
}: {
  members: MemberRow[];
  openInvites: OpenInvite[];
}) {
  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold text-primary">
          {MEMBER_LABELS.membersHeading}
        </h2>
        {members.length === 0 ? (
          <p>{MEMBER_LABELS.noMembers}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {members.map((m) => (
              <Member key={m.id} m={m} />
            ))}
          </ul>
        )}
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-bold text-primary">
          {MEMBER_LABELS.openInvitesHeading}
        </h2>
        {openInvites.length === 0 ? (
          <p>{MEMBER_LABELS.noOpenInvites}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {openInvites.map((i) => (
              <OpenInviteRow key={i.id} invite={i} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
