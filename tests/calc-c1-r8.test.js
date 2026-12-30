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

// ---------- статистика ----------
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join(' ');
test('R8 описательная статистика: сумма, медиана, отклонения, s и σ', () => {
  has('descriptive', { data: '4 8 15 16 23 42' }, '4 + 8 + 15 + 16 + 23 + 42 = 108', '108/6 = 18', '(15 + 16)/2 = 15,5', '(4 − 18)²', '= 910', '910/(6 − 1) = 182');
  has('descriptive', { data: '-3 1 1 2 2' }, '(-3) + 1 + 1 + 2 + 2 = 3', 'число № 3: медиана = 1', '2 − (-3) = 5', '(-3 − 0,6)²', '1; 2');
  has('descriptive', { data: '7' }, 'x̄ = 7/1 = 7', 'σ = 0');
  const long = check('descriptive', { data: seq(200, i => i) });
  assert.match(long, /…/);
  assert.ok(long.split(')²').length <= 20 && long.length < 2500, 'длинный список не сокращён');
});
test('R8 z-оценка, нормальное распределение: обе границы, правый хвост, одна граница', () => {
  has('z-score', { x: -3, mean: -1, sd: 4 }, 'z = (x − μ)/σ', '(-3 − (-1))/4 = (-2)/4 = -0,5', '30,85 %');
  none('z-score', { x: 1, mean: 1, sd: 0 });
  has('normal-prob', { mean: 0, sd: 1, a: -1, b: 1 }, '0,841345 − 0,158655 ≈ 0,6827', '68,27 %');
  has('normal-prob', { mean: 0, sd: 1, a: 2, b: 1 }, 'Φ(-1) − Φ(-2)', '≈ 0,1359');
  has('normal-prob', { mean: -5, sd: 2, a: -8 }, 'z = (-8 − (-5))/2 = -1,5', '≈ 0,0668', '≈ 0,9332');
  has('normal-prob', { mean: 0, sd: 1, b: 0 }, 'Φ(0) ≈ 0,5');
});
test('R8 доверительный интервал', () => {
  has('confidence-interval', { mean: 50, sd: 10, n: 100, conf: 95 }, '= 0,975 → z ≈ 1,96', 'SE = 10/√100 = 1', '50 − 1,959964 ≈ 48,04', '50 + 1,959964 ≈ 51,96');
  has('confidence-interval', { mean: -5, sd: 2, n: 4, conf: 90 }, 'SE = 2/√4 = 1', '-5 − 1,644854 ≈ -6,6449');
});
test('R8 корреляция и регрессия: средние, таблица ≤ 15 строк, подстановка', () => {
  const d = { x: '1 2 3 4 5', y: '2 4 5 4 6' };
  has('correlation', d, 'x̄ = (1 + 2 + 3 + 4 + 5)/5 = 3', '= 4,2', 'x−x̄ = -2; y−ȳ = -2,2; (x−x̄)(y−ȳ) = 4,4', '8 / √(10·8,8) ≈ 0,8528');
  has('linear-regression', { ...d, predict: -6 }, 'a = 8 / 10 = 0,8', 'b = 4,2 − 0,8·3 = 1,8', 'y(-6) = 0,8·(-6) + 1,8 = -3');
  has('linear-regression', { x: '1 2 3', y: '5 5 5', predict: NaN }, 'R² = 1', 'b = 5 − 0·2 = 5');
  for (const id of ['correlation', 'linear-regression']) {
    const t = check(id, { x: seq(60, i => i), y: seq(60, i => 2 * i + (i % 3)), predict: NaN });
    assert.ok(t.split('<br>').length - 1 <= 15, `${id}: таблица длиннее 15 строк`);
    none(id, { x: '1 1 1', y: '1 2 3', predict: NaN });
  }
});
test('R8 биномиальная: обычный случай, края p, большие n', () => {
  has('binomial', { n: 10, k: 3, p: 0.5 }, 'C(10,3) = 10!/(3!·7!) = 120', '120 · 0,125 · 0,007813 ≈ 0,11719', '≈ 0,17188', '≈ 0,94531', '10·0,5 = 5');
  has('binomial', { n: 5, k: 0, p: 0.3 }, 'P(X ≤ 0) = P(X = 0) = 0,16807');
  has('binomial', { n: 5, k: 5, p: 1 }, '= 1');
  has('binomial', { n: 1000, k: 500, p: 0.5 }, '…', '≈ 0,02523');
  has('binomial', { n: 1000, k: 300, p: 0.05 }, '0,05300 · 0,95700 ≈');
});

