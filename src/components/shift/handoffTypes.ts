/** Types shared by the handoff screen and its server loader (task 3.7). Types only. */
export type HandoffValues = {
  coverageCaregiverId: string;
  coverageDate: string;
  /** "HH:MM" in the care circle's time zone. */
  coverageStart: string;
  coverageEnd: string;
  nextCaregiverId: string;
  completedCare: string;
  exceptions: string;
  observationHighlights: string;
  incidentsResponse: string;
  nextShiftPriorities: string;
};
export type Person = { id: string; name: string };
export type DraftRef = { id: string; clientId: string; version: number };
