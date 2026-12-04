import type { IntakeSectionKey } from "@/content/intake-labels";
import type { Category, TimeGroup } from "@/lib/routine-input";

/**
 * Shapes the intake screens share between server and client code (task 2.4, R15). Types only, so a
 * Client Component can use them without importing from src/server (review on #113). The reads
 * that fill them are in src/server/intake.ts.
 */
export type IntakeStatus =
  "not_started" | "in_progress" | "submitted" | "reviewed";
export type IntakeForm = {
  section: IntakeSectionKey;
  status: IntakeStatus;
  version: number | null;
  answers: Record<string, unknown>;
};
export type DraftField = {
  id: string;
  group: string;
  fieldKey: string;
  value: string;
};
export type DraftTask = {
  id: string;
  name: string;
  timeGroup: TimeGroup;
  shiftLabel: string | null;
  dueTime: string | null;
  isMedicationRelated: boolean;
  category: Category;
  details: string | null;
};
export type DraftRoutine = {
  templateId: string;
  version: number;
  name: string;
  isActive: boolean;
  tasks: DraftTask[];
};
export type AvailabilitySlot = { days: string[]; from: string; to: string };
