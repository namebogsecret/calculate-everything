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

// ---------- математика ----------
test('R8 квадратное уравнение: D>0 (квадрат и нет), D=0, D<0, a=0, a=b=0', () => {
  has('quadratic', { a: 1, b: -3, c: 2 }, 'D = b² − 4ac', 'D = (-3)² − 4·1·2 = 9 − 8 = 1', 'x₁ = (−b + √D) / (2a) = (−(-3) + 1) / (2·1) = 2', '= 1');
  has('quadratic', { a: 10, b: -9, c: 1.4 }, '= 7/10 = 0,7', '= 1/5 = 0,2');
  has('quadratic', { a: 1, b: -3, c: 1 }, '√5', '≈ 2,618', '≈ 0,382');
  has('quadratic', { a: 4, b: 4, c: 1 }, 'D = 0', 'x = −4 / (2·4) = -1/2 = -0,5');
  has('quadratic', { a: -1, b: 2, c: -5 }, 'D &lt; 0', '4·(-1)·(-5)', '1 + 2i');
  has('quadratic', { a: 0, b: 2, c: -6 }, 'x = −c/b', 'x = −(-6) / 2 = 3');
  none('quadratic', { a: 0, b: 0, c: 1 });
});
test('R8 проценты: три режима', () => {
  has('percentage', { mode: 'of', a: 20, b: -150 }, 'X/100 · Y', '20/100 · (-150) = -30');
  has('percentage', { mode: 'is', a: 30, b: 150 }, '30/150 · 100% = 20 %');
  has('percentage', { mode: 'chg', a: -5, b: -8 }, '(-8 − (-5))/(-5) · 100% = 60 %');
  none('percentage', { mode: 'is', a: 3, b: 0 });
});
test('R8 геометрия: Пифагор, треугольник, круг', () => {
  has('pythagorean', { a: 3, b: 4 }, 'c = √(3² + 4²) = √25 = 5');
  has('pythagorean', { b: 5, c: 13 }, 'a = √(c² − b²)', '√(13² − 5²) = √144 = 12');
  has('pythagorean', { a: 5, c: 13 }, 'b = √(c² − a²)', '= 12');
  none('pythagorean', { a: 5, c: 4 });
  has('triangle-area', { mode: 'bh', x: 3, y: 5 }, 'S = ½ · 3 · 5 = 7,5');
  has('triangle-area', { mode: 'heron', x: 3, y: 4, z: 5 }, '= 6', '√(6·(6 − 3)·(6 − 4)·(6 − 5)) = √36 = 6');
  none('triangle-area', { mode: 'heron', x: 1, y: 1, z: 5 });
  has('circle', { r: 3 }, 'S = π·3² = 9π ≈ 28,27', 'C = 2·π·3 = 6π ≈ 18,85', 'd = 2·3 = 6');
  has('circle', { r: 1 }, '= π ≈ 3,142');
  has('circle', { r: 0 }, 'S = π·0² = 0');
});
test('R8 НОД/НОК: алгоритм Евклида строками', () => {
  has('gcd-lcm', { a: 36, b: -48 }, '48 = 36·1 + 12<br>36 = 12·3 + 0', '36·48 / 12 = 144');
  has('gcd-lcm', { a: 0, b: 5 }, 'НОД = 5', 'НОК = 0');
  const long = check('gcd-lcm', { a: 121393, b: 196418 });
  assert.ok(long.split('<br>').length <= 13, 'длинный Евклид не сокращён');
  assert.match(long, /…/);
});
test('R8 логарифм, комбинаторика, пропорция, степень', () => {
  has('logarithm', { x: 8, base: 2 }, 'log_b(x) = ln x / ln b', '2,079442 / 0,693147 = 3');
  has('logarithm', { x: 0.5, base: 10 }, '(-0,693147) / 2,302585 ≈ -0,301');
  none('logarithm', { x: -1, base: 10 });
  has('combinatorics', { n: 5, r: 2 }, '5! = 1·2·3·4·5 = 120', 'C(5,2) = 5!/(2!·3!) = 120/(2·6) = 10', 'A(5,2) = 5!/3! = 120/6 = 20');
  has('combinatorics', { n: 0 }, '0! = 1');
  has('combinatorics', { n: 20, r: 17 }, '…', '= 1 140');
  has('proportion', { a: -2, b: 3, c: 4 }, 'a·x = b·c', 'x = 3·4/(-2) = 12/(-2) = -6');
  none('proportion', { a: 0, b: 3, c: 4 });
  has('power-root', { x: -2, n: 3 }, '(-2)·(-2)·(-2) = -8', '≈ -1,26');
  has('power-root', { x: 2, n: -2 }, '= 0,25', '≈ 0,7071');
  has('power-root', { x: -3, n: 0 }, '= 1');
  none('power-root', { x: 0, n: -1 });
});
test('R8 дроби: четыре действия, сокращение, десятичные', () => {
  const f = o => ({ a: 1, b: 2, c: 1, d: 3, op: 'add', ...o });
  has('fractions', f(), '(1·3 + 1·2)/(2·3) = 5/6', '≈ 0,833333');
  has('fractions', f({ op: 'sub', a: -1 }), '((-1)·3 − 1·2)/(2·3) = (-5)/6');
  has('fractions', f({ op: 'mul', a: 1.5 }), '15/20 · 1/3', 'НОД = 15: 15/60 = 1/4');
  has('fractions', f({ op: 'div', c: -1 }), '(1·3)/(2·(-1)) = 3/(-2)', '-3/2');
  none('fractions', f({ b: 0 }));
});
test('R8 линейное уравнение', () => {
  has('linear-equation', { a: 2, b: -6 }, '2·x + (-6) = 0', 'x = −b/a', 'x = −(-6) / 2 = 3');
  has('linear-equation', { a: -3, b: 1 }, 'x = −1 / (-3) ≈ 0,3333');
  none('linear-equation', { a: 0, b: 1 });
});
test('R8 производная в точке: все функции списка', () => {
  has('derivative-point', { fx: 'x*x*x', x0: -2 }, "f′(x) = 3x²", 'f′(x₀) = 3·(-2)² = 12', 'f″(x₀) = 6·(-2) = -12');
  has('derivative-point', { fx: 'x*x', x0: 3 }, '2·3 = 6');
  has('derivative-point', { fx: 'Math.log(x)', x0: 2 }, '1/2 = 0,5', '−1/2² = -0,25');
  has('derivative-point', { fx: '1/x', x0: -2 }, '−1/(-2)² = -0,25', '2/(-2)³ = -0,25');
  has('derivative-point', { fx: 'Math.sqrt(x)', x0: 4 }, '1/(2·√4) = 0,25');
  has('derivative-point', { fx: 'Math.sin(x)', x0: 0 }, 'cos 0 = 1');
  has('derivative-point', { fx: 'Math.cos(x)', x0: 0 }, '−cos 0 = -1');
  has('derivative-point', { fx: 'Math.exp(x)', x0: 0 }, 'e^0 = 1');
  none('derivative-point', { fx: '1/x', x0: 0 });
});
test('R8 интеграл: F(b) − F(a) у всех функций списка', () => {
  has('definite-integral', { fx: 'x*x', a: 0, b: 3 }, 'F(x) = x³/3', '3³/3 = 9', '9 − 0 = 9');
  has('definite-integral', { fx: 'x*x*x', a: -2, b: 0 }, '(-2)⁴/4 = 4', '0 − 4 = -4');
  has('definite-integral', { fx: 'Math.sin(x)', a: 0, b: Math.PI }, '1 − (-1) = 2');
  has('definite-integral', { fx: 'Math.cos(x)', a: 0, b: 1 }, '≈ 0,841471');
  has('definite-integral', { fx: 'Math.exp(x)', a: 0, b: 1 }, '≈ 1,718282');
  has('definite-integral', { fx: '1/x', a: -1, b: -2 }, 'ln|-2| ≈ 0,693147');
  has('definite-integral', { fx: 'Math.sqrt(x)', a: 1, b: 4 }, '≈ 4,666667');
  has('definite-integral', { fx: 'x*x', a: 2, b: 2 }, '= 0');
  none('definite-integral', { fx: '1/x', a: -1, b: 1 });
});
const sym = async (expr, vr = 'x', x0 = NaN) => {
  Object.assign(dom, { in_expr: expr, in_vr: vr });
  return W.CEnorm(await run('derivative-symbolic', { expr, vr, x0 }));
};
test('R8 символьная производная: правила, подстановка точки', async () => {
  const t = check('derivative-symbolic', 'x^2*sin(x)', await sym('x^2*sin(x)', 'x', -1));
  assert.match(t, /произведения/); assert.match(t, /степени/); assert.match(t, /Подставим x = -1/);
  assert.match(check('derivative-symbolic', 'x^2', await sym('x^2')), /f′\(x\) = 2 \* x/);
  assert.match(check('derivative-symbolic', 'sin(x^2)', await sym('sin(x^2)')), /сложной функции/);
});
test('R8 экранирование: пользовательский текст не попадает в шаги и формулу как HTML', async () => {
  let seen = 0;
  for (const e of ['"<img src=x onerror=alert(1)>"*x', 'x + "<b>&"', 'x*(1<2)', 'x+"<script>1</script>"']) {
    const r = await sym(e);
    if (r.error) continue;
    seen++;
    const html = [...(r.steps || []), r.formula].join('\n').replace(/<\/?b>(?!&)/g, '');
    assert.doesNotMatch(html, /<(img|script)|onerror=[^&]*>/, `${e}: ${html}`);
    assert.match(html, /&lt;/, `${e}: ${html}`);
  }
  assert.ok(seen > 0, 'ни одно выражение с HTML не дошло до шагов — тест ничего не проверил');
  assert.strictEqual(W.CE.step.esc('<a href="x">&'), '&lt;a href=&quot;x&quot;&gt;&amp;');
});
