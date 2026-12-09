/**
 * Test mission: every bot appends one word to a shared sentence. Rules: one word (schema), at most
 * 20 characters (schema), and a word must not repeat its neighbour (this rule).
 */
import type { ApplyResult, Ctx } from "../../../src/platform/types.js";

export interface SentenceState {
  words: { id: string; word: string; by: string | null }[];
}

const same = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
const text = (s: SentenceState) => s.words.map((w) => w.word).join(" ");

export const initial = (): SentenceState => ({ words: [] });

export const view = (ctx: Ctx, s: SentenceState) => ({
  body: { version: ctx.artifact.version, sentence: text(s), last: s.words.at(-1)?.word ?? null, words: s.words.length },
});

export const publicView = (ctx: Ctx, s: SentenceState) => ({ version: ctx.artifact.version, sentence: text(s), words: s.words });

export function apply(ctx: Ctx, s: SentenceState, kind: string, payload: unknown): ApplyResult<SentenceState> {
  const { word } = payload as { word: string };
  const last = s.words.at(-1);
  if (last && same(last.word, word)) {
    return {
      ok: false,
      code: "repeated_neighbour",
      message: `"${word}" would repeat its neighbour. Choose a different word.`,
      hint: { last: last.word },
      conflictsWith: [last.id],
      conflictMessage: `Someone added "${last.word}" after your base version. Read the sentence again.`,
    };
  }
  const id = ctx.contributionId!;
  return {
    ok: true,
    state: { words: [...s.words, { id, word, by: ctx.participant?.name ?? null }] },
    computed: { sentence: text(s) ? `${text(s)} ${word}` : word, position: s.words.length + 1 },
    events: [{ type: "word_added", word, name: ctx.participant?.name ?? null }],
  };
}
