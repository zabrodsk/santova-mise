import { baseFlake, apply, svg } from './flake.mjs';
import { heuristicProposal, rngF } from './grow.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const r = rngF(42); let f = baseFlake(); let n = 0;
while (n < 25) { const p = heuristicProposal(f, r); const res = apply(f, { ...p, seed: 'b' + n }, 'b' + (n + 1), 'bot' + (n + 1)); if (res.ok) { f = res.flake; n++; } }
const rs = JSON.parse(readFileSync('out/llm-results-25-shuffled.json')).filter((x) => x.prop);
let acc = 0, conf = 0;
for (const x of rs) { const a = apply(f, { ...x.prop, seed: x.model + x.i }, 'llm' + acc, 'llm'); if (a.ok) { f = a.flake; acc++; } else conf++; }
console.log({ concurrentLLMbots: rs.length, merged: acc, conflicts: conf });
writeFileSync('out/llm-merged.svg', svg(f, { highlight: 'llm', title: `25 + ${acc} větví navržených LLM boty souběžně (zlatě), ${conf} konfliktů` }));
