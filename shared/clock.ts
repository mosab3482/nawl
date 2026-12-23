/**
 * A hybrid logical clock. Every change is stamped with one, and comparing two stamps as plain
 * strings tells which change came later.
 *
 *   0lq2k8x3f-0002-k3v9x1ab
 *   │         │    └ node: which tab or server made the change; settles exact ties
 *   │         └ counter: orders changes made within the same millisecond
 *   └ wall clock, in milliseconds, base 36
 */
export const CLOCK_PATTERN = /^[0-9a-z]{9}-[0-9a-z]{4}-[0-9a-z]{8}$/;

const MAX_COUNTER = 36 ** 4 - 1;

export function clockTime(clock: string): number {
  return Number.parseInt(clock.slice(0, 9), 36);
}

export function randomNode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => (byte % 36).toString(36)).join("");
}

export class Clock {
  readonly node: string;
  #now: () => number;
  #time = 0;
  #counter = 0;
  #origins = 0;

  constructor(node: string = randomNode(), now: () => number = Date.now) {
    this.node = node;
    this.#now = now;
  }

  /** A stamp later than every stamp made or seen before. */
  tick(): string {
    const now = this.#now();
    if (now > this.#time) {
      this.#time = now;
      this.#counter = 0;
    } else if (++this.#counter > MAX_COUNTER) {
      this.#time += 1;
      this.#counter = 0;
    }
    return `${this.#time.toString(36).padStart(9, "0")}-${this.#counter.toString(36).padStart(4, "0")}-${this.node}`;
  }

  /**
   * A stamp earlier than any real change, for values a device works out by itself. The next round of
   * a repeating task is one: if someone has already edited it elsewhere, their edit has to win.
   */
  origin(): string {
    return `000000000-${(this.#origins++ % (MAX_COUNTER + 1)).toString(36).padStart(4, "0")}-${this.node}`;
  }

  /** The server knows better what time it is. Forget the wrong time and use its clock from here on. */
  correct(serverTime: number): void {
    const wrong = this.#now;
    const offset = serverTime - wrong();
    this.#now = () => wrong() + offset;
    this.#time = 0;
    this.#counter = 0;
  }

  /** Remember a stamp from elsewhere, so that our next change is later than what we just saw. */
  observe(clock: string): void {
    const time = clockTime(clock);
    const counter = Number.parseInt(clock.slice(10, 14), 36);
    if (time > this.#time) {
      this.#time = time;
      this.#counter = counter;
    } else if (time === this.#time) {
      this.#counter = Math.max(this.#counter, counter);
    }
  }
}
