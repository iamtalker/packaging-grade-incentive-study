/* 단일 부품 개선이 전체 등급과 분담금 구간에 반영되는지 전수 계산한다.
 * 실행: node analyze.js  →  results/summary.json, results/summary.csv */
const fs = require('fs'), path = require('path'), R = require('./rules.js');
const BEST = 3;
/* noGrade: 등급 불변, noFee: 현행형 분담금 구간 불변, hardMulti: 어려움 설계 중 어려움 부품이 둘 이상,
 * altNoFee: 어려움 부품 수에 비례해 할증하는 대안에서 분담금 불변. hard-로 시작하면 현재 어려움인 설계만. */
const METRICS = ['noGrade', 'noFee', 'altNoFee', 'hardMulti', 'hardNoFee', 'hardAltNoFee'];
// 분담금 구간: 어려움(할증) / 보통·우수(기본) / 최우수(감면)
const tier = g => (g === 0 ? 0 : g === BEST ? 2 : 1);
const eff = e => e.parts.map(p => (p.neutral ? BEST : p.g));

const groups = [
  { id: 'pet_drink', name: '페트병(먹는샘물·음료)', type: 'pet', keep: a => a.use === 'drink' },
  { id: 'pet_other', name: '페트병(그 밖)', type: 'pet', keep: a => a.use === 'other' },
  { id: 'tray', name: '용기·트레이', type: 'tray', keep: () => true },
  { id: 'film', name: '필름·시트', type: 'film', keep: () => true }
];

/* 「포장재의 재질·구조 기준」 제3조가 금지하는 설계. PVC와 종이·금속이 한 선택지에 섞인 페트병의 'bad'는 금지로 보지 않는다. */
function banned(type, a) {
  if (Object.values(a).includes('pvc')) return true;
  return type === 'pet' && a.use === 'drink' && (a.color !== 'clear' || a.glue === 'fixed');
}

function* all(type) {
  const t = R.TYPES[type];
  function* go(i, a) {
    if (i === t.fields.length) { yield a; return; }
    const f = t.fields[i];
    if (f.when && !f.when(a)) { yield* go(i + 1, a); return; }
    for (const x of f.options) yield* go(i + 1, { ...a, [f.id]: x.v });
  }
  yield* go(0, {});
}

/* 각 설계에서 '한 부품만 바꿔 그 부품의 등급이 오르고 다른 부품은 나빠지지 않는' 모든 변경을 찾는다. */
function build(group, allowedOnly = false) {
  const t = R.TYPES[group.type], parts = [...new Set(t.fields.map(f => f.part))];
  const ids = parts.map(p => t.fields.filter(f => f.part === p).map(f => f.id));
  const key = (a, i) => ids[i].map(id => a[id] ?? '').join('|');
  const D = [...all(group.type)].filter(a => group.keep(a) && !(allowedOnly && banned(group.type, a))).map(a => {
    const e = R.evaluate(group.type, a), k = parts.map((_, i) => key(a, i));
    const v = eff(e);
    return { a, g: e.grade, v, k, hard: v.filter(x => x === 0).length };
  });
  const slices = parts.map((_, i) => {
    const m = new Map();
    for (const d of D) { const r = d.k.filter((_, j) => j !== i).join('#'); (m.get(r) || m.set(r, []).get(r)).push(d); }
    return m;
  });
  for (const d of D) {
    let moves = 0, sameGrade = 0, sameTier = 0, sameAlt = 0;
    parts.forEach((_, i) => {
      for (const b of slices[i].get(d.k.filter((_, j) => j !== i).join('#'))) {
        if (b.v[i] <= d.v[i] || b.v.some((x, j) => j !== i && x < d.v[j])) continue;
        moves++; if (b.g === d.g) sameGrade++; if (tier(b.g) === tier(d.g)) sameTier++; if (b.hard === d.hard && (b.g === BEST) === (d.g === BEST)) sameAlt++;
      }
    });
    Object.assign(d, { moves, sameGrade, sameTier, sameAlt });
  }
  return { t, parts, D };
}

