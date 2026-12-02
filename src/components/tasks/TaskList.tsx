"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { STANDARD_TEXTS } from "@/content/standard-texts";
import { TASK_LABELS } from "@/content/task-labels";
import type { DayPlan, PlanTask } from "@/lib/today-plan-types";
import { TaskCard } from "./TaskCard";
import { TaskEntrySheet } from "./TaskEntrySheet";
const GROUP_ORDER: PlanTask["timeGroup"][] = [
  "morning",
  "afternoon",
  "evening",
  "named_shift",
];
/** Today's plan grouped Morning, Afternoon, Evening and shift (R4.1, R4.2). */
export function TaskList({ plan }: { plan: DayPlan }) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(null);
  const entryByTask = new Map(plan.entries.map((e) => [e.taskDefinitionId, e]));
  const open = plan.tasks.find((t) => t.id === openId);
  // A named shift gets one section for each shift label.
  const sections: { title: string; tasks: PlanTask[] }[] = [];
  for (const group of GROUP_ORDER) {
    const inGroup = plan.tasks.filter((t) => t.timeGroup === group);
    if (group !== "named_shift") {
      if (inGroup.length > 0)
        sections.push({ title: TASK_LABELS.groups[group], tasks: inGroup });
      continue;
    }
    for (const label of new Set(inGroup.map((t) => t.shiftLabel))) {
      sections.push({
        title: label ?? TASK_LABELS.groups.named_shift,
        tasks: inGroup.filter((t) => t.shiftLabel === label),
      });
    }
  }
  if (plan.tasks.length === 0)
    return <p className="card-surface">{TASK_LABELS.planEmpty}</p>;
  return (
    <div className="flex flex-col gap-6">
      {sections.map((sec) => (
        <section
          key={sec.title}
          aria-label={sec.title}
          className="flex flex-col gap-3"
        >
          <h2 className="text-2xl font-bold">{sec.title}</h2>
          {sec.tasks.map((t) => (
            <TaskCard
              key={t.id}
              task={t}
              entry={entryByTask.get(t.id)}
              onOpen={() => setOpenId(t.id)}
            />
          ))}
        </section>
      ))}
      <p className="text-muted">{STANDARD_TEXTS.fewerTasksLine.text}</p>
      {open ? (
        <TaskEntrySheet
          // A new key resets the sheet for another task.
          key={open.id}
          task={open}
          entry={entryByTask.get(open.id)}
          circleId={plan.circleId}
          userId={plan.userId}
          date={plan.date}
          contacts={plan.contacts}
          onClose={() => setOpenId(null)}
          onSaved={() => router.refresh()}
        />
      ) : null}
    </div>
  );
}
