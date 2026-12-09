export const config = {
  /** Writes are closed from this moment (24. 12. 18:00 Europe/Prague). */
  freezeAt: new Date(process.env.FREEZE_AT ?? "2026-12-24T17:00:00Z"),
  /** Santa departs; delivery time base. */
  departureAt: new Date(process.env.DEPARTURE_AT ?? "2026-12-24T17:00:00Z"),
  demo: process.env.DEMO_MODE === "1",
  /** Soft reservation of free spots after GET. */
  reservationMs: 2 * 60 * 1000,
};
