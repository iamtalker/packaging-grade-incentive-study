const test = require('node:test'), assert = require('node:assert');
const A = require('../analyze.js'), R = require('../rules.js');
const B = Object.fromEntries(A.groups.map(g => [g.id, A.build(g)]));
test('전체 등급은 부품 등급의 최솟값이다', () => {
  for (const b of Object.values(B)) for (const d of b.D) assert.strictEqual(d.g, Math.min(...d.v));
});
test('어려움 부품이 둘 이상이면 한 부품 개선으로 등급이 절대 오르지 않는다', () => {
  let n = 0;
  for (const b of Object.values(B)) for (const d of b.D) if (d.hard >= 2) { assert.strictEqual(d.sameGrade, d.moves); n++; }
  assert.ok(n > 0);
});
test('등급이 그대로면 분담금 구간도 그대로다', () => {
  for (const b of Object.values(B)) for (const d of b.D) assert.ok(d.sameTier >= d.sameGrade && d.moves >= d.sameTier);
});
test('대안 방식에서는 현행형보다 반영되지 않는 개선이 늘지 않는다', () => {
  for (const b of Object.values(B)) for (const d of b.D) assert.ok(d.sameAlt <= d.sameTier);
});
test('필름 한 사례를 손계산과 비교', () => {
  // 단일재질 + PVC 부속: 부속을 바꾸는 5가지(없음·인쇄·합성수지·분리 가능·법정)가 모두 어려움에서 벗어난다.
  const d = B.film.D.find(d => d.a.body === 'mono' && d.a.att === 'pvc');
  assert.deepStrictEqual([d.moves, d.sameGrade, d.sameTier], [5, 0, 0]);
  // 복합(다른 재질) + PVC 부속: 몸체 4가지와 부속 5가지 모두 반영되지 않는다.
  const e = B.film.D.find(d => d.a.body === 'mix' && d.a.att === 'pvc');
  assert.deepStrictEqual([e.moves, e.sameGrade], [9, 9]);
});
test('빠른 방식으로 센 변경 수가 전수 비교와 같다(필름)', () => {
  const { D } = B.film;
  for (const d of D) {
    const m = D.filter(b => ['body', 'att'].filter(f => b.a[f] !== d.a[f]).length === 1 && b.v.every((x, i) => x >= d.v[i]) && b.v.some((x, i) => x > d.v[i])).length;
    assert.strictEqual(m, d.moves);
  }
});
test('금지된 설계를 뺀 조합 수를 손계산과 비교', () => {
  const n = id => A.build(A.groups.find(g => g.id === id), true).D;
  // 필름: 몸체와 부속에서 PVC를 하나씩 빼면 7×6이 6×5가 된다.
  assert.strictEqual(n('film').length, 30);
  assert.strictEqual(n('pet_other').length, B.pet_other.D.length);
  for (const d of n('pet_drink')) assert.ok(d.a.color === 'clear' && d.a.glue !== 'fixed');
  // 음료 페트병: 몸체 4(단일재질×무게 2 + PET-G + 복합) × 라벨 22(단순 6 + 2종×접착 4×뜯기 2) × 마개 8
  assert.strictEqual(n('pet_drink').length, 4 * 22 * 8);
  // 뺀 것은 모두 어려움 등급이어서 나머지 등급의 수는 그대로다.
  for (const g of A.groups) for (const k of [1, 2, 3]) assert.strictEqual(n(g.id).filter(d => d.g === k).length, B[g.id].D.filter(d => d.g === k).length);
});
test('저장된 결과가 다시 계산한 값과 같다', () => {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(A.run())), require('../results/summary.json'));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(A.run(1000, true))), require('../results/summary-allowed.json'));
});
