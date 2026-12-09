/** Server clock with a demo offset. Always use clock.now(), never Date.now(). */
let offsetMs = 0;

export const clock = {
  now(): Date {
    return new Date(Date.now() + offsetMs);
  },
  setOffset(ms: number): void {
    offsetMs = ms;
  },
  getOffset(): number {
    return offsetMs;
  },
};