/* 가중 평균. 설계마다 개선 가능한 변경 중 반영되지 않는 비율을 구하고 설계 가중치로 평균한다. */
function metrics(D, w) {
  let W = 0, G = 0, T = 0, hW = 0, h2 = 0, hmW = 0, hT = 0, A = 0, hA = 0;
  D.forEach((d, i) => {
    const x = w ? w[i] : 1;
    if (d.moves) { W += x; G += x * d.sameGrade / d.moves; T += x * d.sameTier / d.moves; A += x * d.sameAlt / d.moves; }
    if (d.g === 0) { hW += x; if (d.hard >= 2) h2 += x; if (d.moves) { hmW += x; hT += x * d.sameTier / d.moves; hA += x * d.sameAlt / d.moves; } }
  });
  return { noGrade: G / W, noFee: T / W, hardMulti: h2 / hW, hardNoFee: hT / hmW, altNoFee: A / W, hardAltNoFee: hA / hmW };
}

/* 부품 등급 조합만 남겨 질문을 얼마나 잘게 나눴는지의 영향을 없앤다. */
function profiles(D) {
  const m = new Map(D.map(d => [d.v.join(), { v: d.v, g: d.g }])), P = [...m.values()];
  let moves = 0, sg = 0, st = 0, hard = 0, h2 = 0;
  for (const p of P) {
    if (p.g === 0) { hard++; if (p.v.filter(x => !x).length >= 2) h2++; }
    for (const q of P) {
      const diff = p.v.map((x, i) => q.v[i] - x).filter(Boolean);
      if (diff.length !== 1 || diff[0] < 0) continue;
      moves++; if (q.g === p.g) sg++; if (tier(q.g) === tier(p.g)) st++;
    }
  }
  return { n: P.length, moves, noGrade: sg / moves, noFee: st / moves, hardMulti: h2 / hard };
}

function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/* 선택지 비중을 디리클레(1,…,1)에서 무작위로 뽑아, 시장 비중을 몰라도 결론이 유지되는지 본다. */
function sensitivity({ t, D }, n, seed) {
  const rand = rng(seed), out = [];
  for (let k = 0; k < n; k++) {
    const p = {};
    for (const f of t.fields) { const e = f.options.map(() => -Math.log(1 - rand())), s = e.reduce((a, b) => a + b); p[f.id] = Object.fromEntries(f.options.map((o, i) => [o.v, e[i] / s])); }
    out.push(metrics(D, D.map(d => Object.entries(d.a).reduce((x, [f, v]) => (f === 'use' ? x : x * p[f][v]), 1))));
  }
  const q = (m, x) => { const s = out.map(o => o[m]).sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(x * s.length))]; };
  return Object.fromEntries(METRICS.map(m => [m, { p5: q(m, .05), p50: q(m, .5), p95: q(m, .95) }]));
}

function run(n = 1000, allowedOnly = false) {
  return groups.map((g, i) => {
    const b = build(g, allowedOnly), grades = [0, 0, 0, 0]; b.D.forEach(d => grades[d.g]++);
    return { id: g.id, name: g.name, parts: b.parts.length, designs: b.D.length, grades, equal: metrics(b.D), profile: profiles(b.D), random: sensitivity(b, n, 20261229 + i) };
  });
}
module.exports = { run, build, banned, groups, tier, profiles };
if (require.main === module) {
  const pc = x => (100 * x).toFixed(1);
  // summary: 모든 조합, summary-allowed: 금지된 설계를 뺀 조합
  for (const [name, allowedOnly] of [['summary', false], ['summary-allowed', true]]) {
    const S = run(1000, allowedOnly);
    fs.writeFileSync(path.join(__dirname, `results/${name}.json`), JSON.stringify(S, null, 1) + '\n');
    const rows = [['group', 'designs', 'hard', 'mid', 'good', 'best', 'metric', 'equal_pct', 'profile_pct', 'random_p5', 'random_p50', 'random_p95']];
    for (const s of S) for (const m of METRICS)
      rows.push([s.id, s.designs, ...s.grades, m, pc(s.equal[m]), s.profile[m] === undefined ? '' : pc(s.profile[m]), pc(s.random[m].p5), pc(s.random[m].p50), pc(s.random[m].p95)]);
    fs.writeFileSync(path.join(__dirname, `results/${name}.csv`), rows.map(r => r.join(',')).join('\n') + '\n');
    console.log(name + '\n' + rows.map(r => r.join('\t')).join('\n'));
  }
}
