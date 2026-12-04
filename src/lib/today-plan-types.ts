/**
 * Shapes the Today and Tasks screens share between server and client code (task 2.3). Types only,
 * so a Client Component can use them without importing from src/server (the type-import point in
 * the review on #113). The reads that fill them are in src/server/today-plan.ts.
 */
export type PlanTask = {
  id: string;
  name: string;
  timeGroup: "morning" | "afternoon" | "evening" | "named_shift";
  shiftLabel: string | null;
  dueTime: string | null;
  isMedication: boolean;
  /** Extra details for everyone in the care circle (helpers too). Null when empty. */
  details: string | null;
  /** Set when the task came from a confirmed item the care team recommended (R13.4, R13.6). */
  recommendedBy: { by: string; on: string } | null;
};
export type PlanEntry = {
  id: string;
  clientId: string;
  taskDefinitionId: string;
  status: string;
  supportLevel: string | null;
  medEntryType: string | null;
  medicationConcern: boolean;
  /** Null for a concern saved before the kind was stored; the screen reads it as "unsure". */
  medicationConcernKind: string | null;
  notDoneChoices: string[];
  contextNote: string | null;
  version: number;
};
export type CareContact = { title: string; details: string | null };
export type DayPlan = {
  circleId: string;
  /** The signed-in person, so a draft on this device is kept for that person only. */
  userId: string;
  date: string;
  tasks: PlanTask[];
  entries: PlanEntry[];
  contacts: CareContact[];
};
