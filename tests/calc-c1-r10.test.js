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

// ---------- график, ошибка, задача ----------
const IDS = ['kinematics', 'kinetic-energy', 'ohms-law', 'wave', 'triangle-area', 'derivative-symbolic', 'percentage', 'quadratic', 'descriptive', 'fractions'];
const ege = { notation: 'ege' }, ib = { notation: 'ib' }, okRes = { outputs: [{ label: 'x', value: 1 }] };
const graph = (id, v, o = ege) => W.CE_REF[id].graph(v, okRes, o), mistake = (id, v, o = ege) => plain(W.CE_REF[id].mistake(v, okRes, o));
const SAMPLES = {
  kinematics: [{ v0: 2, a: 3, t: 4 }, { v0: 10, a: -2, t: 7 }, { v0: 20, a: -10, s: 15 }, { v: 5, a: 2, s: 4 }, { v0: 0, a: 0, t: 0 }, { v0: 0, a: 0, t: 5 }, { v0: 1e9, a: 1e9, t: 1e9 }, { v0: 5, v: 0, s: 10 }, { a: 2, t: 3, s: -5 }, { v0: 1e-7, v: 0, t: 1e-6 }],
  'kinetic-energy': [{ m: 2, v: 3 }, { m: 2, v: -3 }, { E: 100, m: 8 }, { E: 100, v: 5 }, { m: 0, v: 0 }, { m: 1e20, v: 1e20 }, { m: 1e-30, v: 1e-6 }],
  'ohms-law': [{ V: 12, R: 4 }, { V: -12, I: -2 }, { I: 2, R: 0 }, { V: 0, R: 5 }, { V: 9, R: 36000 }, { V: 1e15, R: 1e-9 }],
  wave: [{ v: 340, f: 170 }, { f: 5, lam: 2 }, { v: 0, f: 5 }, { v: 3e8, f: 1e15 }, { v: 3, lam: 2 }],
  'triangle-area': [{ mode: 'bh', x: 3, y: 4 }, { mode: 'heron', x: 3, y: 4, z: 5 }, { mode: 'heron', x: 3, y: 10, z: 12 }, { mode: 'bh', x: 0, y: 4 }, { mode: 'bh', x: 1e9, y: 1e-3 }, { mode: 'heron', x: 1, y: 1, z: 1.9999999 }],
  'derivative-symbolic': [{ expr: 'x^2*sin(x)', vr: 'x', x0: NaN }, { expr: 'ln(x)', vr: 'x', x0: 2 }, { expr: 'tan(x)', vr: 'x', x0: 1 }, { expr: '5', vr: 'x', x0: 1 }, { expr: 'exp(x)', vr: 'x', x0: 50 }, { expr: 't^3', vr: 't', x0: -100 }, { expr: '1/x', vr: 'x', x0: 1e-3 }],
  percentage: [{ mode: 'of', a: 20, b: 50 }, { mode: 'is', a: 5, b: 50 }, { mode: 'chg', a: 50, b: 80 }, { mode: 'of', a: -20, b: 0 }, { mode: 'of', a: 1e12, b: 3 }, { mode: 'chg', a: 5, b: 5 }, { mode: 'chg', a: 5, b: -5 }, { mode: 'is', a: 0, b: 4 }],
  quadratic: [{ a: 1, b: -3, c: 2 }, { a: 1, b: 0, c: 0 }, { a: 1, b: 2, c: 5 }, { a: 0, b: 2, c: -6 }, { a: 0, b: 2, c: 0 }, { a: -1, b: 2, c: 1 }, { a: 1e-9, b: 1e6, c: 1 }, { a: 1, b: -2, c: 1 }, { a: 1, b: 0, c: 4 }],
  descriptive: [{ data: '1 2 3' }, { data: '5' }, { data: '4 4 4' }, { data: '0 0' }, { data: '-1e9 1e9 3' }, { data: Array(500).fill('7 8').join(' ') }, { data: '3 1 2' }],
  fractions: [{ a: 1, b: 2, op: 'add', c: 1, d: 3 }, { a: 1, b: 2, op: 'sub', c: 1, d: 2 }, { a: -7, b: 2, op: 'mul', c: 5, d: 3 }, { a: 1, b: 2, op: 'div', c: 1, d: 300 }, { a: 1.5, b: 2, op: 'add', c: 1e9, d: 7 }, { a: 0, b: 2, op: 'add', c: 0, d: 3 }, { a: 1, b: 2, op: 'sub', c: 1, d: 3 }],
};
test('R10 график: есть у всех, без NaN, координаты в пределах рисунка', () => {
  for (const id of IDS) for (const v of SAMPLES[id]) for (const o of [ege, ib, undefined]) {
    const g = W.CE_REF[id].graph(v, okRes, o), what = id + ' ' + JSON.stringify(v).slice(0, 80);
    assert.match(g, /^<svg [^>]*viewBox="0 0 340 \d+" role="img" aria-label="[^"]+"/, what + ': ' + g.slice(0, 80));
    assert.ok(g.endsWith('</svg>'), what);
    assert.doesNotMatch(g, /NaN|Infinity|undefined|null|∞|—"/, what);
    const H = Number(g.match(/viewBox="0 0 340 (\d+)/)[1]);
    const body = id === 'derivative-symbolic' ? g.replace(/<svg x=[\s\S]*?<\/svg>/, '') : g;   // вложенный svg обрезает сам
    for (const [, k, x] of body.matchAll(/ (x|x1|x2|cx)="([^"]+)"/g)) assert.ok(x >= -1 && x <= 341, `${what}: ${k}=${x}`);
    for (const [, k, y] of body.matchAll(/ (y|y1|y2|cy)="([^"]+)"/g)) assert.ok(y >= -1 && y <= H + 1, `${what}: ${k}=${y}`);
    const cap = W.CE_REF[id].cap(v, okRes, o), m = W.CE_REF[id].mistake(v, okRes, o);
    assert.ok(cap && m, what + ': нет подписи или ошибки');
    assert.doesNotMatch(cap + m, /NaN|Infinity|undefined|∞/, what);
  }
});
test('R10 нет ответа — нет графика и ошибки', () => {
  const none = { kinematics: { v0: 1 }, 'kinetic-energy': { m: -1, v: 2 }, 'ohms-law': { V: 5, R: 0 }, wave: {}, 'triangle-area': { mode: 'heron', x: 1, y: 1, z: 9 },
    percentage: { mode: 'is', a: 1, b: 0 }, quadratic: { a: 0, b: 0, c: 1 }, descriptive: { data: '' }, fractions: { a: 1, b: 0, op: 'add', c: 1, d: 1 } };
  for (const id in none) for (const f of ['graph', 'mistake', 'cap']) assert.strictEqual(W.CE_REF[id][f](none[id], okRes, ege), '', id);
  for (const f of ['graph', 'mistake']) { assert.strictEqual(W.CE_REF['derivative-symbolic'][f]({ expr: 'x^2', vr: 'x' }, { error: 'x' }, ege), ''); assert.strictEqual(W.CE_REF['derivative-symbolic'][f]({ expr: 'x^^', vr: 'x' }, okRes, ege), ''); }
});
test('R10 график связан с решением: площадь, наклон, корни', () => {
  const k = graph('kinematics', { v0: 10, a: -2, t: 7 });                       // 25 м туда, 4 м обратно
  assert.match(k, /площадь 25 м/); assert.match(k, /разворот: 25 м/); assert.match(k, /rg-neg/);
  assert.match(graph('kinematics', { v0: 2, a: 3, t: 4 }), /s = 32 м/);
  assert.match(W.CE_REF['ohms-law'].cap({ V: 12, R: 4 }, okRes, ege), /0,25 А\/В.*I\/U/);
  assert.match(W.CE_REF['ohms-law'].cap({ V: 12, R: 4 }, okRes, ib), /I\/V/);
  assert.match(graph('ohms-law', { V: 12, R: 4 }), />U, В</); assert.match(graph('ohms-law', { V: 12, R: 4 }, ib), />V, В</);
  assert.match(graph('wave', { v: 340, f: 170 }), /λ = 2 м/);
  assert.match(graph('quadratic', { a: 1, b: -3, c: 2 }), /\(1,5; -0,25\)/);
  assert.match(graph('quadratic', { a: 1, b: 2, c: 5 }), /ось x не пересекает/);
  assert.match(graph('derivative-symbolic', { expr: 'x^3', vr: 'x', x0: 2 }), /наклон 12</);
  assert.match(graph('triangle-area', { mode: 'heron', x: 14, y: 13, z: 15 }), /h = 12</);
});
test('R10 типичная ошибка: число посчитано на введённых данных и не равно верному', () => {
  const two = (id, v, wrong, right, o) => { const t = mistake(id, v, o); assert.ok(t.includes('Вышло бы ' + wrong) && t.includes('верно ' + right), `${id}: ${t}`); };
  two('kinematics', { v0: 2, a: 3, t: 4 }, '14 м', '32 м');          // 2·4 + 3·4/2
  two('kinematics', { v0: 2, a: 3, t: 1 }, '5 м', '3,5 м');          // t = 1: квадрат не виден → v·t
  two('kinematics', { v0: 10, a: 0, t: 1 }, '36 м', '10 м');
  two('kinetic-energy', { m: 2, v: 3 }, '3 Дж', '9 Дж');
  two('kinetic-energy', { m: 2, v: 1 }, '2 Дж', '1 Дж');
  two('ohms-law', { V: 12, R: 4 }, '48 А', '3 А'); two('ohms-law', { V: 12, R: 1 }, '12 000 А', '12 А');
  two('wave', { v: 340, f: 170 }, '0,5 м', '2 м');
  two('triangle-area', { mode: 'bh', x: 3, y: 5 }, '15', '7,5');
  two('triangle-area', { mode: 'heron', x: 13, y: 14, z: 15 }, '91', '84');
  two('derivative-symbolic', { expr: 'x^2*x^3', vr: 'x', x0: 2 }, '48', '80');  // 2x·3x² = 48, 5x⁴ = 80
  two('percentage', { mode: 'of', a: 20, b: 50 }, '1 000', '10'); two('percentage', { mode: 'chg', a: 50, b: 80 }, '37,5 %', '60 %');
  two('quadratic', { a: 1, b: -3, c: 2 }, '-1', '2 и 1');
  assert.match(mistake('quadratic', { a: 1, b: 2, c: 5 }), /действительных корней нет/);
  two('descriptive', { data: '2 4 6' }, '1,633', '2');
  two('fractions', { a: 1, b: 2, op: 'add', c: 1, d: 3 }, '0,4', '0,8333');
  // общее: показанное «неверное» нигде не совпадает с верным
  for (const id of IDS) for (const v of SAMPLES[id]) { const m = mistake(id, v).match(/Вышло бы (.+?), а верно (.+?)\./); if (m) assert.notStrictEqual(m[1], m[2], id + JSON.stringify(v).slice(0, 80)); }
  assert.ok(mistake('ohms-law', { V: 12, I: 3 }).includes('I/U') && mistake('ohms-law', { V: 12, I: 3 }, ib).includes('I/V'));
});
test('R10 задачи: ответ и каждый неверный вариант пересчитаны независимо', () => {
  const v = 50 / 3, r = Math.sqrt;
  const want = {
    kinematics: [v * 7 + 98, 60 * 7 + 98, v * 7 + 196, v * 7 + 14],
    'kinetic-energy': [240, 1200 * 5184 / 2000, 480, 1200 * 20 / 2 / 1000],
    'ohms-law': [150, 0.15, 0.96, 12 * 80],
    wave: [20, 340 / 1700, 1700 / 340 * 100, 340 / 1.7 * 100],
    'triangle-area': [12 * r(100 - 36) / 2, 12 * 10 / 2, 12 * 8, 10 * 10 / 2],
    'derivative-symbolic': [3 * 3 ** 2 * 2, 3 * 3 ** 2, 3 * 3 * 2, 3 * 3 ** 3 * 2],
    percentage: [2500 * 1.2 * 0.8, 2500, 2500 * 1.2, 2500 * 0.8],
    quadratic: [(5 + r(49)) / 4, (5 - r(49)) / 4, (-5 + r(49)) / 4, (5 + r(49)) / 2, (5 + r(25 - 24)) / 4],
    descriptive: [r(28 / 4), 28 / 4, r(28 / 5), 30 / 5],
    fractions: [9 / 12 - 2 / 12, (3 - 1) / (4 - 6), (3 - 1) / 12, 9 / 12 + 2 / 12],
  };
  for (const id of IDS) {
    const t = W.CE_REF[id].task, [right, ...wrong] = want[id];
    near(t.answer, right, id + ' ответ');
    assert.strictEqual(t.wrong.length, wrong.length, id);
    const say = x => W.CE_REF_CHECK(t, String(+x.toPrecision(5)).replace('.', ','));
    assert.strictEqual(say(right).kind, 'right', id); assert.ok(say(right).html.includes(t.solution));
    wrong.forEach((w, i) => { near(t.wrong[i].value, w, `${id} неверный ${i}`); const c = say(w); assert.strictEqual(c.kind, 'wrong', `${id} ${w}`); assert.ok(c.html.includes(t.wrong[i].hint)); });
    assert.strictEqual(W.CE_REF_CHECK(t, '123456').kind, 'other'); assert.strictEqual(W.CE_REF_CHECK(t, 'abc').kind, 'bad'); assert.strictEqual(W.CE_REF_CHECK(t, '').kind, 'bad');
  }
  const K = W.CE_REF.kinematics.task;
  for (const s of ['214,7', '214.67', '214,7 м', 's = 215']) assert.strictEqual(W.CE_REF_CHECK(K, s).kind, 'right', s);
  assert.match(W.CE_REF_CHECK(K, '518').html, /км\/ч/);
  for (const s of ['7/12', '14/24', '0,583']) assert.strictEqual(W.CE_REF_CHECK(W.CE_REF.fractions.task, s).kind, 'right', s);
});
test('R10 сырые поля → СИ: единицы, дробь, степень', () => {
  const c = W.CALCS.find(x => x.id === 'kinematics'), d = W.CE.byId.kinematics;
  const v = W.CE_REF_VALS(c.fields, d.inputs, { v0: '36', v0__u: 'км/ч', t: '2', t__u: 'мин', a: '3/4' });
  near(v.v0, 10, 'v0'); near(v.t, 120, 't'); near(v.a, 0.75, 'a'); assert.ok(Number.isNaN(v.s));
  near(W.CE_REF_VALS(c.fields, d.inputs, { a: '2·10³' }).a, 2000, '10³'); near(W.CE_REF_VALS(c.fields, d.inputs, { a: '2*10^-3' }).a, 0.002, '10^-3');
});
test('R10 «забывают двойку» во времени — только при старте с места', () => {
  for (const v of [{ v0: 10, a: -2, s: -11 }, { v0: -4, a: 2, s: 5 }, { v0: 3, a: 2, s: 10 }]) {
    const all = { v0: NaN, v: NaN, a: NaN, t: NaN, s: NaN, ...v }, text = plain(W.CE_REF.kinematics.mistake(all, run('kinematics', v), ege));
    assert.doesNotMatch(text, /√\(s\/a\)|вдвое меньше/, text);
    assert.match(text, /Вышло бы \d/, text);
  }
  const rest = { v0: 0, v: NaN, a: 2, t: NaN, s: 16 };
  assert.match(plain(W.CE_REF.kinematics.mistake(rest, run('kinematics', { v0: 0, a: 2, s: 16 }), ege)), /√\(s\/a\)/);
});
test('R10 ответ с чужой единицей: просим нужную, а не «введите число»', () => {
  const c = (id, s) => W.CE_REF_CHECK(W.CE_REF[id].task, s);
  for (const [id, s, u] of [['wave', '200 мм', W.CE_REF.wave.task.unit], ['kinetic-energy', '240000 Дж', W.CE_REF['kinetic-energy'].task.unit]]) {
    assert.equal(c(id, s).kind, 'bad');
    assert.ok(plain(c(id, s).html).includes(`в единицах «${u}»`), c(id, s).html);
  }
  assert.match(c('wave', 'абв').html, /Введите ответ числом/);
});
test('R10 квадратное уравнение: переполнение не даёт прочерков', () => {
  const v = { a: 1e200, b: -7, c: 1e200 };
  assert.doesNotMatch(String(W.CE_REF.quadratic.mistake(v, run('quadratic', v), ege)), /—(?=[.<])/);
});
