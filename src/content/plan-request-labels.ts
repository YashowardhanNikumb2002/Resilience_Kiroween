// Requests to add a task (proposed task 2.13, R4.19 proposed). All drafts, Nishita approves.
export const PLAN_REQUEST_LABELS = {
  // Tasks, for a member with "Can edit the plan"
  askButton: "Ask to add a task",
  formHeading: "Ask to add a task",
  formIntro:
    "The owner sees your request and decides. Nothing changes in the routine until then.",
  joinsRoutine:
    "If the owner adds it, the task joins the daily routine and shows every day.",
  send: "Send to the owner",
  sending: "Sending…",
  sent: "Sent. The owner decides in More.",
  yourRequests: "Your requests",
  noneYet: "You have not asked for a task yet.",
  status: {
    pending: "Waiting for the owner",
    approved: "Added to the routine",
    declined: "Not added",
  },
  cannotAsk:
    "Only people the owner allowed to edit the plan can ask to add a task.",
  // Today, for the owner, when requests wait
  todayTitle: "Task requests",
  todayBody: (n: number) =>
    n === 1
      ? "1 request to add a task is waiting for you."
      : `${n} requests to add a task are waiting for you.`,
  todayAction: "See the requests",
  // More, for the owner
  moreLink: "Task requests",
  moreLinkWaiting: (n: number) => `Task requests (${n} waiting)`,
  reviewHeading: "Task requests",
  reviewIntro:
    "People you allowed to edit the plan can ask to add a task. You can change it before you add it.",
  fromLine: (name: string, when: string) => `From ${name}, ${when}`,
  approve: "Add to the routine",
  decline: "Don't add",
  busy: "Saving…",
  noneWaiting: "No requests are waiting.",
  decidedHeading: "Decided",
  decidedLine: (status: string, name: string) => `${status}, by ${name}`,
  someone: "Someone in the care circle",
} as const;