// ---------- находки ревью: старые шаги, HTML в formula, несходящаяся запись ----------
test('R8 физика: энергия, кинематика, падение — «Дано», единицы, скобки, «Ответ»', () => {
  has('kinetic-energy', { m: 2, v: -3 }, 'Дано: m = 2 кг, v = -3 м/с', 'E = 2 кг · (-3 м/с)² / 2 = 9 Дж', 'Ответ: E = 9 Дж');
  has('kinetic-energy', { m: 2, v: 0.00025 }, '(2,5·10⁻⁴ м/с)²', '6,25·10⁻⁸ Дж');
  has('kinematics', { v0: 10, a: -2, t: 3 }, 'v = 10 м/с + (-2) м/с² · 3 с = 4 м/с', 's = 10 м/с · 3 с + (-2) м/с² · (3 с)² / 2 = 21 м', 'не меняет направления', 'ℓ = |s| = 21 м');
  has('kinematics', { v0: 10, a: -2, t: 7 }, 't₁ = −v₀/a = −10 м/с / ((-2) м/с²) = 5 с', 's₁ = −v₀²/(2a) = −(10 м/с)² / (2 · (-2) м/с²) = 25 м', '|25| + |21 − 25| = 29 м', 'ℓ = 29 м');
  has('kinematics', { v0: -10, a: 2, t: 15 }, 's₁ = −v₀²/(2a) = −(-10 м/с)² / (2 · 2 м/с²) = -25 м', '|-25| + |75 − (-25)| = 125 м');
  has('kinematics', { v0: 0, a: 0, t: 0 }, 'v = 0 м/с');
  has('free-fall', { h: 20, g: 10 }, 't = √(2h/g)', 't = √(2 · 20 м / (10 м/с²)) = 2 с', 'v = g·t = √(2gh) = √(2 · 10 м/с² · 20 м) = 20 м/с');
  has('free-fall', { h: 0, g: 9.81 }, '= 0 с');
});
test('R8 объёмные тела: «Дано», подстановка со скобками, «Ответ»', () => {
  has('sphere', { r: 3 }, 'Дано: r = 3 ед.', 'V = 4/3·π·3³ = 36π ≈ 113,0973 ед.³', 'S = 4·π·3² = 36π', 'd = 2·3 = 6 ед.');
  has('cube', { a: 0.00025 }, 'V = (2,5·10⁻⁴)³ ≈ 1,563·10⁻¹¹ ед.³', 'S = 6·(2,5·10⁻⁴)² = 3,75·10⁻⁷');
  has('cube', { a: 2 }, 'V = 2³ = 8 ед.³', 'd = 2·√3 ≈ 3,4641 ед.');
  has('cylinder', { r: 3, h: 4 }, 'V = π·3²·4 = 36π', 'Sбок = 2·π·3·4 = 24π', 'Sполн = 2·π·3·(3 + 4) = 42π');
  has('cone', { r: 3, h: 4 }, 'l = √(3² + 4²) = √25 = 5 ед.', 'V = 1/3·π·3²·4 = 12π', 'Sбок = π·3·5 = 15π', 'Sполн = π·3·(3 + 5) = 24π');
  has('rectangular-box', { a: 2, b: 3, c: 6 }, 'V = 2·3·6 = 36 ед.³', 'S = 2·(2·3 + 3·6 + 2·6) = 72 ед.²', 'd = √(2² + 3² + 6²) = √49 = 7 ед.');
  has('pyramid', { a: 6, h: 4 }, 'V = 6²·4/3 = 48 ед.³', 'm = √(4² + (6/2)²) = √25 = 5 ед.', 'Sбок = 2·6·5 = 60 ед.²', 'Sполн = 6² + 2·6·5 = 96 ед.²');
  for (const id of ['sphere', 'cube', 'cylinder', 'cone', 'rectangular-box', 'pyramid'])
    for (const x of [0.00025, 0.37, 12345.678])
      assert.doesNotMatch(check(id, { r: x, a: x, h: x, b: x, c: x }), /10[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+[²³](?![⁰-⁹)])\s*[·+/=≈]/, `${id}: степень без скобок`);
});
test('R8 нормальное распределение: formula с одной границей не обрезается', () => {
  assert.match(run('normal-prob', { mean: 0, sd: 1, a: 1, b: NaN }).formula, /^P\(X &lt; x\) = Φ/);
});
test('R8 биномиальная: малый хвост P(X ≥ k) — суммой, а не через 1 − 1', () => {
  // 10 испытаний, p = 0,1: P(8) = 45·10⁻⁸·0,81; P(9) = 9·10⁻⁹; P(10) = 10⁻¹⁰
  has('binomial', { n: 10, k: 8, p: 0.1 }, 'P(X ≥ 8) = P(8) + … + P(10) = (3,645·10⁻⁷) + (9·10⁻⁹) + (1·10⁻¹⁰) = 3,736·10⁻⁷');
  // ничья при округлении (1/64 = 0,015625) не должна убирать строку
  for (let n = 1; n <= 12; n++) for (let k = 0; k <= n; k++) {
    const r = run('binomial', { n, k, p: 0.5 }), shown = norm(r.outputs[2].value);
    assert.ok(r.steps.map(norm).some(s => s.startsWith(`P(X ≥ ${k}) = `) && s.endsWith(' ' + shown)), `n=${n} k=${k}: нет P(X ≥ k) … ${shown}\n${r.steps.join('\n')}`);
  }
  has('binomial', { n: 5, k: 5, p: 0.5 }, 'P(X ≥ 5) = P(X = 5) = 0,03125');
  assert.ok(check('binomial', { n: 100, k: 30, p: 0.15 }).split('P(X ≥ 30)')[1].includes('…'));
  assert.doesNotMatch(check('binomial', { n: 20, k: 15, p: 0.3 }), /1 − 1 /);
});
test('R8 комбинаторика: большие факториалы сокращаются, а не делятся округлёнными', () => {
  has('combinatorics', { n: 52, r: 5 }, 'C(52,5) = 52!/(5!·47!) = 52·51·50·49·48/5! = 2 598 960', 'A(52,5) = 52!/47! = 52·51·50·49·48 = 311 875 200', '≈ 8,066·10⁶⁷');
  has('combinatorics', { n: 52, r: 47 }, 'C(52,47) = 52!/(47!·5!) = 52·51·50·49·48/5! = 2 598 960');
  has('combinatorics', { n: 100, r: 0 }, 'C(100,0) = 100!/(0!·100!) = 1', 'A(100,0) = 100!/100! = 1');
  has('combinatorics', { n: 100, r: 50 }, '100·99·98·97·96·95·94·…·51/50! ≈ 1,009·10²⁹');
  // точно C(56,24) = 4 355 031 703 297 275, карточка в double даёт …276 — значит «≈»
  has('combinatorics', { n: 56, r: 24 }, '/24! ≈ 4 355', 'C(n,r) ≈ 4 355');
  assert.doesNotMatch(check('combinatorics', { n: 52, r: 5 }), /10⁶⁷\)?\//);
});

