"use client";
import { CheckIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { GuidanceAnswer } from "@/components/guidance/types";
import { MOMENT_LABELS as L } from "@/content/moment-labels";
import {
  BEHAVIOR_TAGS,
  STANDARD_TEXTS,
  type BehaviorTagKey,
} from "@/content/standard-texts";
import { hasJudgmentalWord } from "@/lib/judgmental-words";
import {
  FourChecks,
  fromCauseChecks,
  toCauseChecks,
  type Checked,
} from "./FourChecks";
import { Disclaimer } from "@/components/safety/Disclaimer";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { SafetyNotice } from "./SafetyNotice";
import { TipsPanel } from "./TipsPanel";

type ToFinish = {
  id: string;
  clientId: string;
  version: number;
  observedAt: string;
  tagKeys: string[];
  behavior: string;
  antecedent: string | null;
  consequence: string | null;
  outcome: string | null;
  shiftId: string | null;
  taskEntryId: string | null;
  escalationShown: boolean;
  tipText: string | null;
  causeChecks: { area: string; item_key: string; note: string | null }[];
};
type Setup = {
  circleId: string;
  timeZone: string;
  firstButtons: string[];
  shiftId: string | null;
  toFinish: ToFinish[];
};
type Moment = {
  clientId: string;
  id: string | null;
  version: number | null;
  tagKeys: string[];
  words: string;
  antecedent: string;
  consequence: string;
  outcome: string | null;
  checked: Checked;
  shiftId: string | null;
  taskEntryId: string | null;
  escalationShown: boolean;
  tipText: string | null;
};
type Tips =
  | { state: "idle" }
  | { state: "loading" }
  /** `degraded`: the service answered with safety information only (fail closed, E-6). */
  | {
      state: "answer";
      answer: GuidanceAnswer;
      requestId: string | null;
      degraded: boolean;
    }
  /** No answer at all (offline): the rules could not run, so the notice is red (fail closed). */
  | { state: "unavailable" };

const ALL_TAGS = Object.keys(BEHAVIOR_TAGS) as BehaviorTagKey[];
const isPositive = (k: string) =>
  BEHAVIOR_TAGS[k as BehaviorTagKey]?.polarity === "positive";
const newMoment = (shiftId: string | null): Moment => ({
  clientId: crypto.randomUUID(),
  id: null,
  version: null,
  tagKeys: [],
  words: "",
  antecedent: "",
  consequence: "",
  outcome: null,
  checked: {},
  shiftId,
  taskEntryId: null,
  escalationShown: false,
  tipText: null,
});
/** The notice turned red because of this moment: its danger answer or its own words, not old records. */
const urgentFromThisMoment = (a: GuidanceAnswer, safetyYes: boolean) =>
  safetyYes ||
  (a.redFlagRuleIds?.length ?? 0) > 0 ||
  (a.builtInFlags ?? []).some((f) => !f.startsWith("signal:"));

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  return { res, data };
}

/**
 * Log a moment (task 3.3, OD-44, R14): one sheet, from the top: the safety notice, the intro line,
 * the danger question (`dangerQuestion`) for a hard moment, the moment buttons (the owner's first choices, then
 * "More") and a box for a few words, up to three tips beside them, then the optional details.
 * A tap saves the moment before any tip shows (R14.3, Property T). Closing keeps it; with no
 * details it stays "to finish" (R14.4). A good moment skips the danger question and the tips and
 * offers the `whatHelped` note (R14.11). On any failure the notice and the safety lines still show (E-7).
 */
