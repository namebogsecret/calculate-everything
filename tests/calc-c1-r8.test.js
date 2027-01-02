// Регресс C1, правка 8: «решение с числами ученика» у всех 40 калькуляторов физики, математики и статистики.
// Числа в проверках посчитаны руками, не взяты из кода сайта.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const dom = {};                                  // значения текстовых полей derivative-symbolic
function load() {
  const ctx = { console };
  ctx.window = ctx;
  ctx.document = { addEventListener() {}, getElementById: id => (id in dom ? { value: dom[id] } : null), querySelector: () => null };
  vm.createContext(ctx);
  const dir = 'js/calculators';
  const files = ['js/app.js',
    ...fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.js') && f !== 'calculators-index.js').sort().map(f => dir + '/' + f),
    'js/ui/registry-adapter.js'];
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  // CAS грузится тегом <script>; здесь — тем же файлом с диска
  ctx.CE.loadScript = async src => { if (!ctx.math) vm.runInContext(fs.readFileSync(path.join(ROOT, src), 'utf8'), ctx); };
  return ctx;
}
const W = load();
const norm = s => String(s).replace(/<\/?(b|sup)>/g, '').replace(/&nbsp;|[\u00a0\u202f]/g, ' ');
const run = (id, vals) => W.CALCS.find(c => c.id === id).compute(vals);

// Общие требования: шаги есть, ответ в последнем шаге дословно равен карточке, без NaN/undefined и чужих тегов
function check(id, vals, res) {
  const r = res || run(id, vals), ctx = `${id} ${JSON.stringify(vals)}`;
  assert.ok(!r.error && Array.isArray(r.steps) && r.steps.length >= 3, `${ctx}: нет шагов: ${JSON.stringify(r)}`);
  const all = r.steps.map(norm), text = all.join('\n');
  assert.doesNotMatch(text, /NaN|undefined|null|Infinity|\[object|∞/, ctx);
  assert.doesNotMatch(r.steps.join('\n').replace(/<\/?(b|sup)>|<br>/g, ''), /[<>]/, `${ctx}: неэкранированный HTML`);
  assert.doesNotMatch(text, /[·/+−^√]\s*-\d/, `${ctx}: минус без скобок\n${text}`);
  const last = all[all.length - 1];
  assert.match(last, /^Ответ: /, ctx);
  for (const o of r.outputs.filter(o => o.primary)) {
    const shown = norm(typeof o.value === 'number' ? W.fmt(o.value) : o.value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    assert.ok(last.includes(' ' + shown), `${ctx}: в ответе нет «${shown}» (${o.label}): ${last}`);
  }
  return text;
}
const has = (id, vals, ...parts) => {
  const text = check(id, vals);
  for (const p of parts) assert.ok(text.includes(p), `${id} ${JSON.stringify(vals)}: нет «${p}» в\n${text}`);
};
const none = (id, vals) => assert.ok(!(run(id, vals).steps || []).length, `${id} ${JSON.stringify(vals)}: шаги при отсутствии ответа`);

// ---------- физика ----------
test('R8 закон Ома: три искомых, минус в скобках, ошибки без шагов', () => {
  has('ohms-law', { V: 12, R: 4 }, 'V = I · R', 'I = V / R', 'I = 12 В / 4 Ом = 3 А');
  has('ohms-law', { I: -2, R: 5 }, 'V = (-2) А · 5 Ом = -10 В');
  has('ohms-law', { V: 10, I: 3 }, 'R = V / I', 'R = 10 В / 3 А ≈ 3,333 Ом');
  has('ohms-law', { I: 0.00012345, R: 2 }, '(1,2345·10⁻⁴) А', '2,469·10⁻⁴ В');
  none('ohms-law', { V: 5, R: 0 });
  none('ohms-law', { V: 5 });
  none('ohms-law', { V: 1, I: 1, R: 1 });
});
test('R8 мощность, Ньютон, волна: все искомые', () => {
  has('electric-power', { V: 220, I: 2 }, 'P = 220 В · 2 А = 440 Вт');
  has('electric-power', { P: 100, I: 0.5 }, 'V = P / I', 'V = 100 Вт / 0,5 А = 200 В');
  has('electric-power', { P: 100, V: 200 }, 'I = P / V', '= 0,5 А');
  has('newton-second', { m: 2, a: -3 }, 'F = 2 кг · (-3) м/с² = -6 Н');
  has('newton-second', { F: -10, m: 4 }, 'a = (-10) Н / 4 кг = -2,5 м/с²');
  has('newton-second', { F: 10, a: 4 }, 'm = F / a', 'm = 10 Н / (4 м/с²) = 2,5 кг');
  has('wave', { v: 340, f: 170 }, 'λ = v / f', 'λ = (340 м/с) / 170 Гц = 2 м');
  has('wave', { v: 340, lam: 2 }, 'f = v / λ', '= 170 Гц');
  has('wave', { f: 50, lam: 3 }, 'v = 50 Гц · 3 м = 150 м/с');
});
test('R8 плотность и давление: формула учебника ρ = m/V, P = F/A', () => {
  has('density', { m: 2, V: 4 }, 'ρ = m / V', 'ρ = 2 кг / 4 м³ = 0,5 кг/м³');
  has('density', { rho: 1000, V: 0.5 }, 'm = ρ · V', '= 500 кг');
  has('density', { rho: 800, m: 4 }, 'V = m / ρ', 'V = 4 кг / (800 кг/м³) = 0,005 м³');
  has('pressure', { F: 100, A: 0.5 }, 'P = F / A', 'P = 100 Н / 0,5 м² = 200 Па');
  has('pressure', { P: 200, A: 0.5 }, 'F = P · A', '= 100 Н');
  has('pressure', { F: 100, P: 200 }, 'A = F / P', '= 0,5 м²');
});
test('R8 бросок, потенциальная энергия', () => {
  has('projectile', { v0: 20, ang: 45, g: 10 }, 'sin(2·45°) = 1', 'R = (20 м/с)² · 1 / (10 м/с²) = 40 м', '= 10 м', 'T = 2 · 20 м/с · 0,707107');
  has('projectile', { v0: 20, ang: 90, g: 10 }, 'sin(2·90°) = 0', '= 0 м', '= 4 с');
  has('potential-energy', { m: 2, h: -3, g: 10 }, 'E = m·g·h', 'E = 2 кг · 10 м/с² · (-3) м = -60 Дж');
});
test('R8 тонкая линза: f, dᵢ, d₀', () => {
  has('thin-lens', { d0: 0.3, di: 0.6 }, 'f = d₀·dᵢ / (d₀ + dᵢ)', '0,3 м · 0,6 м / (0,3 м + 0,6 м) = 0,2 м', '−0,6 / 0,3 = -2');
  has('thin-lens', { d0: 0.3, f: 0.1 }, 'dᵢ = f·d₀ / (d₀ − f)', '= 0,15 м', '= -0,5');
  has('thin-lens', { di: 0.5, f: -0.5 }, 'd₀ = f·dᵢ / (dᵢ − f)', '(-0,5) м · 0,5 м / (0,5 м − (-0,5) м) = -0,25 м', '−0,5 / (-0,25) = 2');
  none('thin-lens', { d0: 0.1, f: 0.1 });
});
