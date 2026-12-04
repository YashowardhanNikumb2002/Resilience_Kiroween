/** Types shared by the handoff screen and its server loader (tasks 3.7 and 3.10). Types only. */
export type Person = { id: string; name: string };
export type DraftRef = { id: string; clientId: string; version: number };
export type CarryChoice = "add" | "dont_add";
/** What the caregiver writes and chooses in the OD-44 handoff (R5.5). */
export type SignoffValues = {
  note: string;
  /** By task_definition_id, for every unfinished task. */
  choices: Record<string, CarryChoice>;
};
/** One task of the shift, from handoff_summary() (R5.4). */
export type SummaryTask = {
  task_definition_id: string;
  task_name: string;
  is_medication_related: boolean;
  /** null: nobody recorded it this shift. */
  status: string | null;
  support_level: string | null;
  not_done_choices: string[] | null;
  recorded_by: string | null;
  recorded_at: string | null;
  unfinished: boolean;
  default_choice: CarryChoice | null;
};
/** The preparation task of the shift, from handoff_summary() and handoff_signoff() (R16.5). */
export type HandoffPrep = {
  status: "pending" | "done" | "not_needed";
  completed_at: string | null;
  lead_minutes: number;
};
/** A moment logged on the shift (R5.4, R5.15, R14.10). */
export type SummaryMoment = {
  id: string;
  observed_at: string;
  tag_keys: string[];
  behavior: string;
  consequence: string | null;
  needs_finishing: boolean;
  escalation_shown: boolean;
  recorded_by: string;
  positive: boolean;
};
/** The note, signature and added tasks of a submitted handoff, from handoff_signoff() (R5.12). */
export type Signoff = {
  note: string | null;
  signed_initials: string | null;
  signed_at: string | null;
  author_id: string;
  added: SignoffTask[];
  /** Only for readers of the whole handoff; null otherwise. */
  not_added: SignoffTask[] | null;
  /** The parts this reader does not get from handoff_signoff() (R20). */
  hidden_parts?: string[];
  /** The preparation task (R16.5): with the task summary part, or for the next caregiver. */
  prep?: HandoffPrep | null;
};
export type SignoffTask = {
  task_name: string;
  status: string | null;
  is_medication_related: boolean;
  not_done_choices: string[] | null;
};