// ---------- приёмка: все 40 ----------
test('R8 все 40 калькуляторов физики, математики и статистики дают шаги', async () => {
  const sample = {
    kinematics: { v0: 2, a: 3, t: 4 }, 'free-fall': { h: 20, g: 9.81 }, 'kinetic-energy': { m: 2, v: 3 },
    'ohms-law': { V: 12, R: 4 }, 'electric-power': { V: 220, I: 2 }, 'newton-second': { m: 2, a: 3 }, projectile: { v0: 20, ang: 30, g: 9.81 },
    'potential-energy': { m: 2, h: 3, g: 9.81 }, density: { m: 2, V: 4 }, pressure: { F: 10, A: 2 }, wave: { f: 5, lam: 2 }, 'thin-lens': { d0: 0.3, f: 0.1 },
    quadratic: { a: 1, b: -3, c: 2 }, percentage: { mode: 'of', a: 20, b: 50 }, pythagorean: { a: 3, b: 4 }, 'triangle-area': { mode: 'bh', x: 3, y: 4 },
    circle: { r: 3 }, 'gcd-lcm': { a: 12, b: 18 }, logarithm: { x: 100, base: 10 }, combinatorics: { n: 5, r: 2 }, proportion: { a: 1, b: 2, c: 3 },
    'power-root': { x: 2, n: 3 }, fractions: { a: 1, b: 2, c: 1, d: 3, op: 'add' }, 'linear-equation': { a: 2, b: -6 },
    'derivative-point': { fx: 'x*x*x', x0: 2 }, 'derivative-symbolic': { x0: NaN }, 'definite-integral': { fx: 'x*x', a: 0, b: 1 },
    descriptive: { data: '1 2 3' }, 'z-score': { x: 2, mean: 1, sd: 1 }, 'normal-prob': { mean: 0, sd: 1, a: 1 },
    'confidence-interval': { mean: 5, sd: 1, n: 30, conf: 95 }, correlation: { x: '1 2 3', y: '2 4 5' }, 'linear-regression': { x: '1 2 3', y: '2 4 5', predict: NaN },
    binomial: { n: 10, k: 3, p: 0.5 },
  };
  Object.assign(dom, { in_expr: 'x^2', in_vr: 'x' });
  const list = W.CALCS.filter(c => ['physics', 'math', 'statistics'].includes(c.cat) && !c.external);
  assert.strictEqual(list.length, 40);
  for (const c of list) {
    // объёмные тела: все поля — положительные размеры
    const vals = { ...Object.fromEntries(c.fields.map(f => [f.k, sample[c.id] ? NaN : 2])), ...sample[c.id] };
    let r = c.compute(vals);
    if (typeof r.then === 'function') r = W.CEnorm(await r);
    assert.ok(Array.isArray(r.steps) && r.steps.filter(Boolean).length > 0, `${c.id}: нет шагов — ${JSON.stringify(r)}`);
    assert.match(check(c.id, vals, r), /^Дано: /, `${c.id}: решение не начинается с «Дано»`);
    assert.ok(r.formula, `${c.id}: нет формулы`);
    assert.doesNotMatch(r.formula.replace(/<\/?(b|sup|span)>/g, ''), /[<>]/, `${c.id}: сырые < > в формуле`);
  }
});
