import { GUIDANCE_LABELS } from "@/content/guidance-labels";
import type { GuidanceSource } from "./types";
/**
 * Where an option comes from (R7.2): title, publisher and the review date. A web address opens in
 * a new tab with noopener; anything else (a printed citation) is shown as text.
 */
const isWebAddress = (v: string) => /^https:\/\/[^\s]+$/i.test(v);
const formatDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
export function SourceCitation({ source }: { source: GuidanceSource }) {
  return (
    <p className="text-sm text-muted">
      <span className="font-semibold">{GUIDANCE_LABELS.source}: </span>
      {isWebAddress(source.url_or_citation) ? (
        <a
          href={source.url_or_citation}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-primary underline"
        >
          {source.title}
          <span className="sr-only"> {GUIDANCE_LABELS.opensNewTab}</span>
        </a>
      ) : (
        <span>
          {source.title} ({source.url_or_citation})
        </span>
      )}
      {`, ${source.publisher}`}
      {source.published_or_reviewed_on &&
        `. ${GUIDANCE_LABELS.reviewed(formatDate(source.published_or_reviewed_on))}`}
    </p>
  );
}
