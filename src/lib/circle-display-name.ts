/**
 * The care circle name shown in the header. A demo circle (stored name ends in "(demo)") shows the
 * person's preferred name, as in "Hal's care circle (demo)", so it follows the profile. Any other
 * circle keeps the name its owner chose. With no profile yet, the stored name shows.
 */
export function circleDisplayName(
  storedName: string,
  preferredName: string | null | undefined,
): string {
  const preferred = preferredName?.trim();
  if (!preferred || !/\(demo\)\s*$/i.test(storedName)) return storedName;
  return `${preferred}'s care circle (demo)`;
}
