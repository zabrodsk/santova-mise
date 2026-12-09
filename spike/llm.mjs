// Point 2: can a real LLM bot pick a sensible spot + recipe? Validity, diversity, tokens.
import { baseFlake, apply, describe, validate, svg, LIMITS } from './flake.mjs';
import { heuristicProposal, rngF } from './grow.mjs';
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const N0 = +(process.argv[2] || 25), models = (process.argv[3] || 'sonnet,haiku').split(','), runs = +(process.argv[4] || 5);
const r = rngF(42); let f = baseFlake(); let n = 0;
while (n < N0) { const p = heuristicProposal(f, r); const res = apply(f, { ...p, seed: 'b' + n }, 'b' + (n + 1), 'bot' + (n + 1)); if (res.ok) { f = res.flake; n++; } }
const d = describe(f);
const allSpots = d.freeSpots.sort((a, b) => b.maxLengthRatio - a.maxLengthRatio).slice(0, 80);
const SHUFFLE = process.env.SHUFFLE === '1';
const spotsFor = (i) => { if (!SHUFFLE) return allSpots.slice(0, 40); const rr = rngF(1000 + i * 7919); return [...allSpots].sort(() => rr() - 0.5).slice(0, 15); };
const sys = 'You are a bot helping your owner contribute one branch to a shared snowflake. Reply with JSON only.';
const mk = (spots) => `A snowflake is built by many bots. It has 6-fold mirror symmetry: you design one branch, the platform repeats it 12x.
Current flake (version ${d.version}): branches with id, parent, depth and stem endpoints (flake radius ~1.0-1.35):
${JSON.stringify(d.branches)}
Free attach spots computed by the platform (maxLengthRatio = how long a branch fits there at angleDeg):
${JSON.stringify(spots)}
Choose where to grow your branch and its recipe so the flake becomes more beautiful and balanced. Limits: t ${LIMITS.t}, angleDeg ${LIMITS.angleDeg}, lengthRatio ${LIMITS.lengthRatio} (must not exceed the spot's room), density ${LIMITS.density}, tip one of ${LIMITS.tips}, side 1 or -1 (on parent "arm" only 1).
Answer exactly: {"parentId":"...","t":0.5,"side":1,"angleDeg":50,"lengthRatio":0.3,"density":0.5,"tip":"plate","why":"one short sentence"}`;
writeFileSync('out/llm-prompt.txt', mk(spotsFor(0)));
const call = (model, i) => new Promise((res) => {
  const t0 = Date.now();
  const prompt = mk(spotsFor(i + (model === 'haiku' ? 100 : 0)));
  execFile('claude', ['-p', prompt, '--model', model, '--output-format', 'json', '--tools', '', '--system-prompt', sys, '--strict-mcp-config', '--setting-sources', ''], { maxBuffer: 1e7, timeout: 180000 }, (err, out) => {
    let j = {}; try { j = JSON.parse(out); } catch {}
    const text = j.result || ''; let prop = null; try { prop = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch {}
    const v = prop ? validate(f, { ...prop, seed: model + i }) : { ok: false, reason: 'unparseable' };
    res({ model, i, ms: Date.now() - t0, ok: v.ok, reason: v.reason, prop, usage: j.usage && { in: j.usage.input_tokens, cacheRead: j.usage.cache_read_input_tokens, cacheWrite: j.usage.cache_creation_input_tokens, out: j.usage.output_tokens }, cost: j.total_cost_usd, err: err && String(err).slice(0, 200) });
  });
});
const results = await Promise.all(models.flatMap((m) => Array.from({ length: runs }, (_, i) => call(m, i))));
writeFileSync(`out/llm-results-${N0}${SHUFFLE ? '-shuffled' : ''}.json`, JSON.stringify(results, null, 1));
for (const x of results) console.log(x.model, x.ok ? 'OK ' : 'BAD', x.reason || '', x.prop && `${x.prop.parentId}@${x.prop.t}${x.prop.side > 0 ? '+' : '-'} a${x.prop.angleDeg} L${x.prop.lengthRatio} ${x.prop.tip} | ${x.prop.why}`, x.usage && JSON.stringify(x.usage), x.cost, x.ms + 'ms', x.err || '');

// render each valid one applied separately, highlighted
let k = 0; for (const x of results.filter((x) => x.ok)) { const a = apply(f, { ...x.prop, seed: x.model + x.i }, 'llm', 'llm'); writeFileSync(`out/llm-${N0}${SHUFFLE ? 's' : ''}-${x.model}-${x.i}.svg`, svg(a.flake, { highlight: 'llm', title: `${x.model}: ${x.prop.why}`.slice(0, 90) })); k++; }