export function LogMomentSheet({ onClose }: { onClose: () => void }) {
  const [setup, setSetup] = useState<
    | { state: "loading" }
    | { state: "error" | "not_member" | "signed_out" }
    | { state: "ok"; data: Setup }
  >({ state: "loading" });
  const [moment, setMoment] = useState<Moment>(() => newMoment(null));
  const [danger, setDanger] = useState<"yes" | "no" | null>(null);
  const [tips, setTips] = useState<Tips>({ state: "idle" });
  const [triedOptionId, setTriedOptionId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [closeAnyway, setCloseAnyway] = useState(false);
  // Always the latest moment, for saves that follow one another in one handler. Every change goes
  // through apply(), which updates the state and this copy together (never during render).
  const latest = useRef(moment);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const apply = (fn: (m: Moment) => Moment) => {
    const next = fn(latest.current);
    latest.current = next;
    setMoment(next);
    return next;
  };

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const res = await fetch("/api/moments", { cache: "no-store" });
        const data = (await res.json().catch(() => null)) as
          (Setup & { status: string }) | null;
        if (!live) return;
        if (res.status === 401) setSetup({ state: "signed_out" });
        else if (res.status === 404) setSetup({ state: "not_member" });
        else if (res.ok && data?.status === "ok") {
          setSetup({ state: "ok", data });
          apply((m) => ({ ...m, shiftId: data.shiftId }));
        } else setSetup({ state: "error" });
      } catch {
        if (live) setSetup({ state: "error" });
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  const data = setup.state === "ok" ? setup.data : null;
  const tag = moment.tagKeys[0] ?? null;
  const positive = tag !== null && isPositive(tag);
  const urgentAnswer =
    (tips.state === "answer" && tips.answer.escalationFirst) ||
    tips.state === "unavailable";
  const urgent = danger === "yes" || moment.escalationShown || urgentAnswer;

  const setField = (patch: Partial<Moment>) => {
    setDirty(true);
    apply((m) => ({ ...m, ...patch }));
  };
  function fail(res: Response | null) {
    if (res?.status === 401) setProblem(L.signedOut);
    else if (res?.status === 409) setProblem(L.versionConflict);
    else if (res?.status === 404) setProblem(L.notMember);
    else setProblem(L.saveError);
  }

  /** Saves the whole moment (save_abc_observation). Returns the saved moment or null. */
  async function saveDetails(
    over: Partial<Moment> = {},
  ): Promise<Moment | null> {
    if (!data) return null;
    const m = { ...latest.current, ...over };
    const { res, data: body } = await postJson("/api/moments/details", {
      circleId: data.circleId,
      clientId: m.clientId,
      expectedVersion: m.version,
      behavior: m.words.trim(),
      tagKeys: m.tagKeys,
      antecedent: m.antecedent.trim() || null,
      consequence: m.consequence.trim() || null,
      outcome: m.outcome,
      causeChecks: toCauseChecks(m.checked),
      shiftId: m.shiftId,
      taskEntryId: m.taskEntryId,
      urgent: m.escalationShown,
    }).catch(() => ({ res: null, data: null }));
    if (!res?.ok || !body?.moment) {
      fail(res);
      return null;
    }
    const saved = body.moment as {
      id: string;
      version: number;
      needs_finishing: boolean;
      escalation_shown: boolean;
    };
    const next = {
      ...m,
      id: saved.id,
      version: saved.version,
      escalationShown: saved.escalation_shown,
    };
    apply(() => next);
    setDirty(false);
    setProblem(null);
    setStatus(saved.needs_finishing ? L.toFinishLine : L.savedLine);
    return next;
  }

  /** Asks for tips for this moment (approved cards only). Marks the moment when it turned red. */
  async function loadTips(m: Moment, safetyYes: boolean) {
    if (!data) return;
    const t = m.tagKeys[0];
    if ((t && isPositive(t)) || (!t && !m.words.trim())) {
      setTips({ state: "idle" });
      return;
    }
    setTips({ state: "loading" });
    try {
      const { res, data: body } = await postJson("/api/guidance", {
        circleId: data.circleId,
        mode: "moment",
        ...(t ? { tagKey: t } : {}),
        ...(m.words.trim() ? { text: m.words.trim() } : {}),
        safetyYes,
      });
      const answer = body?.response as GuidanceAnswer | undefined;
      if (!answer || !Array.isArray(answer.items)) {
        setTips({ state: "unavailable" });
        return;
      }
      setTips({
        state: "answer",
        answer,
        requestId: res.ok
          ? ((body?.requestId as string | undefined) ?? null)
          : null,
        degraded: !res.ok,
      });
      if (urgentFromThisMoment(answer, safetyYes)) {
        if (latest.current.id && !latest.current.escalationShown)
          await saveDetails({ escalationShown: true });
        else apply((x) => ({ ...x, escalationShown: true }));
      }
    } catch {
      setTips({ state: "unavailable" });
    }
  }

  async function onTag(key: string) {
    if (!data || busy) return;
    setBusy(true);
    setProblem(null);
    setTriedOptionId(null);
    try {
      let m = latest.current;
      if (!m.id) {
        // The first tap saves the moment at once (Property T), before any tip.
        const { res, data: body } = await postJson("/api/moments", {
          circleId: data.circleId,
          clientId: m.clientId,
          tagKey: key,
          shiftId: m.shiftId,
          taskEntryId: m.taskEntryId,
        }).catch(() => ({ res: null, data: null }));
        if (!res?.ok || !body?.moment) {
          fail(res);
          return;
        }
        const saved = body.moment as { id: string; version: number };
        m = apply((x) => ({
          ...x,
          id: saved.id,
          version: saved.version,
          tagKeys: [key],
        }));
        setStatus(isPositive(key) ? L.savedLine : L.toFinishLine);
        // A yes given before the tap, or typed words, are saved with the moment.
        if ((danger === "yes" && !isPositive(key)) || m.words.trim()) {
          const done = await saveDetails({
            tagKeys: [key],
            escalationShown: danger === "yes" && !isPositive(key),
          });
          if (done) m = done;
        }
      } else {
        const done = await saveDetails({ tagKeys: [key], outcome: null });
        if (!done) return;
        m = done;
      }
      if (isPositive(key)) setDanger(null);
      await loadTips(m, danger === "yes" && !isPositive(key));
    } finally {
      setBusy(false);
    }
  }

  async function onSaveWords() {
    if (!data || busy || !moment.words.trim()) return;
    setBusy(true);
    try {
      const m = await saveDetails({
        escalationShown: moment.escalationShown || danger === "yes",
      });
      if (m) await loadTips(m, danger === "yes");
    } finally {
      setBusy(false);
    }
  }

  async function onDanger(answer: "yes" | "no") {
    setDanger(answer);
    if (answer !== "yes") return;
    // A yes turns the notice red and marks the moment (R14.6).
    apply((m) => ({ ...m, escalationShown: true }));
    if (latest.current.id && !busy) {
      setBusy(true);
      try {
        const m = await saveDetails({ escalationShown: true });
        if (m) await loadTips(m, true);
      } finally {
        setBusy(false);
      }
    }
  }

  async function linkTip(optionId: string | null, outcome: string | null) {
    const m = latest.current;
    if (tips.state !== "answer" || !m.id || !m.version || busy) return;
    setBusy(true);
    // The chosen outcome shows at once; it goes back if the save fails.
    const before = m.outcome;
    if (outcome) apply((x) => ({ ...x, outcome }));
    try {
      const { res, data: body } = await postJson("/api/moments/tip", {
        observationId: m.id,
        expectedVersion: m.version,
        requestId: optionId ? tips.requestId : null,
        optionId,
        outcome,
      }).catch(() => ({ res: null, data: null }));
      if (!res?.ok || !body?.moment) {
        apply((x) => ({ ...x, outcome: before }));
        fail(res);
        return;
      }
      const saved = body.moment as {
        version: number;
        tip_text: string | null;
        outcome: string | null;
      };
      apply((x) => ({
        ...x,
        version: saved.version,
        tipText: saved.tip_text,
        outcome: saved.outcome,
      }));
      setTriedOptionId(optionId);
      setProblem(null);
    } finally {
      setBusy(false);
    }
  }
  function openToFinish(t: ToFinish) {
    const m: Moment = {
      clientId: t.clientId,
      id: t.id,
      version: t.version,
      tagKeys: t.tagKeys,
      words: t.behavior,
      antecedent: t.antecedent ?? "",
      consequence: t.consequence ?? "",
      outcome: t.outcome,
      checked: fromCauseChecks(t.causeChecks),
      shiftId: t.shiftId,
      taskEntryId: t.taskEntryId,
      escalationShown: t.escalationShown,
      tipText: t.tipText,
    };
    apply(() => m);
    setDanger(t.escalationShown ? "yes" : null);
    setTriedOptionId(null);
    setStatus(null);
    setDirty(false);
    void loadTips(m, false);
  }

  async function onDetails() {
    if (busy || !moment.id) return;
    setBusy(true);
    try {
      const m = await saveDetails();
      if (m) setStatus(L.detailsSaved);
    } finally {
      setBusy(false);
    }
  }

  async function close() {
    // Closing keeps the moment. Unsaved details are saved first, also typed words with no moment
    // button tapped (review on #137); if that fails, the words stay and a second Close leaves
    // without them.
    if (dirty && !closeAnyway && (moment.id || latest.current.words.trim())) {
      setBusy(true);
      const m = await saveDetails({
        escalationShown: latest.current.escalationShown || danger === "yes",
      });
      setBusy(false);
      if (!m) {
        setCloseAnyway(true);
        return;
      }
    }
    onClose();
  }

  const firstButtons = data?.firstButtons.length
    ? data.firstButtons
    : ALL_TAGS.filter((k) => !isPositive(k)).slice(0, 5);
  const rest = ALL_TAGS.filter((k) => !firstButtons.includes(k));
  const shownTags = showAll ? [...firstButtons, ...rest] : firstButtons;
  const hard = shownTags.filter((k) => !isPositive(k));
  const good = shownTags.filter(isPositive);
  const judgmental = hasJudgmentalWord(moment.words);
  const when = (iso: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: data?.timeZone ?? "UTC",
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  const tagButton = (k: string) => {
    const selected = moment.tagKeys.includes(k);
    return (
      <li key={k}>
        <button
          type="button"
          aria-pressed={selected}
          disabled={busy || !data}
          onClick={() => void onTag(k)}
          className={`inline-flex min-h-11 items-center rounded-2xl border-2 px-3 text-left font-semibold disabled:opacity-70 ${
            selected
              ? "border-primary bg-primary text-onprimary"
              : "border-primary/50 bg-surface text-primary"
          }`}
        >
          {/* Not color alone (R17.4, WCAG 1.4.1): a check mark shows the choice. */}
          {selected && (
            <CheckIcon aria-hidden="true" className="mr-1 size-4 shrink-0" />
          )}
          {BEHAVIOR_TAGS[k as BehaviorTagKey].label}
        </button>
      </li>
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? null : void close())}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto"
        // Open at the top, on the title, so the safety notice is the first thing in view (R14.6).
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          titleRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle
            ref={titleRef}
            tabIndex={-1}
            className="text-xl font-bold focus:outline-none"
          >
            {L.title}
          </DialogTitle>
          <DialogDescription>
            {STANDARD_TEXTS.logMomentIntro.text}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          {/* 1. The safety notice, always first and above every tip (R14.6, Property K). */}
          <SafetyNotice urgent={urgent} />
          {setup.state === "loading" && <p role="status">{L.loading}</p>}
          {setup.state === "error" && <p role="alert">{L.loadError}</p>}
          {setup.state === "not_member" && <p role="alert">{L.notMember}</p>}
          {setup.state === "signed_out" && <p role="alert">{L.signedOut}</p>}

          {data && !moment.id && data.toFinish.length > 0 && (
            <section
              aria-labelledby="to-finish-h"
              className="flex flex-col gap-2"
            >
              <h3 id="to-finish-h" className="font-bold text-primary">
                {L.toFinishHeading}
              </h3>
              <ul className="flex flex-col gap-2">
                {data.toFinish.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => openToFinish(t)}
                      className="inline-flex min-h-11 w-full items-center rounded-2xl border border-primary/40 px-3 text-left"
                    >
                      {L.toFinishOpen(
                        when(t.observedAt),
                        t.tagKeys[0]
                          ? (BEHAVIOR_TAGS[t.tagKeys[0] as BehaviorTagKey]
                              ?.label ?? L.toFinishNoTag)
                          : L.toFinishNoTag,
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 2. the danger question (`dangerQuestion`) for a hard moment. */}
          {data && !positive && (
            <fieldset className="flex flex-col gap-2">
              <legend className="font-bold">
                {STANDARD_TEXTS.dangerQuestion.text}
              </legend>
              <div className="flex gap-3">
                {(["yes", "no"] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={danger === a}
                    onClick={() => void onDanger(a)}
                    className={`inline-flex min-h-11 min-w-20 items-center justify-center rounded-2xl border-2 px-4 font-semibold ${
                      danger === a
                        ? a === "yes"
                          ? "border-urgent bg-urgent text-white"
                          : "border-primary bg-primary text-onprimary"
                        : "border-primary/50 text-primary"
                    }`}
                  >
                    {danger === a && (
                      <CheckIcon
                        aria-hidden="true"
                        className="mr-1 size-4 shrink-0"
                      />
                    )}
                    {a === "yes" ? L.dangerYes : L.dangerNo}
                  </button>
                ))}
              </div>
              {danger === "yes" && (
                <p className="font-semibold text-urgent">{L.dangerYesLine}</p>
              )}
            </fieldset>
          )}

          {/* 3. The moment buttons and a box for a few words. */}
          {data && (
            <section className="flex flex-col gap-3">
              <h3 className="font-bold text-primary">{L.hardMoments}</h3>
              <ul className="flex flex-wrap gap-2">{hard.map(tagButton)}</ul>
              <h3 className="font-bold text-primary">{L.goodMoments}</h3>
              <ul className="flex flex-wrap gap-2">{good.map(tagButton)}</ul>
              {rest.length > 0 && (
                <button
                  type="button"
                  aria-expanded={showAll}
                  onClick={() => setShowAll((s) => !s)}
                  className="inline-flex min-h-11 items-center self-start rounded-2xl px-2 font-semibold text-primary underline"
                >
                  {showAll ? L.fewer : L.more}
                </button>
              )}
              {!positive && (
                <div className="flex flex-col gap-1">
                  <label htmlFor="moment-words" className="font-medium">
                    {L.wordsLabel}
                  </label>
                  <p id="moment-words-help" className="text-sm text-muted">
                    {L.wordsHelp}
                  </p>
                  <textarea
                    id="moment-words"
                    rows={3}
                    maxLength={2000}
                    value={moment.words}
                    aria-describedby="moment-words-help"
                    onChange={(e) => setField({ words: e.target.value })}
                    className="min-h-20 w-full rounded-lg border border-border bg-surface p-3"
                  />
                  {judgmental && (
                    <p role="status" className="text-sm font-semibold">
                      {STANDARD_TEXTS.judgmentalWordPrompt.text}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={busy || !moment.words.trim()}
                    onClick={() => void onSaveWords()}
                    className="btn-primary self-start"
                  >
                    {busy ? L.saving : L.wordsSave}
                  </button>
                </div>
              )}
            </section>
          )}

          {status && (
            <p role="status" className="font-semibold">
              {status}
            </p>
          )}
          {problem && (
            <p role="alert" className="font-semibold text-urgent">
              {problem}
            </p>
          )}

          {/* 4. Up to three tips beside the choice, or the `whatHelped` note for a good moment. */}
          {!positive && tips.state === "loading" && (
            <p role="status">{L.tipsLoading}</p>
          )}
          {!positive && tips.state === "unavailable" && (
            <p role="alert">{L.tipsUnavailable}</p>
          )}
          {!positive && tips.state === "answer" && tips.degraded && (
            <p role="alert">{L.tipsUnavailable}</p>
          )}
          {!positive && tips.state === "answer" && (
            <TipsPanel
              answer={tips.answer}
              triedOptionId={triedOptionId}
              outcome={moment.outcome}
              busy={busy}
              onTry={(id) => void linkTip(id, null)}
              onClearTry={() => void linkTip(null, null)}
              onOutcome={(o) => triedOptionId && void linkTip(triedOptionId, o)}
            />
          )}
          {!positive &&
            moment.tipText &&
            !triedOptionId &&
            tips.state !== "answer" && (
              <div className="flex flex-col gap-2 rounded-2xl border border-border p-3">
                <InfoLabel kind="recorded" />
                <p>
                  <span className="font-semibold">
                    {STANDARD_TEXTS.tipTriedLine.text}
                  </span>{" "}
                  {moment.tipText}
                </p>
                <Disclaimer />
              </div>
            )}

          {/* 5. The optional details. */}
          {moment.id && positive && (
            <div className="flex flex-col gap-1">
              <label htmlFor="moment-helped" className="font-bold">
                {STANDARD_TEXTS.whatHelped.text}
              </label>
              <p id="moment-helped-help" className="text-sm text-muted">
                {L.helpedHelp}
              </p>
              <textarea
                id="moment-helped"
                rows={3}
                maxLength={2000}
                value={moment.consequence}
                aria-describedby="moment-helped-help"
                onChange={(e) => setField({ consequence: e.target.value })}
                className="min-h-20 w-full rounded-lg border border-border bg-surface p-3"
              />
            </div>
          )}
          {moment.id && !positive && (
            <section className="flex flex-col gap-3">
              <h3 className="text-lg font-bold text-primary">
                {L.detailsHeading}
              </h3>
              <label className="flex flex-col gap-1">
                <span className="font-medium">{L.before}</span>
                <span className="text-sm text-muted">{L.beforeHelp}</span>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={moment.antecedent}
                  onChange={(e) => setField({ antecedent: e.target.value })}
                  className="min-h-16 w-full rounded-lg border border-border bg-surface p-3"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-medium">{L.after}</span>
                <span className="text-sm text-muted">{L.afterHelp}</span>
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={moment.consequence}
                  onChange={(e) => setField({ consequence: e.target.value })}
                  className="min-h-16 w-full rounded-lg border border-border bg-surface p-3"
                />
              </label>
              <FourChecks
                checked={moment.checked}
                disabled={busy}
                onChange={(checked) => setField({ checked })}
              />
            </section>
          )}
          {moment.id && (
            <button
              type="button"
              disabled={busy || !dirty}
              onClick={() => void onDetails()}
              className="btn-primary"
            >
              {busy ? L.saving : L.saveDetails}
            </button>
          )}
          <button
            type="button"
            onClick={() => void close()}
            className="inline-flex min-h-11 items-center justify-center rounded-2xl border-2 border-primary px-4 font-semibold text-primary"
          >
            {L.close}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
