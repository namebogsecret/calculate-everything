// Регресс C1, правка 10: кинематика «любые три из пяти», энергия «любые две из трёх»,
// график, типичная ошибка и задача у десяти калькуляторов. Эталоны посчитаны независимо от кода сайта.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const dom = {};
function load() {
  const ctx = { console };
  ctx.window = ctx;
  ctx.document = { addEventListener() {}, getElementById: id => (id in dom ? { value: dom[id] } : null), querySelector: () => null };
  vm.createContext(ctx);
  const dir = 'js/calculators';
  const files = ['js/app.js',
    ...fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.js') && f !== 'calculators-index.js').sort().map(f => dir + '/' + f),
    'js/ui/registry-adapter.js', 'js/ref.js', 'js/vendor/mathjs.min.js'];
  for (const f of files) if (fs.existsSync(path.join(ROOT, f))) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  ctx.CE.loadScript = async () => {};
  return ctx;
}
const W = load();
const run = (id, vals) => W.CALCS.find(c => c.id === id).compute(vals);
const near = (a, b, msg, rel = 1e-9) => assert.ok(Math.abs(a - b) <= rel * Math.max(1e-9, Math.abs(a), Math.abs(b)), `${msg}: ${a} ≠ ${b}`);
const plain = s => String(s).replace(/<[^>]+>/g, '').replace(/&nbsp;|[\u00a0\u202f]/g, ' ');
const val = (r, re) => { const o = (r.outputs || []).find(x => re.test(x.label)); assert.ok(o, `нет ${re} в ${JSON.stringify(r)}`); return o.value; };
function steps(r, what) {
  const all = r.steps.map(plain), t = all.join('\n');
  assert.match(all[0], /^Дано: /, what);
  assert.match(all[all.length - 1], /^Ответ: /, what);
  assert.doesNotMatch(t, /NaN|undefined|Infinity|∞/, what + '\n' + t);
  assert.doesNotMatch(t, /[·/+−^√]\s*-\d/, what + '\n' + t);
  for (const o of r.outputs.filter(o => o.primary)) assert.ok(all[all.length - 1].includes(' ' + plain(W.fmt(o.value))), `${what}: в ответе нет ${o.label}\n${t}`);
  return t;
}

