/**
 * Positions that leave room between them. Moving a task writes one new position instead of
 * renumbering the list, so two devices can reorder at the same time without a conflict.
 */
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const BASE = DIGITS.length;

/** Never ends in 0: there would be no room before it. */
export const ORDER_PATTERN = /^[0-9A-Za-z]{0,399}[1-9A-Za-z]$/;

/** A position after `before` and ahead of `after`. Null means the start or the end of the list. */
export function between(before: string | null, after: string | null, random: () => number = Math.random): string {
  // Two offline devices can pick the same position. Anything after it is then as good as between.
  const upper = before !== null && after !== null && before >= after ? null : after;
  let position = "";
  let bounded = upper !== null;
  for (let index = 0; ; index++) {
    const low = before !== null && index < before.length ? DIGITS.indexOf(before[index]!) : 0;
    const high = bounded && index < upper!.length ? DIGITS.indexOf(upper![index]!) : bounded ? 0 : BASE;
    if (high - low > 1) {
      // Near one open end, stay close to the known side: appending is the common case.
      const step = upper === null && before !== null ? 1 : Math.floor((high - low) / 2);
      position += DIGITS[low + step];
      break;
    }
    position += DIGITS[low];
    if (bounded && low < high) bounded = false;
  }
  // Two random digits make it unlikely that two devices choose the same place.
  return position + DIGITS[Math.floor(random() * BASE)] + DIGITS[1 + Math.floor(random() * (BASE - 1))];
}
