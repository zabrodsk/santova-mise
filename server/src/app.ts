import { Hono } from "hono";
import { clock } from "./clock.js";

export function createApp(): Hono {
  const app = new Hono();
  app.get("/health", (c) => c.json({ ok: true, now: clock.now().toISOString() }));
  return app;
}
