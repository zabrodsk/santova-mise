// Point 3: N bots read the same version at once; submissions arrive in random order; optimistic merge, rebase on conflict.
import { baseFlake, apply, describe, validate, existingOf, LIMITS } from './flake.mjs';
import { heuristicProposal, rngF } from './grow.mjs';
const r = rngF(7); let start = baseFlake(); let n = 0;
while (n < 25) { const p = heuristicProposal(start, r); const res = apply(start, { ...p, seed: 's' + n }, 's' + n, 's' + n); if (res.ok) { start = res.flake; n++; } }

function propose(flake, strategy, rr) {
  const d = describe(flake); const spots = d.freeSpots.sort((a, b) => b.maxLengthRatio - a.maxLengthRatio);
  const s = strategy === 'herd' ? spots[Math.floor(rr() * Math.min(2, spots.length))] : spots[Math.floor(rr() * Math.min(40, spots.length))];
  let p = { parentId: s.parentId, t: s.t, side: s.side, angleDeg: s.angleDeg, lengthRatio: s.maxLengthRatio, density: rr(), tip: LIMITS.tips[Math.floor(rr() * 3)] };
  // worker-side dry run on its base version: shrink until it fits (cheap, local)
  while (!validate(flake, p).ok && p.lengthRatio > LIMITS.lengthRatio[0]) p = { ...p, lengthRatio: Math.max(LIMITS.lengthRatio[0], +(p.lengthRatio - 0.05).toFixed(2)) };
  return validate(flake, p).ok ? p : null;
}
for (const strategy of ['herd', 'spread']) for (const N of [2, 5, 10, 20]) {
  const rr = rngF(N * 13 + strategy.length); let f = start; let submitted = 0, accepted = 0, conflicts = 0, rebases = 0, gaveUp = 0, invalidOnBase = 0; const vt = [];
  const rounds = Math.ceil(40 / N);
  for (let round = 0; round < rounds; round++) {
    const base = f; // everyone reads the same version
    let queue = Array.from({ length: N }, (_, i) => ({ bot: `r${round}b${i}`, p: propose(base, strategy, rr), tries: 0 }));
    invalidOnBase += queue.filter((q) => !q.p).length; queue = queue.filter((q) => q.p);
    queue.sort(() => rr() - 0.5);
    while (queue.length) {
      const q = queue.shift(); submitted++;
      const t0 = performance.now(); const res = apply(f, { ...q.p, seed: q.bot + q.tries }, q.bot + '_' + q.tries, q.bot); vt.push(performance.now() - t0);
      if (res.ok) { f = res.flake; accepted++; continue; }
      conflicts++;
      if (q.tries >= 3) { gaveUp++; continue; }
      const p2 = propose(f, strategy, rr); rebases++; // rebase: re-read latest version, redesign
      if (p2) queue.push({ ...q, p: p2, tries: q.tries + 1 }); else gaveUp++;
    }
  }
  vt.sort((a, b) => a - b);
  console.log(JSON.stringify({ strategy, concurrentBots: N, submitted, accepted, conflictRate: +(conflicts / submitted).toFixed(2), rebases, gaveUp, invalidOnBase, validateMsMedian: +vt[vt.length >> 1].toFixed(1), validateMsP95: +vt[Math.floor(vt.length * 0.95)].toFixed(1), finalBranches: f.branches.length - 1 }));
}