// ---------- кинематика ----------
const KEYS = ['v0', 'v', 'a', 't', 's'];
const LABEL = { v0: /^Начальная скорость/, v: /^Конечная скорость/, a: /^Ускорение/, t: /^Время/, s: /^Перемещение/ };
function triples() {
  const out = [];
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) for (let k = j + 1; k < 5; k++) out.push([KEYS[i], KEYS[j], KEYS[k]]);
  return out;
}
test('R10 кинематика: все 10 троек восстанавливают движение', () => {
  for (const [v0, a, t] of [[2, 3, 4], [-3, 2, 5], [10, -2, 7], [10, -2, 3], [0, 2, 5], [5, 0, 4], [0.5, -0.1, 30]]) {
    const full = { v0, a, t, v: v0 + a * t, s: v0 * t + a * t * t / 2 };
    assert.strictEqual(triples().length, 10);
    for (const tr of triples()) {
      const what = `${tr} из ${JSON.stringify(full)}`;
      const r = run('kinematics', Object.fromEntries(tr.map(k => [k, full[k]])));
      if (r.error) { assert.ok(a === 0 && !tr.includes('t') && !tr.includes('s') || a === 0 && tr.join() === 'v0,v,a', what + ': ' + r.error); continue; }
      steps(r, what);
      for (const k of KEYS.filter(k => !tr.includes(k))) {
        const got = r.outputs.filter(o => LABEL[k].test(o.label)).map(o => o.value);
        assert.ok(got.some(x => Math.abs(x - full[k]) < 1e-7 * Math.max(1, Math.abs(full[k]))), `${what}: ${k}=${full[k]}, получено ${got}`);
      }
      // каждое показанное решение удовлетворяет обоим уравнениям
      for (const q of W.CE.byId.kinematics.compute({ v0: NaN, v: NaN, a: NaN, t: NaN, s: NaN, ...Object.fromEntries(tr.map(k => [k, full[k]])) }).sol) {
        assert.ok(q.t >= 0, what);
        assert.ok(Math.abs(q.v0 + q.a * q.t - q.v) < 1e-7 * (1 + Math.abs(q.v)), what);
        assert.ok(Math.abs(q.v0 * q.t + q.a * q.t * q.t / 2 - q.s) < 1e-7 * (1 + Math.abs(q.s)), what);
        for (const k of tr) near(q[k], full[k], what + ' дано ' + k);
      }
    }
  }
});
test('R10 кинематика: два корня, нет решений, неоднозначность, лишние данные', () => {
  // мяч вверх 20 м/с, a = −10, высота 15 м: 1 с и 3 с, скорости ±10
  const two = run('kinematics', { v0: 20, a: -10, s: 15 });
  assert.strictEqual(two.outputs.filter(o => /^Время/.test(o.label)).map(o => o.value).join(), '1,3');
  assert.strictEqual(two.outputs.filter(o => /^Конечная/.test(o.label)).map(o => o.value).join(), '10,-10');
  steps(two, 'два корня'); assert.match(two.note, /два/i);
  assert.match(run('kinematics', { v0: 20, a: -10, s: 30 }).error, /20 м/);         // выше 20 м не поднимется
  assert.match(run('kinematics', { v0: 20, a: 10, v: 10 }).error, /врем/i);           // t < 0
  assert.ok(run('kinematics', { v0: 5, v: 6, a: 0 }).error);
  assert.match(run('kinematics', { v0: 5, v: 5, a: 0 }).error, /однозначн/);
  assert.match(run('kinematics', { v0: 5, v: -5, s: 0 }).error, /однозначн/);
  assert.ok(run('kinematics', { v0: 5, v: -5, s: 3 }).error);
  assert.ok(run('kinematics', { v0: 5, v: 5, s: -3 }).error);
  assert.ok(run('kinematics', { v0: 1, t: 0, s: 3 }).error);
  assert.ok(run('kinematics', { v0: 1, a: 1, t: -1 }).error);
  assert.match(run('kinematics', { v0: 1, a: 1, t: 1, s: 2 }).note, /очистите/i);
  for (const e of [{}, { t: 5 }, { v0: 1, t: 2 }]) { const r = run('kinematics', e); assert.ok(r.note && !r.outputs, JSON.stringify(e)); }
  const fields = W.CALCS.find(c => c.id === 'kinematics').fields;
  assert.ok(fields.every(f => f.def === undefined));
});
test('R10 энергия: E, m или v по двум известным', () => {
  const E = run('kinetic-energy', { m: 1200, v: 20 }); near(val(E, /энергия/), 240000, 'E'); steps(E, 'E');
  const m = run('kinetic-energy', { E: 100, v: 5 }); near(val(m, /^Масса/), 8, 'm'); steps(m, 'm');
  const v = run('kinetic-energy', { E: 100, m: 8 }); near(val(v, /корость/), 5, 'v'); steps(v, 'v');
  for (const bad of [{ m: -2, v: 3 }, { E: -1, v: 3 }, { E: 5, v: 0 }, { E: 5, m: 0 }, { E: 0, v: 0 }, { E: 0, m: 0 }]) assert.ok(run('kinetic-energy', bad).error, JSON.stringify(bad));
  assert.ok(run('kinetic-energy', { m: 1, v: 1, E: 1 }).note);
  assert.ok(run('kinetic-energy', { m: 1 }).note);
});
test('R10 единицы объявлены: первая — СИ, остальные пересчитываются верно', () => {
  const K = { 'км/ч': 1 / 3.6, 'мин': 60, 'ч': 3600, 'см': 0.01, 'км': 1000, 'г': 0.001, 'т': 1000, 'кДж': 1000 };
  for (const [id, want] of [['kinematics', { v0: 'км/ч', v: 'км/ч', t: 'мин ч', s: 'см км' }], ['kinetic-energy', { m: 'г т', v: 'км/ч', E: 'кДж' }]])
    for (const k in want) {
      const inp = W.CE.byId[id].inputs.find(i => i.key === k);
      assert.deepStrictEqual({ ...inp.units[0] }, { u: inp.unit, k: 1 });
      for (const u of want[k].split(' ')) near(inp.units.find(x => x.u === u).k, K[u], `${id} ${k} ${u}`);
    }
});
