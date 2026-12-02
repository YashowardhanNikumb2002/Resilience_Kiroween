import { STANDARD_TEXTS } from "@/content/standard-texts";

/** Shown instead of figures when a period has too little data. It fills nothing in (R8.9). */
export function NotEnoughEntries() {
  return <p>{STANDARD_TEXTS.notEnoughEntries.text}</p>;
}
