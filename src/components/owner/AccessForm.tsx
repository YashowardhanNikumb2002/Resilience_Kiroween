"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ACCESS_LABELS as L } from "@/content/owner-labels";
import { Button } from "@/components/ui/button";
import { useOwnerPost } from "./useOwnerPost";

type Part = "task_summary" | "good_moments" | "incident_details";

function Toggle({
  id,
  checked,
  label,
  help,
  onChange,
}: {
  id: string;
  checked: boolean;
  label: string;
  help: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex min-h-11 items-center gap-3">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="size-5 shrink-0"
        />
        <span className="font-medium">{label}</span>
      </label>
      <p className="text-base text-muted pl-8">{help}</p>
    </div>
  );
}

/**
 * Owner's access settings form for one member (R20, task 1.14).
 * Sends PATCH-style JSON to /api/members/[id]/access and refreshes.
 */
export function AccessForm({
  membershipId,
  userId,
  canEditPlan,
  canSeeTrends,
  canSeeOtherShifts,
  canVerifyMedication,
  handoffSections,
}: {
  membershipId: string;
  userId: string;
  canEditPlan: boolean;
  canSeeTrends: boolean;
  canSeeOtherShifts: boolean;
  canVerifyMedication: boolean;
  handoffSections: Part[];
}) {
  const router = useRouter();
  const { post, busy, error } = useOwnerPost();
  const [note, setNote] = useState<string | null>(null);

  const [plan, setPlan] = useState(canEditPlan);
  const [trends, setTrends] = useState(canSeeTrends);
  const [otherShifts, setOtherShifts] = useState(canSeeOtherShifts);
  const [verifyMed, setVerifyMed] = useState(canVerifyMedication);
  const [taskSummary, setTaskSummary] = useState(
    handoffSections.includes("task_summary"),
  );
  const [goodMoments, setGoodMoments] = useState(
    handoffSections.includes("good_moments"),
  );
  const [incidentDetails, setIncidentDetails] = useState(
    handoffSections.includes("incident_details"),
  );

  async function save() {
    setNote(null);
    const sections: Part[] = [];
    if (taskSummary) sections.push("task_summary");
    if (goodMoments) sections.push("good_moments");
    if (incidentDetails) sections.push("incident_details");

    const changes: Record<string, unknown> = {
      can_edit_plan: plan,
      can_see_trends: trends,
      can_see_other_shifts: otherShifts,
      can_verify_medication: verifyMed,
      handoff_sections: sections,
    };

    if (
      await post(`/api/members/${membershipId}/access`, {
        user_id: userId,
        changes,
      })
    ) {
      setNote(L.saved);
      router.refresh();
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="flex flex-col gap-5"
    >
      {/* Plan editing */}
      <section
        className="card-surface flex flex-col gap-3"
        aria-labelledby="edit-plan-h"
      >
        <h2 id="edit-plan-h" className="text-lg font-bold text-primary">
          Plan
        </h2>
        <Toggle
          id="can-edit-plan"
          checked={plan}
          label={L.canEditPlan}
          help={L.canEditPlanHelp}
          onChange={setPlan}
        />
      </section>

      {/* Trends (OD-45) */}
      <section
        className="card-surface flex flex-col gap-3"
        aria-labelledby="trends-h"
      >
        <h2 id="trends-h" className="text-lg font-bold text-primary">
          Trends
        </h2>
        <Toggle
          id="can-see-trends"
          checked={trends}
          label={L.canSeeTrends}
          help={L.canSeeTrendsHelp}
          onChange={setTrends}
        />
      </section>

      {/* Shifts */}
      <section
        className="card-surface flex flex-col gap-3"
        aria-labelledby="shifts-h"
      >
        <h2 id="shifts-h" className="text-lg font-bold text-primary">
          Schedule
        </h2>
        <Toggle
          id="can-see-other-shifts"
          checked={otherShifts}
          label={L.canSeeOtherShifts}
          help={L.canSeeOtherShiftsHelp}
          onChange={setOtherShifts}
        />
      </section>

      {/* Medication */}
      <section
        className="card-surface flex flex-col gap-3"
        aria-labelledby="med-h"
      >
        <h2 id="med-h" className="text-lg font-bold text-primary">
          Medication
        </h2>
        <Toggle
          id="can-verify-medication"
          checked={verifyMed}
          label={L.canVerifyMedication}
          help={L.canVerifyMedicationHelp}
          onChange={setVerifyMed}
        />
      </section>

      {/* Handoff parts */}
      <section
        className="card-surface flex flex-col gap-3"
        aria-labelledby="handoff-parts-h"
      >
        <h2 id="handoff-parts-h" className="text-lg font-bold text-primary">
          {L.handoffPartsHeading}
        </h2>
        <p className="text-base">{L.handoffPartsHelp}</p>
        <Toggle
          id="handoff-task-summary"
          checked={taskSummary}
          label={L.taskSummary}
          help={L.taskSummaryHelp}
          onChange={setTaskSummary}
        />
        <Toggle
          id="handoff-good-moments"
          checked={goodMoments}
          label={L.goodMoments}
          help={L.goodMomentsHelp}
          onChange={setGoodMoments}
        />
        <Toggle
          id="handoff-incident-details"
          checked={incidentDetails}
          label={L.incidentDetails}
          help={L.incidentDetailsHelp}
          onChange={setIncidentDetails}
        />
      </section>

      <Button type="submit" disabled={busy} className="self-start">
        {busy ? L.saving : L.save}
      </Button>
      {note && (
        <p role="status" className="text-base">
          {note}
        </p>
      )}
      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
    </form>
  );
}
