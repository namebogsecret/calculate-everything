// Репро-тесты C1 (ТЗ «10 правок», строки 1–4). Чистая логика: форматтеры, квадратное, доверительный интервал.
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
const calc = id => W.CALCS.find(c => c.id === id);
const run = (id, vals) => calc(id).compute(vals);
const shown = o => String(typeof o.value === 'number' ? W.fmt(o.value) : o.value);

// ---------- правка 4: значащие цифры ----------
const FORMATTERS = { 'window.fmt': x => W.fmt(x), 'CE.fmt': x => W.CE.fmt(x) };
const BAD_EXP = /\d[eE][+-]?\d|\^/;
// обратный разбор «3,351·10⁻⁵» / «1 234,5» в число
function unfmt(s) {
  const sup = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  s = String(s).replace(/[\s\u00a0\u202f]/g, '').replace(/−|⁻/g, '-').replace(/⁺/g, '')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, d => sup.indexOf(d)).replace(',', '.');
  const m = s.match(/^(-?[\d.]*?)[·×]?10(-\d+|\d+)$/);
  if (/[·×]10/.test(s) && m) return Number(m[1]) * 10 ** Number(m[2]);
  return Number(s);
}
// детерминированный ГПСЧ, чтобы контрпример воспроизводился
function* samples(n) {
  let s = 12345;
  const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
  for (const x of [2.5e-4, 9 / 36000, 3.351032163829113e-5, 3.167124183311986e-5, 7.4506e-9, 1e14, 1.5e-7, 9.9999e-5, 1e-300, 1e300, 123456.789, 1e9]) yield x;
  for (let i = 0; i < n; i++) yield (r() < 0.5 ? -1 : 1) * (1 + 9 * r()) * 10 ** Math.floor(r() * 40 - 20);
}

test('R4 примеры ТЗ: 2,5·10⁻⁴, 3,351·10⁻⁵, 3,17·10⁻⁵ (оба форматтера)', () => {
  for (const [name, f] of Object.entries(FORMATTERS)) {
    assert.equal(f(9 / 36000), '2,5·10⁻⁴', name);
    assert.match(f(4 / 3 * Math.PI * 0.02 ** 3), /^3,351·10⁻⁵$/, name);
    assert.match(f(3.167124183311986e-5), /^3,1(7|67\d*)·10⁻⁵$/, name);
  }
});

test('R4 ∀x≠0: без «e-9» и «10^+14», значение сохранено (отн. погрешность ≤1e-3)', () => {
  for (const [name, f] of Object.entries(FORMATTERS)) {
    for (const x of samples(2000)) {
      const s = f(x);
      assert.doesNotMatch(s, BAD_EXP, `${name}(${x}) = ${s}`);
      const back = unfmt(s);
      assert.ok(Math.abs(back - x) <= Math.abs(x) * 1e-3, `${name}(${x}) = «${s}» → ${back}`);
    }
  }
});

test('R4 ∀x≠0, ∀digits: ненулевое число никогда не показано нулём', () => {
  for (const x of samples(500)) {
    for (let d = 0; d <= 6; d++) {
      for (const [name, s] of [['CE.fmt', W.CE.fmt(x, d)], ['window.fmt', W.fmt(x, d)]]) {
        assert.ok(unfmt(s.replace(/[\s\u00a0\u202f]/g, '')) !== 0, `${name}(${x}, ${d}) = «${s}»`);
        assert.doesNotMatch(s, BAD_EXP, `${name}(${x}, ${d}) = «${s}»`);
      }
    }
  }
});

test('R4 ноль остаётся «0»', () => {
  assert.equal(W.fmt(0), '0');
  assert.equal(W.CE.fmt(0), '0');
});

// ---------- правка 3: точная арифметика ----------
test('R3 все 99 уравнений (x−p)²=0, p=0,1…9,9: D = 0 и один корень', () => {
  const bad = [];
  for (let k = 1; k <= 99; k++) {
    // числа ровно как их введёт пользователь: «−1.4» и «0.49»
    const b = Number((-2 * k / 10).toFixed(1)), c = Number((k * k / 100).toFixed(2));
    const res = run('quadratic', { a: 1, b, c });
    const D = res.outputs.find(o => /Дискриминант/.test(o.label));
    const roots = res.outputs.filter(o => o !== D);
    if (unfmt(shown(D)) !== 0 || roots.length !== 1) bad.push(`p=${k / 10}: D=${shown(D)}, корней ${roots.length}`);
  }
  assert.deepEqual(bad, [], `ошибочных: ${bad.length}/99`);
});

test('R3 −x²−1=0 → ±i, без «+ −1i»', () => {
  const roots = run('quadratic', { a: -1, b: 0, c: -1 }).outputs.filter(o => !/Дискриминант/.test(o.label)).map(shown);
  const all = roots.join(' | ');
  assert.doesNotMatch(all, /[+−-]\s*[−-]/, all);
  const plus = roots.some(s => /±\s*1?i/.test(s) || /^(0\s*\+\s*)?1?i$/.test(s.trim()));
  const minus = roots.some(s => /±\s*1?i/.test(s) || /^(0\s*)?[−-]\s*1?i$/.test(s.trim()));
  assert.ok(plus && minus, all);
});

test('R3 корень показан и дробью 7/10, и числом 0,7', () => {
  const res = run('quadratic', { a: 1, b: -1.4, c: 0.49 });
  const all = res.outputs.map(o => `${o.label} ${shown(o)}`).join(' | ') + ' ' + (res.note || '');
  assert.match(all, /7\s*\/\s*10/, all);
  assert.match(all, /(^|[^\d])0,7($|[^\d])/, all);
});

// ---------- правка 1: трактовка доверительного интервала ----------
test('R1 доверительный интервал: нет «с вероятностью 95% лежит», есть трактовка из FAQ', () => {
  const note = run('confidence-interval', { mean: 100, sd: 15, n: 36, conf: 95 }).note;
  assert.doesNotMatch(note, /с вероятностью[^.\[]*лежит/i);
  assert.match(note, /накро/i, note); // FAQ: «около 95% таких интервалов накроют истинное среднее»
});
