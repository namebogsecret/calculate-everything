// Регресс C1, правка 9: единицы полей, перевод в СИ, обозначения ЕГЭ | IB/AP, ввод «3/4» и «2·10³».
// Ожидаемые числа посчитаны руками.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const ctx = { console };
ctx.window = ctx;
ctx.document = { addEventListener() {}, getElementById: () => null, querySelector: () => null };
vm.createContext(ctx);
const dir = 'js/calculators';
for (const f of ['js/app.js', ...fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.js') && f !== 'calculators-index.js').sort().map(f => dir + '/' + f),
  'js/ui/registry-adapter.js', 'js/articles/physics.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
const { CE, CALCS } = ctx;
const norm = s => String(s).replace(/<\/?b>/g, '').replace(/&nbsp;|[\u00a0\u202f]/g, ' ');
const calc = id => CALCS.find(c => c.id === id);
// inp: {V: 9, R: [36, 'кОм'], I: [null, 'мА']} — так же собирает аргументы страница
function run(id, inp, notation = 'ib') {
  const parsed = {}, units = {}, c = calc(id);
  for (const f of c.fields) {
    const raw = inp[f.k];
    if (raw === undefined) { if (f.def !== undefined) parsed[f.k] = Number(f.def); continue; }
    if (!Array.isArray(raw)) { parsed[f.k] = raw; continue; }
    const unit = f.units.find(u => u.u === raw[1]);
    assert.ok(unit, `${id}.${f.k}: нет единицы ${raw[1]}`);
    if (raw[0] !== null) parsed[f.k] = CE.toSI(raw[0], unit.k);
    units[f.k] = { u: unit.u, k: unit.k, x: raw[0] === null ? NaN : raw[0] };
  }
  const r = c.compute(parsed, { notation, units });
  if (r.steps) r.steps = r.steps.map(norm);
  return r;
}
const card = r => { const o = r.outputs.find(o => o.primary); return norm(ctx.fmt(o.value)) + ' ' + o.unit; };
const si = r => { const o = r.outputs.find(o => o.primary); return o.si && norm(ctx.fmt(o.si.value)) + ' ' + o.si.unit; };

test('R9 9 В и 36 кОм → 0,25 мА, «Дано» в единицах ученика, затем перевод', () => {
  const r = run('ohms-law', { V: 9, R: [36, 'кОм'] }, 'ege');
  assert.equal(card(r), '0,25 мА');
  assert.equal(si(r), '2,5·10⁻⁴ А');
  assert.equal(r.steps[0], 'Дано: U = 9 В, R = 36 кОм. Найти: I');
  assert.equal(r.steps[1], 'Переведём в СИ: R = 36 кОм = 36 · 1000 Ом = 36 000 Ом');
  assert.equal(r.steps.at(-1), 'Ответ: I = 2,5·10⁻⁴ А = 0,25 мА');
  assert.ok(r.steps.some(s => s.includes('I = 9 В / 36 000 Ом = 2,5·10⁻⁴ А')));
});
test('R9 выбранная единица пустого поля важнее автоматической; СИ можно выбрать явно', () => {
  assert.equal(card(run('ohms-law', { V: 9, R: [36, 'кОм'], I: [null, 'мкА'] })), '250 мкА');
  const a = run('ohms-law', { V: 9, R: [36, 'кОм'], I: [null, 'А'] });
  assert.equal(card(a), '2,5·10⁻⁴ А');
  assert.equal(si(a), undefined);
  assert.equal(run('ohms-law', { V: 10, R: [3, 'кОм'] }).steps.at(-1), 'Ответ: I ≈ 0,003333 А ≈ 3,333 мА');
});
test('R9 удобное число остаётся в СИ, км/ч и атм сами не появляются', () => {
  assert.equal(card(run('ohms-law', { V: 12, R: 4 })), '3 А');
  assert.equal(card(run('wave', { f: [100, 'МГц'], lam: 3 })), '300 000 000 м/с');
  assert.equal(card(run('pressure', { F: 101325, A: 1 })), '101,33 кПа');
  assert.equal(card(run('pressure', { F: 101325, A: 1, P: [null, 'атм'] })), '1 атм');
});
test('R9 шаги перевода: деление на 3,6, степени десяти, минус в скобках, несколько величин', () => {
  const p = run('projectile', { v0: [60, 'км/ч'], g: 10 });
  assert.match(p.steps[0], /v₀ = 60 км\/ч, α = 45°/);
  assert.equal(p.steps[1], 'Переведём в СИ: v₀ = 60 км/ч = 60 / 3,6 м/с ≈ 16,6667 м/с');
  assert.ok(!/\d,\d{9}/.test(p.steps.join()), p.steps.join('\n'));
  assert.match(run('projectile', { v0: [36, 'км/ч'] }).steps[1], /= 36 \/ 3,6 м\/с = 10 м\/с$/);
  const o = run('electric-power', { V: [-5, 'мВ'], I: [2, 'мкА'] });
  assert.equal(o.steps[1], 'Переведём в СИ: V = -5 мВ = (-5) · 0,001 В = -0,005 В; I = 2 мкА = 2 · 10⁻⁶ А = 2·10⁻⁶ А');
  const d = run('density', { m: [200, 'г'], V: [250, 'см³'], rho: [null, 'г/см³'] });
  assert.equal(card(d), '0,8 г/см³');
  assert.equal(d.steps[0], 'Дано: m = 200 г, V = 250 см³. Найти: ρ');
});
test('R9 все единицы полей: первая — СИ и равна unit, коэффициенты верные', () => {
  const k = { мВ: 1e-3, кВ: 1e3, мА: 1e-3, мкА: 1e-6, кОм: 1e3, МОм: 1e6, мВт: 1e-3, кВт: 1e3, кН: 1e3, г: 1e-3, т: 1e3,
    см: 1e-2, мм: 1e-3, км: 1e3, мкм: 1e-6, нм: 1e-9, 'см²': 1e-4, 'мм²': 1e-6, л: 1e-3, 'см³': 1e-6, 'г/см³': 1000,
    кПа: 1e3, МПа: 1e6, атм: 101325, 'мм рт. ст.': 133.322, кГц: 1e3, МГц: 1e6, 'км/ч': 1 / 3.6, мин: 60, ч: 3600, кДж: 1000, МДж: 1e6 };
  for (const c of CALCS.filter(c => c.cat === 'physics')) for (const f of c.fields) {
    if (!f.units) continue;
    assert.deepEqual([f.units[0].u, f.units[0].k], [f.unit, 1], c.id + f.k);
    for (const u of f.units.slice(1)) assert.ok(Math.abs(k[u.u] / u.k - 1) < 1e-12, `${c.id}.${f.k} ${u.u}`);
  }
  for (const s of ['ohms-law V I R', 'electric-power P V I', 'newton-second F m', 'free-fall h', 'projectile v0', 'potential-energy m h',
    'density m V rho', 'pressure F A P', 'wave v f lam', 'thin-lens d0 di f',
    'kinematics v0 v t s', 'kinetic-energy E m v']) {
    const [id, ...keys] = s.split(' ');
    for (const key of keys) assert.ok(calc(id).fields.find(f => f.k === key).units, `${id}.${key}`);
  }
});
test('R9 обозначения ЕГЭ и IB/AP', () => {
  const v = { d0: [30, 'см'], f: [10, 'см'] };
  const e = run('thin-lens', v, 'ege'), i = run('thin-lens', v, 'ib');
  assert.equal(e.formula, '1⁄F = 1⁄d + 1⁄f');
  assert.equal(i.formula, '1⁄f = 1⁄dₒ + 1⁄dᵢ');
  assert.equal(e.outputs[0].label, 'Расстояние до изображения f');
  assert.match(e.steps[0], /^Дано: F = 10 см, d = 30 см\. Найти: f/);
  assert.ok(e.steps.some(s => s.includes('1/f = 1/F − 1/d → f = F·d / (d − F)')), e.steps.join('\n'));
  assert.doesNotMatch(e.steps.join(), /[₀ᵢₒ]/);
  assert.match(run('thin-lens', { d0: 0.1, f: 0.1 }, 'ege').error, /\(d = F\)/);
  const p = run('pressure', { F: 100, A: 0.5 }, 'ege');
  assert.equal(p.formula, 'p = F ⁄ S');
  assert.equal(p.outputs[0].label, 'Давление p');
  assert.equal(run('electric-power', { P: 100, I: 0.5 }, 'ege').outputs[0].label, 'Напряжение U');
  assert.match(run('ohms-law', { V: 0, R: 0 }, 'ege').error, /U = 0/);
  assert.equal(run('ohms-law', { V: 12, R: 4 }, 'ib').formula, 'V = I · R');
  // без второго аргумента — как раньше
  const old = calc('thin-lens').compute({ d0: 0.3, f: 0.1 });
  assert.equal(old.formula, '1⁄f = 1⁄d₀ + 1⁄dᵢ');
  assert.equal(calc('ohms-law').compute({ V: 9, R: 36000 }).outputs[0].unit, 'А');
});
test('R9 замена символов не портит теги, сущности, функции и слова', () => {
  const m = calc('thin-lens').notation.ege;
  assert.equal(CE.notate(m, '<code class="f">f&gt;0</code> sin(f) dᵢ·d₀ diff'), '<code class="f">F&gt;0</code> sin(F) f·d diff');
  for (const [id, bad] of [['ohms-law', /(?<![A-Za-z])V(?![A-Za-z])/], ['electric-power', /(?<![A-Za-z])V(?![A-Za-z])/],
    ['pressure', /(?<![A-Za-z])[PA](?![A-Za-z])/], ['thin-lens', /d₀|dᵢ/]]) {
    const c = calc(id), all = [c.desc, c.explain, ...c.faq.flatMap(q => [q.q, q.a]), ctx.CE_ARTICLES[id]].join('\n');
    const out = CE.notate(c.notation.ege, all);
    assert.doesNotMatch(out.replace(/<[^>]*>/g, ' '), bad, id);
    assert.deepEqual(out.match(/<[^>]*>/g), all.match(/<[^>]*>/g));
  }
});
test('R9 ввод: дробь и стандартный вид, списки прежние, ошибки короткие', () => {
  for (const [s, x] of [['3/4', 0.75], ['-3/4', -0.75], ['1,5/2', 0.75], ['2·10³', 2000], ['2*10^3', 2000], ['2·10^3', 2000],
    ['2 · 10⁻³', 0.002], ['-2,5·10^-4', -0.00025], ['10^-6', 1e-6], ['6×10²³', 6e23], ['1 000', 1000], ['0,5', 0.5], ['0/5', 0]])
    assert.strictEqual(CE.parseNum(s), x, s);
  for (const s of ['1/0', '0/0', '1/0,0', '/4', '3/', '1/2/3', '2·10', '2·3', '2·10^', 'abc', '', '·10³']) assert.ok(Number.isNaN(CE.parseNum(s)), s);
  assert.match(CE.numError('1/0'), /ноль/);
  assert.match(CE.numError('-'), /Допишите/);
  assert.match(CE.numError('abc'), /не число/);
  assert.match(CE.numError('1e999'), /большое/);
  assert.equal(CE.numError('3/4'), '');
  assert.deepEqual([...CE.parseList('3/4 2').bad], ['3/4']);
});
test('R9 «±» только там, где минус возможен; поле с отрицательной величиной названо', () => {
  const sign = (id, k) => !!calc(id).fields.find(f => f.k === k).sign;
  for (const [id, k] of [['ohms-law', 'V'], ['ohms-law', 'I'], ['newton-second', 'a'], ['kinematics', 'a'], ['quadratic', 'b'], ['thin-lens', 'f'], ['temperature', 'val']]) assert.ok(sign(id, k), id + k);
  for (const [id, k] of [['ohms-law', 'R'], ['newton-second', 'm'], ['kinematics', 't'], ['free-fall', 'h'], ['triangle-area', 'x'], ['bmi', 'w']]) assert.ok(!sign(id, k), id + k);
  assert.equal(run('ohms-law', { V: 5, R: -1 }).field, 'R');
});
test('R9 конечные выходы: для каждой единицы каждого пустого поля ответ пересчитан и записан в последнем шаге', () => {
  const base = { 'ohms-law': { V: 7, I: 3, R: 7 / 3 }, 'electric-power': { P: 21, V: 7, I: 3 }, 'newton-second': { F: 6, m: 2, a: 3 },
    density: { m: 2, V: 4, rho: 0.5 }, pressure: { F: 8, A: 2, P: 4 }, wave: { v: 6, f: 2, lam: 3 }, 'thin-lens': { d0: 0.3, di: 0.6, f: 0.2 } };
  for (const id in base) for (const f of calc(id).fields) for (const u of f.units || []) {
    const inp = { ...base[id], [f.k]: [null, u.u] }, r = run(id, inp), o = r.outputs[0];
    assert.equal(o.unit, u.u, id + f.k);
    assert.ok(Math.abs(o.value * u.k / base[id][f.k] - 1) < 1e-9, `${id}.${f.k} ${u.u}: ${o.value}`);
    assert.ok(r.steps.at(-1).includes(norm(ctx.fmt(o.value)) + ' ' + u.u), r.steps.at(-1));
  }
});
test('R9 кинетическая энергия: ответ в выбранной и в удобной единице, ошибка у поля', () => {
  const r = run('kinetic-energy', { m: [1, 'т'], v: [72, 'км/ч'], E: [null, 'кДж'] });
  assert.deepEqual([card(r), si(r)], ['200 кДж', '200 000 Дж']);
  assert.match(r.steps[r.steps.length - 1], /^Ответ: E = 200 000 Дж = 200 кДж$/);
  assert.equal(card(run('kinetic-energy', { m: [1, 'т'], v: 20 })), '200 кДж');
  assert.equal(card(run('kinetic-energy', { m: 2, v: 3 })), '9 Дж');
  assert.equal(card(run('kinetic-energy', { m: [null, 'г'], v: 2, E: 1 })), '500 г');
  assert.equal(card(run('kinetic-energy', { m: 2, v: [null, 'км/ч'], E: 100 })), '36 км/ч');
  for (const [id, v, key] of [['kinetic-energy', { m: -1, v: 2 }, 'm'], ['kinetic-energy', { m: 1, E: -2 }, 'E'], ['kinematics', { v0: 1, a: 1, t: -1 }, 't']])
    assert.equal(run(id, v).field, key, `${id}: поле ошибки`);
});
