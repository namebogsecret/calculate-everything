// Репро/регресс C1 (ТЗ «10 правок», строки 5–6): точные производные и интегралы, проверка смысла и деления на ноль.
// Эталоны — ТЗ и check40.py (sympy/scipy), не код сайта.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
function load() {
  const ctx = { console };
  ctx.window = ctx;
  ctx.document = { addEventListener() {}, getElementById: () => null, querySelector: () => null };
  vm.createContext(ctx);
  const dir = 'js/calculators';
  const files = ['js/app.js',
    ...fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.js') && f !== 'calculators-index.js').sort().map(f => dir + '/' + f),
    'js/ui/registry-adapter.js'];
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx;
}
const W = load();
const run = (id, vals) => W.CALCS.find(c => c.id === id).compute(vals);

// «1 234,5» / «3,1·10⁻⁵» / число → число; всё прочее → NaN
function num(v) {
  if (typeof v === 'number') return v;
  const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const s = String(v).replace(/\s/g, '').replace(/−|⁻/g, '-').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, d => sup.indexOf(d)).replace(',', '.');
  const m = s.match(/^(-?[\d.]+)[·×]10(-?\d+)$/);
  if (m) return Number(m[1]) * 10 ** Number(m[2]);
  return s === '' ? NaN : Number(s);
}
const dump = r => JSON.stringify(r, (k, v) => typeof v === 'number' && !Number.isFinite(v) ? String(v) : v);
const out = (r, re) => {
  const o = (r.outputs || []).find(o => re.test(o.label));
  assert.ok(o, `нет выхода ${re}: ${dump(r)}`);
  return num(o.value);
};
const near = (got, want, tol, msg) => assert.ok(Math.abs(got - want) <= tol, `${msg}: получено ${got}, ждали ${want}`);
const deriv = (fx, x0) => run('derivative-point', { fx, x0 });
const integ = (fx, a, b) => run('definite-integral', { fx, a, b });
const F1 = /^f′/, F2 = /^f″/, F0 = /^f\(/;
function isError(r, ctx) {
  assert.ok(typeof r.error === 'string' && r.error.trim().length > 5, `${ctx}: нет error → ${dump(r)}`);
  assert.ok(!r.outputs || !r.outputs.length, `${ctx}: вместе с ошибкой показан ответ → ${dump(r)}`);
}

// ---------- правка 5: производные ----------
test('R5 x³ при x₀=100: f″=600, f′=30000', () => {
  const r = deriv('x*x*x', 100);
  near(out(r, F2), 600, 0.0005, 'f″');
  near(out(r, F1), 30000, 0.000005, 'f′');
});

test('R5 ∀x₀: f″(x³)=6x₀ и f′(x³)=3x₀² с точностью показанных знаков', () => {
  for (const x0 of [-1000, -100, -7.5, -1, 0, 0.001, 2, 12.34, 100, 1000, 12345]) {
    const r = deriv('x*x*x', x0);
    near(out(r, F2), 6 * x0, 0.0006 + 1e-9 * Math.abs(x0), `f″ при ${x0}`);
    near(out(r, F1), 3 * x0 * x0, 0.0001 + 1e-9 * x0 * x0, `f′ при ${x0}`);
  }
});

test('R5 1/x при x₀=0: f, f′, f″ «не существует», без чисел вида 1e12', () => {
  const r = deriv('1/x', 0);
  assert.match(dump(r), /не существу/i, dump(r));
  for (const o of r.outputs || []) {
    assert.match(String(o.value), /не существу/i, `${o.label} = ${o.value}`);
  }
});

test('R5 защита: производные из check40 остаются верными', () => {
  const c = deriv('x*x*x', 2);
  near(out(c, F1), 12, 0.000005, "x³ f′(2)"); near(out(c, F2), 12, 0.0005, "x³ f″(2)"); near(out(c, F0), 8, 0.000005, 'x³ f(2)');
  const s = deriv('Math.sin(x)', 1);
  near(out(s, F1), Math.cos(1), 0.000006, "sin f′(1)"); near(out(s, F2), -Math.sin(1), 0.0006, "sin f″(1)");
  const i = deriv('1/x', 2);
  near(out(i, F1), -0.25, 0.000006, "1/x f′(2)"); near(out(i, F2), 0.25, 0.0006, "1/x f″(2)");
});

// ---------- правка 5: интегралы ----------
const diverges = (r, ctx) => { isError(r, ctx); assert.match(r.error, /расходится/i, ctx); };
const value = r => out(r, /∫/);

test('R5 ∫1/x от −1 до 2 → «расходится»', () => diverges(integ('1/x', -1, 2), '[-1;2]'));

test('R5 ∀a<0<b: ∫1/x → «расходится» (и когда узел сетки не попадает в ноль, и при обратных пределах)', () => {
  for (const [a, b] of [[-1, 1], [-3, 7], [-0.001, 1000], [2, -1], [0, 1], [-1, 0]]) diverges(integ('1/x', a, b), `[${a};${b}]`);
});

test('R5 ∫1/x от 1 до 10⁶ → 13,8155', () => near(value(integ('1/x', 1, 1e6)), Math.log(1e6), 0.00005, '[1;1e6]'));

test('R5 защита: ∀a,b одного знака ∫1/x = ln(b/a) (сходящиеся не объявлены расходящимися)', () => {
  for (const [a, b] of [[1, 2], [2, 1], [-2, -1], [0.5, 4], [3, 300], [-10, -0.1]]) {
    near(value(integ('1/x', a, b)), Math.log(b / a), 0.000006, `[${a};${b}]`);
  }
  near(value(integ('1/x', 1, 2)), 0.693147, 0.0000006, '[1;2]');
});

test('R5 защита: обычные интегралы из check40 верны', () => {
  near(value(integ('Math.sin(x)', 0, Math.PI)), 2, 0.000002, 'sin 0..π');
  near(value(integ('x*x', 0, 3)), 9, 0.000002, 'x² 0..3');
  near(value(integ('x*x*x', -1, 1)), 0, 0.000002, 'x³ −1..1');
  near(value(integ('Math.sqrt(x)', 0, 4)), 16 / 3, 0.0001, '√x 0..4');
  near(value(integ('Math.exp(x)', 0, 1)), Math.E - 1, 0.000002, 'eˣ 0..1');
});

// ---------- правка 6 ----------
test('R6 ohms-law 12 В и 0 Ом → понятное объяснение, не прочерк', () => {
  const r = run('ohms-law', { V: 12, I: NaN, R: 0 });
  assert.match(String(r.error || r.note || ''), /нул|замык|0\s*Ом|бесконеч/i, dump(r));
  for (const o of r.outputs || []) assert.ok(!['—', 'Infinity', 'NaN'].includes(W.fmt(o.value)) && String(o.value) !== 'Infinity', `прочерк: ${dump(r)}`);
});

test('R6 защита: ohms-law из check40 (220 В, 48,4 Ом → 4,545 А)', () => {
  near(num(run('ohms-law', { V: 220, I: NaN, R: 48.4 }).outputs[0].value), 220 / 48.4, 0.0005, 'I');
});

test('R6 density: масса −2 кг → error', () => {
  isError(run('density', { m: -2, V: 1, rho: NaN }), 'm=-2, V=1');
  isError(run('density', { m: -2, V: NaN, rho: 1000 }), 'm=-2, rho=1000');
});

test('R6 защита: density из check40 (0,39 кг / 5·10⁻⁵ м³ = 7800)', () => {
  near(num(run('density', { m: 0.39, V: 5e-5, rho: NaN }).outputs[0].value), 7800, 0.01, 'ρ');
});

test('R6 thin-lens без d₀ (dᵢ=0,15, f=0,1) → d₀=0,3 м', () => {
  const r = run('thin-lens', { d0: NaN, di: 0.15, f: 0.1 });
  assert.ok(!r.error, dump(r));
  near(out(r, /d₀|предмет/), 0.3, 1e-4, 'd₀');
});

test('R6 защита: thin-lens из check40 (dᵢ и f рассеивающей)', () => {
  near(out(run('thin-lens', { d0: 0.3, di: NaN, f: 0.1 }), /dᵢ/), 0.15, 1e-4, 'dᵢ');
  near(out(run('thin-lens', { d0: 0.2, di: NaN, f: -0.3 }), /dᵢ/), -0.12, 1e-4, 'dᵢ');
});

test('R6 pythagorean: катет −3 → error', () => {
  isError(run('pythagorean', { a: -3, b: 4, c: NaN }), 'a=-3, b=4');
  isError(run('pythagorean', { a: NaN, b: -3, c: 5 }), 'b=-3, c=5');
});

test('R6 proportion 2/3 = 0/x → «решений нет»', () => {
  const r = run('proportion', { a: 2, b: 3, c: 0 });
  assert.match(String(r.error || r.note || ''), /решени[йя] нет|нет решени/i, dump(r));
  assert.ok(!r.outputs || !r.outputs.length, `показан x: ${dump(r)}`);
});

test('R6 triangle-area: отрицательный размер → error', () => {
  isError(run('triangle-area', { mode: 'bh', x: -3, y: 4, z: NaN }), 'основание −3');
  isError(run('triangle-area', { mode: 'bh', x: 3, y: -4, z: NaN }), 'высота −4');
  isError(run('triangle-area', { mode: 'heron', x: -3, y: 4, z: 5 }), 'сторона −3');
});

test('R6 circle: отрицательный радиус → error', () => isError(run('circle', { r: -7 }), 'r=-7'));

test('R6 loan-payment на 0 лет → error', () => isError(run('loan-payment', { P: 1000000, r: 15, years: 0 }), 'years=0'));

test('R6 защита: верные входы по-прежнему считаются', () => {
  near(out(run('pythagorean', { a: 20, b: 21, c: NaN }), /Гипотенуза/), 29, 1e-4, 'c');
  near(out(run('proportion', { a: 3, b: 5, c: 12 }), /x/), 20, 1e-4, 'x');
  near(out(run('triangle-area', { mode: 'heron', x: 13, y: 14, z: 15 }), /Площадь/), 84, 1e-4, 'S');
  near(out(run('circle', { r: 7 }), /Площадь/), 153.94, 0.005, 'S');
  assert.ok(!run('loan-payment', { P: 1000000, r: 15, years: 20 }).error);
});

// ---------- repair-раунд ----------
test('repair: отрицательная масса → error; отрицательная высота допустима', () => {
  isError(run('kinetic-energy', { m: -2, v: 3 }), 'kinetic m=-2');
  isError(run('potential-energy', { m: -2, h: 3, g: 9.81 }), 'potential m=-2');
  near(out(run('potential-energy', { m: 2, h: -3, g: 10 }), /энергия/), -60, 1e-9, 'h<0');
});

test('repair: snap не съедает малые и большие аргументы', () => {
  const val = (id, vals, re) => out(run(id, vals), re);
  near(val('definite-integral', { fx: 'Math.cos(x)', a: 0, b: 1e-15 }, /∫/), 1e-15, 1e-18, '∫cos');
  near(val('derivative-point', { fx: 'Math.sin(x)', x0: 1e-16 }, F0), 1e-16, 1e-19, 'sin 1e-16');
  for (const x0 of [1e15, -1e15, 1e18]) near(val('derivative-point', { fx: 'Math.sin(x)', x0 }, F0), Math.sin(x0), 1e-3, `sin ${x0}`);
  for (const x0 of [Math.PI, -Math.PI, 2 * Math.PI, 1000 * Math.PI]) assert.strictEqual(val('derivative-point', { fx: 'Math.sin(x)', x0 }, F0), 0, `sin ${x0}`);
  assert.strictEqual(val('derivative-point', { fx: 'Math.cos(x)', x0: Math.PI / 2 }, F0), 0);
  assert.strictEqual(val('definite-integral', { fx: 'Math.cos(x)', a: 0, b: Math.PI }, /∫/), 0);
});

test('repair: thin-lens с d₀<0 поясняет мнимый предмет', () => {
  const r = run('thin-lens', { d0: NaN, di: 0.05, f: 0.1 });
  assert.ok(out(r, /d₀|предмет/) < 0);
  assert.match(r.note, /мнимый предмет \(сходящийся пучок\)/);
  assert.doesNotMatch(run('thin-lens', { d0: NaN, di: 0.15, f: 0.1 }).note, /мнимый предмет/);
});

test('repair: parseNum принимает U+2013 как минус, списки не ломаются', () => {
  assert.strictEqual(W.CE.parseNum('–7'), -7);
  assert.deepStrictEqual([...W.CE.parseList('1, –7; 3,5').values], [1, -7, 3.5]);
  assert.deepStrictEqual([...W.CE.parseList('–1 000 2').values], [-1000, 2]);
});

test('repair: тексты не обещают численные методы', () => {
  const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const files = ['js/calculators/math.js', 'js/calculators/calculators-index.js', 'js/articles/math.js', 'calc/derivative-point.html',
    'calc/definite-integral.html', 'cat/math.html', 'index.html', 'llms.txt'];
  for (const f of files) assert.doesNotMatch(rd(f), /численно(?!го)|Numerical|Симпсон|симпсон|центральн(ой|ая|ую) разност/, f);
});
