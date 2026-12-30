/* Математика. */
(function () {
  const F = (x, d) => window.CE.fmt(x, d);

  // sin/cos около ненулевых кратных π/2 дают хвост вида 1,2·10⁻¹⁶ — это погрешность самого x, то есть ноль.
  // Порог — один ulp аргумента (не больше 1e-12): малые значения и большие аргументы остаются честными.
  const trig = (fn, x) => {
    const y = fn(x), ax = Math.abs(x);
    return ax >= 1 && Math.abs(y) <= Math.min(ax * Number.EPSILON, 1e-12) ? 0 : y;
  };

  // Точные производные для фиксированного списка: [f, f′, f″]; null — не существует
  const DERIV = {
    'x*x': x => [x * x, 2 * x, 2],
    'x*x*x': x => [x * x * x, 3 * x * x, 6 * x],
    'Math.sin(x)': x => [trig(Math.sin, x), trig(Math.cos, x), -trig(Math.sin, x) || 0],
    'Math.cos(x)': x => [trig(Math.cos, x), -trig(Math.sin, x) || 0, -trig(Math.cos, x) || 0],
    'Math.exp(x)': x => [Math.exp(x), Math.exp(x), Math.exp(x)],
    'Math.log(x)': x => x > 0 ? [Math.log(x), 1 / x, -1 / (x * x)] : [null, null, null],
    '1/x': x => x !== 0 ? [1 / x, -1 / (x * x), 2 / (x * x * x)] : [null, null, null],
    'Math.sqrt(x)': x => x > 0 ? [Math.sqrt(x), 0.5 / Math.sqrt(x), -0.25 / (x * Math.sqrt(x))]
      : x === 0 ? [0, null, null] : [null, null, null],
  };

  // Точные интегралы ∫ₐᵇ = F(b) − F(a), записанные без вычитания близких чисел; a > b даёт знак сам
  const INTEGRAL = {
    'x*x': (a, b) => (b - a) * (a * a + a * b + b * b) / 3,
    'x*x*x': (a, b) => (b - a) * (b + a) * (a * a + b * b) / 4,
    'Math.sin(x)': (a, b) => 2 * trig(Math.sin, (a + b) / 2) * trig(Math.sin, (b - a) / 2),
    'Math.cos(x)': (a, b) => 2 * trig(Math.cos, (a + b) / 2) * trig(Math.sin, (b - a) / 2),
    'Math.exp(x)': (a, b) => (b >= a ? 1 : -1) * Math.exp(Math.max(a, b)) * -Math.expm1(-Math.abs(b - a)),
    '1/x': (a, b) => Math.abs((b - a) / a) < 0.5 ? Math.log1p((b - a) / a) : Math.log(Math.abs(b)) - Math.log(Math.abs(a)),
    'Math.sqrt(x)': (a, b) => a === b ? 0 : 2 / 3 * (b - a) / (Math.sqrt(a) + Math.sqrt(b)) * (a + Math.sqrt(a) * Math.sqrt(b) + b),
  };

  // Решение по шагам для списков функций: a — x₀ в скобках, sq — x₀ как основание степени
  const DERIV_STEPS = {
    'x*x': ['x²', '2x', '2', a => [`${a}²`, `2·${a}`, '2']],
    'x*x*x': ['x³', '3x²', '6x', a => [`${a}³`, `3·${a}²`, `6·${a}`]],
    'Math.sin(x)': ['sin x', 'cos x', '−sin x', a => [`sin ${a}`, `cos ${a}`, `−sin ${a}`]],
    'Math.cos(x)': ['cos x', '−sin x', '−cos x', a => [`cos ${a}`, `−sin ${a}`, `−cos ${a}`]],
    'Math.exp(x)': ['eˣ', 'eˣ', 'eˣ', a => [`e^${a}`, `e^${a}`, `e^${a}`]],
    'Math.log(x)': ['ln x', '1/x', '−1/x²', a => [`ln ${a}`, `1/${a}`, `−1/${a}²`]],
    '1/x': ['1/x', '−1/x²', '2/x³', a => [`1/${a}`, `−1/${a}²`, `2/${a}³`]],
    'Math.sqrt(x)': ['√x', '1/(2√x)', '−1/(4x√x)', a => [`√${a}`, `1/(2·√${a})`, `−1/(4·${a}·√${a})`]],
  };
  // [f(x), первообразная F(x), F(x) с подставленным числом, значение F(x)]
  const INTEGRAL_STEPS = {
    'x*x': ['x²', 'x³/3', a => `${a}³/3`, x => x * x * x / 3],
    'x*x*x': ['x³', 'x⁴/4', a => `${a}⁴/4`, x => x * x * x * x / 4],
    'Math.sin(x)': ['sin x', '−cos x', a => `−cos ${a}`, x => -trig(Math.cos, x)],
    'Math.cos(x)': ['cos x', 'sin x', a => `sin ${a}`, x => trig(Math.sin, x)],
    'Math.exp(x)': ['eˣ', 'eˣ', a => `e^${a}`, x => Math.exp(x)],
    '1/x': ['1/x', 'ln|x|', a => `ln|${a.replace(/^\((.*)\)$/, '$1')}|`, x => Math.log(Math.abs(x))],
    'Math.sqrt(x)': ['√x', '2x√x/3', a => `2·${a}·√${a}/3`, x => 2 * x * Math.sqrt(x) / 3],
  };

  window.CE.register('math', [
    {
      id: 'quadratic', title: 'Квадратное уравнение', title_en: 'Quadratic Equation',
      desc: 'ax² + bx + c = 0 — корни и дискриминант.',
      tags: ['квадратное', 'уравнение', 'дискриминант', 'корни', 'quadratic', 'roots', 'виета', 'парабола'],
      inputs: [
        { key: 'a', label: 'a', default: 1 },
        { key: 'b', label: 'b', default: 0 },
        { key: 'c', label: 'c', default: 0 },
      ],
      compute(v) {
        if ([v.a, v.b, v.c].some(Number.isNaN)) return { note: 'Введите коэффициенты a, b, c.' };
        if (v.a === 0) {
          if (v.b === 0) return { note: 'a=0 и b=0 — не уравнение.' };
          const outputs = [{ label: 'Линейное: x', value: -v.c / v.b, primary: true }];
          const { n, p, eq, done } = window.CE.step;
          return {
            outputs, formula: 'bx + c = 0 → x = −c⁄b',
            steps: done([
              `Дано: a = 0, b = ${n(v.b)}, c = ${n(v.c)}. При a = 0 уравнение линейное: bx + c = 0`,
              'Выразим искомую величину: bx = −c → x = −c/b',
              `Подставим: x = −${p(v.c)} / ${p(v.b)} ${eq(outputs[0].value)}`,
            ], ['x', outputs[0]]),
          };
        }
        // коэффициенты → целые с общим масштабом: D считается точно, D = 0 без «хвостов»
        const dec = [v.a, v.b, v.c].map(window.CE.toDecimal);
        const k = Math.max(...dec.map(d => d.k));
        const [A, B, C] = dec.map(d => d.m * BigInt(10) ** BigInt(k - d.k));
        const Di = B * B - BigInt(4) * A * C;
        const D = Number(Di + 'e-' + 2 * k);
        const out = [{ label: 'Дискриминант D', value: D }];
        const abs = x => x < 0 ? -x : x;
        const sqrtInt = n => {                       // целый корень (Ньютон)
          if (n < BigInt(2)) return n;
          let x = BigInt(1) << BigInt(Math.ceil(n.toString(2).length / 2));
          for (;;) { const y = (x + n / x) >> BigInt(1); if (y >= x) return x; x = y; }
        };
        const ratio = (p, q) => {                    // несократимая дробь p/q
          let x = abs(p), y = abs(q);
          while (y) [x, y] = [y, x % y];
          if (q < 0) x = -x;
          p /= x; q /= x;
          return { value: Number(p) / Number(q), text: q === BigInt(1) ? '' : `${p}/${q}` };
        };
        const exact = list => {
          const t = list.filter(r => r.text && r.text.length <= 24).map(r => r.text.replace('-', '−'));
          return t.length ? `Точно дробью: ${t.join(' и ')}.` : undefined;
        };
        const s = sqrtInt(abs(Di));
        let note;
        const { n, p, m, pm, eq, eqm, done } = window.CE.step;
        const bb = p(v.b), a2 = `(2·${p(v.a)})`;
        // b² − 4ac числами — только когда оба показаны без округления
        const mid = [eqm(v.b * v.b), eqm(4 * v.a * v.c)].every(t => t[0] === '=') ? ` = ${m(v.b * v.b)} − ${pm(4 * v.a * v.c)}` : '';
        const steps = [
          `Дано: a = ${n(v.a)}, b = ${n(v.b)}, c = ${n(v.c)}`,
          'Формулы: D = b² − 4ac; x = (−b ± √D) / (2a)',
          `D = ${bb}² − 4·${p(v.a)}·${p(v.c)}${mid} ${eq(D)}`,
        ];
        const frac = r => r.text && r.text.length <= 24 ? ` = ${r.text}` : ''; // точная дробь рядом с десятичной
        if (Di === BigInt(0)) {
          const x = ratio(-B, BigInt(2) * A);
          out.push({ label: 'x (двойной)', value: x.value, primary: true });
          note = exact([x]);
          steps.push('D = 0 — корень один (двойной): x = −b / (2a)', `x = −${bb} / ${a2}${frac(x)} ${eq(x.value)}`);
        } else if (Di > 0) {
          let x1, x2, f1 = '', f2 = '', root;
          if (s * s === Di) {
            const r1 = ratio(-B + s, BigInt(2) * A), r2 = ratio(-B - s, BigInt(2) * A);
            x1 = r1.value; x2 = r2.value; note = exact([r1, r2]);
            f1 = frac(r1); f2 = frac(r2); root = p(Number(s + 'e-' + k));
            steps.push(`D &gt; 0 — корней два; √D ${eqm(Number(s + 'e-' + k))}`);
          } else {                                   // без вычитания близких чисел
            const rt = Math.sqrt(D);
            if (v.b >= 0) { x2 = (-v.b - rt) / (2 * v.a); x1 = 2 * v.c / (-v.b - rt); }
            else { x1 = (-v.b + rt) / (2 * v.a); x2 = 2 * v.c / (-v.b + rt); }
            root = `√${p(D)}`;
            steps.push(`D &gt; 0 — корней два; √D ${eqm(rt)}`);
          }
          out.push({ label: 'x₁', value: x1, primary: true }, { label: 'x₂', value: x2, primary: true });
          steps.push(`x₁ = (−b + √D) / (2a) = (−${bb} + ${root}) / ${a2}${f1} ${eq(x1)}`,
            `x₂ = (−b − √D) / (2a) = (−${bb} − ${root}) / ${a2}${f2} ${eq(x2)}`);
        } else {
          const re = B === BigInt(0) ? 0 : -v.b / (2 * v.a), im = Math.sqrt(-D) / Math.abs(2 * v.a);
          const i = (im === 1 ? '' : F(im)) + 'i';
          out.push({ label: 'x₁', text: re ? `${F(re)} + ${i}` : i, primary: true }, { label: 'x₂', text: re ? `${F(re)} − ${i}` : `−${i}`, primary: true });
          note = 'D&lt;0 — корни комплексные.';
          steps.push('D &lt; 0 — действительных корней нет; комплексные: x = −b/(2a) ± i·√(−D)/|2a|',
            `Действительная часть: −b/(2a) = −${bb} / ${a2} ${eqm(re)}`,
            `Мнимая часть: √(−D)/|2a| = √(−${p(D)}) / |2·${p(v.a)}| ${eqm(im)}`);
        }
        const roots = out.slice(1);
        return {
          outputs: out, formula: 'x = (−b ± √D) ⁄ 2a,&nbsp; D = b² − 4ac', note,
          steps: Number.isFinite(D) ? done(steps, ...roots.map((o, j) => [roots.length > 1 ? 'x' + '₁₂'[j] : 'x', o])) : undefined,
        };
      },
      explain: '<p>Уравнение <code>ax²+bx+c=0</code> решается через дискриминант <code>D=b²−4ac</code>. Если D&gt;0 — два корня, D=0 — один, D&lt;0 — комплексные. Корни: <code>x = (−b±√D)/2a</code>.</p>',
      faq: [
        { q: 'Что показывает знак дискриминанта?', a: '<p>Дискриминант <code>D=b²−4ac</code> определяет число действительных корней: при <code>D&gt;0</code> их два, при <code>D=0</code> один (двойной), при <code>D&lt;0</code> действительных нет — корни комплексные.</p>' },
        { q: 'Что делать, если a равно 0?', a: '<p>Тогда уравнение не квадратное, а линейное: <code>bx+c=0</code>, и корень один — <code>x=−c/b</code>. Калькулятор это распознаёт и переключается на линейный случай автоматически.</p>' },
        { q: 'Как найти корни по теореме Виета?', a: '<p>Для приведённого уравнения <code>x²+px+q=0</code> сумма корней равна <code>−p</code>, а произведение — <code>q</code>. Это удобно для устной проверки целых корней, но дискриминант надёжнее в общем случае.</p>' },
        { q: 'Почему при отрицательном D корни комплексные?', a: '<p>Под корнем оказывается отрицательное число, а квадратного корня из отрицательного среди действительных чисел нет. Поэтому вводят мнимую единицу <code>i</code>, и корни принимают вид <code>x = (−b ± i√(−D)) / 2a</code>.</p>' },
      ],
    },
    {
      id: 'percentage', title: 'Проценты', title_en: 'Percentage',
      desc: 'Сколько процентов, % от числа, изменение в %.',
      tags: ['процент', 'проценты', 'percentage', 'percent', 'скидка'],
      inputs: [
        { key: 'mode', label: 'Что считаем', options: [
          { value: 'of', label: 'X% от числа Y' },
          { value: 'is', label: 'X — это сколько % от Y' },
          { value: 'chg', label: 'Изменение от Y₁ к Y₂ в %' },
        ], default: 'of' },
        { key: 'a', label: 'X (или Y₁)' },
        { key: 'b', label: 'Y (или Y₂)' },
      ],
      compute(v) {
        if (Number.isNaN(v.a) || Number.isNaN(v.b)) return { note: 'Введите оба числа.' };
        const { n, p, eq, eqm, done } = window.CE.step;
        const solve = (outputs, given, ...rest) => done([`Дано: ${given}`, ...rest], ['Искомое', outputs[0]]);
        if (v.mode === 'of') {
          const outputs = [{ label: `${F(v.a)}% от ${F(v.b)}`, value: v.a / 100 * v.b, primary: true }];
          return { outputs, formula: 'X⁄100 · Y', steps: solve(outputs, `X = ${n(v.a)}%, Y = ${n(v.b)}. Найти: X% от Y`,
            'Формула: искомое = X/100 · Y', `${n(v.a)}% ${eqm(v.a / 100)}`,
            `Подставим: ${p(v.a)}/100 · ${p(v.b)} ${eq(outputs[0].value)}`) };
        }
        if (v.mode === 'is' && v.b === 0) return { error: 'Y не может быть 0 — доля от нуля не определена.' };
        if (v.mode === 'chg' && v.a === 0) return { error: 'Изменение в % от нуля не определено: Y₁ должно быть ненулевым.' };
        if (v.mode === 'is') {
          const outputs = [{ label: `${F(v.a)} от ${F(v.b)}`, value: v.a / v.b * 100, unit: '%', primary: true }];
          return { outputs, formula: 'X⁄Y · 100%', steps: solve(outputs, `X = ${n(v.a)}, Y = ${n(v.b)}. Найти: сколько процентов X составляет от Y`,
            'Формула: искомое = X/Y · 100%', `Подставим: ${p(v.a)}/${p(v.b)} · 100% ${eq(outputs[0].value)} %`) };
        }
        const chg = (v.b - v.a) / v.a * 100;
        const outputs = [{ label: 'Изменение', value: chg, unit: '%', primary: true }];
        return { outputs, formula: '(Y₂ − Y₁)⁄Y₁ · 100%', note: chg >= 0 ? 'Рост.' : 'Снижение.', steps: solve(outputs,
          `Y₁ = ${n(v.a)}, Y₂ = ${n(v.b)}. Найти: изменение в %`, 'Формула: искомое = (Y₂ − Y₁)/Y₁ · 100%',
          `Разность: Y₂ − Y₁ = ${n(v.b)} − ${p(v.a)} ${eqm(v.b - v.a)}`,
          `Подставим: (${n(v.b)} − ${p(v.a)})/${p(v.a)} · 100% ${eq(chg)} %`) };
      },
      explain: '<p>Три самых частых вопроса о процентах: «сколько составит X% от Y», «какую долю в % составляет X от Y» и «на сколько % изменилась величина».</p>',
      faq: [
        { q: 'Как посчитать процент от числа?', a: '<p>Доля в процентах переводится в дробь делением на 100, затем умножается на число: <code>X/100 · Y</code>. Например, 20% от 150 — это <code>0,2 · 150 = 30</code>.</p>' },
        { q: 'Чем отличается рост на 20% от роста в 20 раз?', a: '<p>Рост на 20% умножает величину на 1,2, а рост в 20 раз — на 20. «На сколько процентов» и «во сколько раз» — разные вопросы, их часто путают.</p>' },
        { q: 'Почему рост на 50% и спад на 50% не возвращают к исходному?', a: '<p>Проценты считаются от разных баз. После роста 100→150 спад на 50% берётся уже от 150 и даёт 75, а не 100. Поэтому процентные изменения не складываются напрямую.</p>' },
        { q: 'Как найти, на сколько процентов изменилась величина?', a: '<p>Берётся разность нового и старого значений, делится на старое и умножается на 100: <code>(Y₂−Y₁)/Y₁ · 100%</code>. Положительный результат — рост, отрицательный — снижение.</p>' },
      ],
    },
    {
      id: 'pythagorean', title: 'Теорема Пифагора', title_en: 'Pythagorean Theorem',
      desc: 'a² + b² = c². Заполните любые два катета/гипотенузу.',
      tags: ['пифагор', 'треугольник', 'гипотенуза', 'pythagorean', 'hypotenuse'],
      inputs: [
        { key: 'a', label: 'Катет a', optional: true },
        { key: 'b', label: 'Катет b', optional: true },
        { key: 'c', label: 'Гипотенуза c', optional: true },
      ],
      compute(v) {
        const have = ['a', 'b', 'c'].filter(k => !Number.isNaN(v[k]));
        if (have.length !== 2) return { note: 'Заполните ровно два поля.' };
        if (have.some(k => v[k] <= 0)) return { error: 'Длины сторон треугольника должны быть больше нуля.' };
        const { n, p, eq, eqm, done } = window.CE.step;
        if (Number.isNaN(v.c)) {
          const outputs = [{ label: 'Гипотенуза c', value: Math.hypot(v.a, v.b), primary: true }];
          return { outputs, formula: 'c = √(a² + b²)', steps: done([
            `Дано: a = ${n(v.a)}, b = ${n(v.b)}. Найти: c`,
            'Теорема Пифагора: a² + b² = c²',
            'Выразим искомую величину: c = √(a² + b²)',
            `Подставим: c = √(${p(v.a)}² + ${p(v.b)}²) ${eqm(v.a * v.a + v.b * v.b, '√')} ${eq(outputs[0].value)}`,
          ], ['c', outputs[0]]) };
        }
        const known = Number.isNaN(v.a) ? 'a' : 'b', other = known === 'a' ? v.b : v.a;
        if (v.c <= other) return { error: 'Гипотенуза должна быть больше катета.' };
        const outputs = [{ label: 'Катет ' + known, value: Math.sqrt(v.c * v.c - other * other), primary: true }];
        const leg = known === 'a' ? 'b' : 'a';
        return { outputs, formula: known + ' = √(c² − ' + leg + '²)', steps: done([
          `Дано: ${leg} = ${n(other)}, c = ${n(v.c)}. Найти: ${known}`,
          'Теорема Пифагора: a² + b² = c²',
          `Выразим искомую величину: ${known} = √(c² − ${leg}²)`,
          `Подставим: ${known} = √(${p(v.c)}² − ${p(other)}²) ${eqm(v.c * v.c - other * other, '√')} ${eq(outputs[0].value)}`,
        ], [known, outputs[0]]) };
      },
      explain: '<p>В прямоугольном треугольнике сумма квадратов катетов равна квадрату гипотенузы: <code>a²+b²=c²</code>.</p>',
      faq: [
        { q: 'Когда применима теорема Пифагора?', a: '<p>Только для прямоугольного треугольника — где есть угол ровно 90°. Гипотенуза <code>c</code> всегда лежит против прямого угла и является самой длинной стороной.</p>' },
        { q: 'Как найти катет, зная гипотенузу и второй катет?', a: '<p>Из <code>a²+b²=c²</code> выражаем неизвестный катет: <code>a=√(c²−b²)</code>. Подкоренное выражение положительно, потому что гипотенуза всегда больше любого катета.</p>' },
        { q: 'Что такое пифагоровы тройки?', a: '<p>Это наборы целых чисел, удовлетворяющих <code>a²+b²=c²</code>: например 3-4-5, 5-12-13, 8-15-17. Их удобно узнавать на экзамене, чтобы не извлекать корни вручную.</p>' },
        { q: 'Почему гипотенуза не может быть меньше катета?', a: '<p>Поскольку <code>c²=a²+b²</code>, квадрат гипотенузы — это сумма двух положительных квадратов, поэтому он всегда больше каждого из них. Если вы ввели гипотенузу меньше катета, такого треугольника не существует.</p>' },
      ],
    },
    {
      id: 'triangle-area', title: 'Площадь треугольника', title_en: 'Triangle Area',
      desc: 'По основанию и высоте или по трём сторонам (Герон).',
      tags: ['площадь', 'треугольник', 'герон', 'triangle area', 'heron'],
      inputs: [
        { key: 'mode', label: 'Способ', options: [{ value: 'bh', label: 'Основание × высота' }, { value: 'heron', label: 'Три стороны (Герон)' }], default: 'bh' },
        { key: 'x', label: 'Основание / сторона a' },
        { key: 'y', label: 'Высота / сторона b' },
        { key: 'z', label: 'Сторона c (только Герон)', optional: true },
      ],
      compute(v) {
        const { n, p, pm, eq, eqm, done } = window.CE.step;
        const used = v.mode === 'bh' ? [v.x, v.y] : [v.x, v.y, v.z];
        if (used.some(x => x < 0)) return { error: 'Длины не могут быть отрицательными.' };
        if (v.mode === 'bh') {
          if (Number.isNaN(v.x) || Number.isNaN(v.y)) return { note: 'Введите основание и высоту.' };
          const outputs = [{ label: 'Площадь', value: 0.5 * v.x * v.y, primary: true }];
          return { outputs, formula: 'S = ½ · основание · высота', steps: done([
            `Дано: основание a = ${n(v.x)}, высота h = ${n(v.y)}. Найти: S`,
            'Формула (искомая S уже выражена): S = ½·a·h',
            `Подставим: S = ½ · ${p(v.x)} · ${p(v.y)} ${eq(outputs[0].value)}`,
          ], ['S', outputs[0]]) };
        }
        const [a, b, c] = [v.x, v.y, v.z];
        if ([a, b, c].some(Number.isNaN)) return { note: 'Введите три стороны.' };
        if (a + b <= c || a + c <= b || b + c <= a) return { error: 'Такого треугольника не существует (неравенство треугольника).' };
        const hp = (a + b + c) / 2, S = Math.sqrt(hp * (hp - a) * (hp - b) * (hp - c));
        const outputs = [{ label: 'Полупериметр p', value: hp }, { label: 'Площадь', value: S, primary: true }];
        return { outputs, formula: 'S = √(p(p−a)(p−b)(p−c))', steps: done([
          `Дано: a = ${n(a)}, b = ${n(b)}, c = ${n(c)}. Найти: S`,
          'Формула Герона: S = √(p(p − a)(p − b)(p − c)), где p = (a + b + c)/2',
          `Полупериметр: p = (${p(a)} + ${p(b)} + ${p(c)})/2 ${eqm(hp)}`,
          `Подставим: S = √(${pm(hp)}·(${pm(hp)} − ${p(a)})·(${pm(hp)} − ${p(b)})·(${pm(hp)} − ${p(c)})) ${eqm(S * S, '√')} ${eq(S)}`,
        ], ['S', outputs[1]]) };
      },
      explain: '<p>Площадь треугольника: через основание и высоту <code>S=½bh</code>, либо по трём сторонам формулой Герона с полупериметром <code>p=(a+b+c)/2</code>.</p>',
      faq: [
        { q: 'Какую высоту брать в формуле S=½bh?', a: '<p>Высоту, опущенную именно на то основание, которое вы подставляете, — то есть перпендикуляр от противоположной вершины к этому основанию. Высота и основание должны быть согласованной парой.</p>' },
        { q: 'Когда удобнее формула Герона?', a: '<p>Когда известны все три стороны, но не известна ни одна высота. Формула <code>S=√(p(p−a)(p−b)(p−c))</code> с полупериметром <code>p=(a+b+c)/2</code> даёт площадь сразу по сторонам.</p>' },
        { q: 'Почему появляется ошибка про неравенство треугольника?', a: '<p>Треугольник существует, только если каждая сторона меньше суммы двух других. Если, например, <code>a+b≤c</code>, стороны не сомкнутся в треугольник, и площади просто нет.</p>' },
        { q: 'Можно ли найти площадь по двум сторонам и углу между ними?', a: '<p>Да, по формуле <code>S=½·a·b·sin(γ)</code>, где γ — угол между сторонами a и b. Этот калькулятор работает с основанием-высотой и Героном, а вариант с углом разберём на занятии.</p>' },
      ],
    },
    {
      id: 'circle', title: 'Круг и окружность', title_en: 'Circle',
      desc: 'Площадь, длина окружности, диаметр по радиусу.',
      tags: ['круг', 'окружность', 'радиус', 'площадь', 'circle', 'radius'],
      inputs: [{ key: 'r', label: 'Радиус r' }],
      compute(v) {
        if (Number.isNaN(v.r)) return { note: 'Введите радиус r ≥ 0.' };
        if (v.r < 0) return { error: 'Радиус не может быть отрицательным.' };
        const outputs = [
          { label: 'Площадь', value: Math.PI * v.r * v.r, primary: true },
          { label: 'Длина окружности', value: 2 * Math.PI * v.r },
          { label: 'Диаметр', value: 2 * v.r },
        ];
        const { n, p, eq, eqm, done } = window.CE.step, r = p(v.r);
        // точный вид: 9π, 6π
        const pi = k => k === 1 ? '= π ' : k ? eqm(k, '', 'π') + ' ' : '';
        return {
          outputs,
          formula: 'S = πr²&nbsp;&nbsp;|&nbsp;&nbsp;C = 2πr',
          steps: done([
            `Дано: r = ${n(v.r)}. Найти: S, C, d`,
            'Формулы: S = πr²; C = 2πr; d = 2r',
            `S = π·${r}² ${pi(v.r * v.r)}${eq(outputs[0].value)}`,
            `C = 2·π·${r} ${pi(2 * v.r)}${eq(outputs[1].value)}`,
            `d = 2·${r} ${eq(outputs[2].value)}`,
          ], ['S', outputs[0]], ['C', outputs[1]], ['d', outputs[2]]),
        };
      },
      explain: '<p>Площадь круга <code>S=πr²</code>, длина окружности <code>C=2πr</code>, диаметр <code>d=2r</code>.</p>',
      faq: [
        { q: 'Чем отличается круг от окружности?', a: '<p>Окружность — это линия (граница), её мерой служит длина <code>C=2πr</code>. Круг — это часть плоскости внутри окружности, его мерой служит площадь <code>S=πr²</code>.</p>' },
        { q: 'Как найти радиус по площади?', a: '<p>Из <code>S=πr²</code> выражаем радиус: <code>r=√(S/π)</code>. Аналогично по длине окружности — <code>r=C/(2π)</code>.</p>' },
        { q: 'Почему в площади радиус в квадрате, а в длине нет?', a: '<p>Длина — одномерная величина и растёт пропорционально радиусу, поэтому r в первой степени. Площадь — двумерная, она растёт как квадрат размера, поэтому r².</p>' },
        { q: 'Чему примерно равно число π?', a: '<p>Приблизительно <code>π≈3,14159</code>. Это отношение длины любой окружности к её диаметру, оно одинаково для всех окружностей и является иррациональным числом.</p>' },
      ],
    },
    {
      id: 'gcd-lcm', title: 'НОД и НОК', title_en: 'GCD & LCM',
      desc: 'Наибольший общий делитель и наименьшее общее кратное.',
      tags: ['нод', 'нок', 'делитель', 'кратное', 'gcd', 'lcm', 'евклид'],
      inputs: [{ key: 'a', label: 'Число a' }, { key: 'b', label: 'Число b' }],
      compute(v) {
        if (Number.isNaN(v.a) || Number.isNaN(v.b)) return { note: 'Введите два целых числа.' };
        if (!Number.isInteger(v.a) || !Number.isInteger(v.b)) return { error: 'НОД и НОК определены для целых чисел — введите целые a и b.' };
        let a = Math.abs(v.a), b = Math.abs(v.b);
        if (a === 0 && b === 0) return { error: 'Хотя бы одно число должно быть ненулевым.' };
        const A = a, B = b;
        const { n, p, eq, done } = window.CE.step;
        const rows = [];
        if (a < b) [a, b] = [b, a];
        while (b) { const q = a % b; rows.push(`${n(a)} = ${n(b)}·${n((a - q) / b)} + ${n(q)}`); [a, b] = [b, q]; }
        const g = a, l = A / g * B;
        const outputs = [{ label: 'НОД', value: g, primary: true }, { label: 'НОК', value: l, primary: true }];
        return { outputs, formula: 'НОК(a,b) = a·b ⁄ НОД(a,b)', steps: done([
          `Дано: a = ${n(v.a)}, b = ${n(v.b)}. Найти: НОД и НОК` + (v.a < 0 || v.b < 0 ? ' (знак на них не влияет — берём модули)' : ''),
          rows.length ? `Алгоритм Евклида — делим с остатком, пока остаток не станет 0:<br>${(rows.length > 12 ? [...rows.slice(0, 8), '…', ...rows.slice(-2)] : rows).join('<br>')}` : 'НОД(a, 0) = |a|: на |a| делится и само число, и ноль',
          rows.length ? `НОД — последний ненулевой остаток (или меньшее число, если разделилось сразу): НОД ${eq(g)}` : `НОД ${eq(g)}`,
          `НОК = |a·b| / НОД = ${p(A)}·${p(B)} / ${p(g)} ${eq(l)}`,
        ], ['НОД', outputs[0]], ['НОК', outputs[1]]) };
      },
      explain: '<p>НОД находится алгоритмом Евклида, НОК — через <code>НОК(a,b)=a·b/НОД(a,b)</code>.</p>',
      faq: [
        { q: 'Как работает алгоритм Евклида?', a: '<p>Большее число заменяют на остаток от его деления на меньшее и повторяют, пока остаток не станет нулём. Последний ненулевой остаток и есть НОД. Это намного быстрее перебора делителей.</p>' },
        { q: 'Зачем связаны НОД и НОК?', a: '<p>Произведение НОД и НОК двух чисел равно их произведению: <code>НОД(a,b)·НОК(a,b)=a·b</code>. Поэтому НОК легко найти как <code>a·b/НОД(a,b)</code>, не раскладывая на множители.</p>' },
        { q: 'Чему равен НОД взаимно простых чисел?', a: '<p>Единице. Например, у 8 и 15 общих делителей, кроме 1, нет, поэтому <code>НОД=1</code>, а их НОК равен самому произведению — 120.</p>' },
        { q: 'Где на практике нужны НОД и НОК?', a: '<p>НОД — чтобы сократить дробь до несократимой, НОК — чтобы привести дроби к общему знаменателю или найти, когда совпадут два периодических события.</p>' },
      ],
    },
    {
      id: 'logarithm', title: 'Логарифм', title_en: 'Logarithm',
      desc: 'log по любому основанию, ln, lg.',
      tags: ['логарифм', 'логарифмы', 'ln', 'lg', 'logarithm', 'log', 'лог'],
      inputs: [{ key: 'x', label: 'Аргумент x' }, { key: 'base', label: 'Основание', default: 10 }],
      compute(v) {
        if (Number.isNaN(v.x) || v.x <= 0) return { note: 'x должен быть > 0.' };
        if (Number.isNaN(v.base) || v.base <= 0 || v.base === 1) return { error: 'Основание > 0 и ≠ 1.' };
        const outputs = [
          { label: `log_${F(v.base)}(${F(v.x)})`, value: Math.log(v.x) / Math.log(v.base), primary: true },
          { label: 'ln(x)', value: Math.log(v.x) },
          { label: 'lg(x)', value: Math.log10(v.x) },
        ];
        const { n, p, pm, eq, eqm, done } = window.CE.step;
        return {
          outputs,
          formula: 'log_b(x) = ln(x) ⁄ ln(b)',
          steps: done([
            `Дано: x = ${n(v.x)}, основание b = ${n(v.base)}. Найти: log_b(x) — степень, в которую надо возвести b, чтобы получить x`,
            'Формула перехода к натуральному логарифму: log_b(x) = ln x / ln b',
            `ln x = ln ${p(v.x)} ${eqm(outputs[1].value)}; ln b = ln ${p(v.base)} ${eqm(Math.log(v.base))}`,
            `Подставим: log_b(x) = ${pm(outputs[1].value)} / ${pm(Math.log(v.base))} ${eq(outputs[0].value)}`,
            `Десятичный логарифм: lg ${p(v.x)} ${eq(outputs[2].value)}`,
          ], ['log_b(x)', outputs[0]]),
        };
      },
      explain: '<p>Логарифм по любому основанию через натуральный: <code>log_b(x)=ln x / ln b</code>. ln — основание e, lg — основание 10.</p>',
      faq: [
        { q: 'Что вообще такое логарифм?', a: '<p>Логарифм <code>log_b(x)</code> — это показатель степени, в которую нужно возвести основание b, чтобы получить x. Например, <code>log₂(8)=3</code>, потому что <code>2³=8</code>.</p>' },
        { q: 'Чем отличаются ln и lg?', a: '<p>Это логарифмы с разными основаниями: <code>ln</code> — натуральный, по основанию <code>e≈2,718</code>; <code>lg</code> — десятичный, по основанию 10. Оба — частные случаи общего логарифма.</p>' },
        { q: 'Почему аргумент логарифма должен быть положительным?', a: '<p>Степень положительного основания всегда положительна, поэтому получить ноль или отрицательное число возведением нельзя. Значит, <code>log_b(x)</code> определён только при <code>x&gt;0</code>.</p>' },
        { q: 'Почему основание не может быть равно 1?', a: '<p>Единица в любой степени даёт единицу, поэтому уравнение <code>1^y=x</code> не имеет решения при <code>x≠1</code>. По той же причине основание должно быть положительным и не равным 1.</p>' },
      ],
    },
    {
      id: 'combinatorics', title: 'Комбинаторика: C, A, n!', title_en: 'Combinatorics',
      desc: 'Сочетания nCr, размещения nPr, факториал.',
      tags: ['комбинаторика', 'сочетания', 'размещения', 'факториал', 'combinations', 'permutations', 'factorial'],
      inputs: [{ key: 'n', label: 'n' }, { key: 'r', label: 'r', optional: true }],
      compute(v) {
        if (Number.isNaN(v.n) || v.n < 0) return { note: 'Введите целое n ≥ 0.' };
        if (!Number.isInteger(v.n) || (!Number.isNaN(v.r) && !Number.isInteger(v.r))) return { error: 'n и r должны быть целыми числами.' };
        const n = v.n;
        if (n > 170) return { error: 'n слишком велико (переполнение факториала, n ≤ 170).' };
        const fact = k => { let p = 1; for (let i = 2; i <= k; i++) p *= i; return p; };
        const out = [{ label: 'n!', value: fact(n) }];
        const { eq, pm, cut, done } = window.CE.step;
        const prod = k => k < 2 ? '' : ` = ${cut(Array.from({ length: k }, (_, i) => i + 1), '·', 8)}`;
        const row = k => `${k}!${prod(k)} ${eq(fact(k))}`;
        const near = [];                             // ответы, где деление факториалов в double промахнулось мимо целого
        const steps = [`Дано: n = ${n}` + (Number.isNaN(v.r) ? '. Найти: n!' : `, r = ${v.r}. Найти: n!, C(n,r), A(n,r)`),
          'Формулы: n! = 1·2·…·n (0! = 1)' + (Number.isNaN(v.r) ? '' : '; C(n,r) = n!/(r!·(n − r)!); A(n,r) = n!/(n − r)!'),
          `Факториал: ${row(n)}`];
        if (!Number.isNaN(v.r)) {
          const r = v.r;
          if (r < 0 || r > n) return { error: 'Нужно 0 ≤ r ≤ n.' };
          out.push({ label: `C(n,r) — сочетания`, value: fact(n) / (fact(r) * fact(n - r)), primary: true });
          out.push({ label: `A(n,r) — размещения`, value: fact(n) / fact(n - r), primary: true });
          // n! до 18! показывается точно; дальше — округлённо, поэтому дробь сокращаем: 52!/47! = 52·51·50·49·48
          const full = n <= 18, q = Math.min(r, n - r);
          let A = BigInt(1), rf = BigInt(1);         // точные целые — только для выбора «=» или «≈»
          for (let i = 0; i < r; i++) { A *= BigInt(n - i); rf *= BigInt(i + 1); }
          const val = (o, name, exact) => {
            if (Math.round(o.value) === Number(exact)) return eq(o.value);
            near.push(name);
            return eq(o.value).replace('=', '≈');
          };
          const top = k => cut(Array.from({ length: k }, (_, i) => n - i), '·', 9);
          steps.push(`r! = ${row(r)}; (n − r)! = (${n} − ${r})! = ${row(n - r)}`,
            `C(${n},${r}) = ${n}!/(${r}!·${n - r}!)${full ? ` = ${pm(fact(n))}/(${pm(fact(r))}·${pm(fact(n - r))})` : q ? ` = ${top(q)}${q > 1 ? `/${q}!` : ''}` : ''} ${val(out[1], 'C(n,r)', A / rf)}`,
            `A(${n},${r}) = ${n}!/${n - r}!${full ? ` = ${pm(fact(n))}/${pm(fact(n - r))}` : r ? ` = ${top(r)}` : ''} ${val(out[2], 'A(n,r)', A)}`);
        }
        const solved = done(steps, ...out.map((o, i) => [['n!', 'C(n,r)', 'A(n,r)'][i], o]));
        if (solved) for (const s of near) solved.push(solved.pop().replace(s + ' =', s + ' ≈'));
        return { outputs: out, formula: 'C(n,r)=n!⁄(r!(n−r)!),&nbsp; A(n,r)=n!⁄(n−r)!', steps: solved };
      },
      explain: '<p>Сочетания <code>C(n,r)</code> — выбор без учёта порядка, размещения <code>A(n,r)</code> — с учётом порядка. Факториал <code>n!</code> — число перестановок.</p>',
      faq: [
        { q: 'Чем сочетания отличаются от размещений?', a: '<p>В сочетаниях порядок не важен (выбор подмножества), в размещениях важен (выбор с расстановкой). Поэтому <code>A(n,r)</code> всегда в <code>r!</code> раз больше, чем <code>C(n,r)</code>.</p>' },
        { q: 'Чему равен 0! и почему?', a: '<p>По определению <code>0!=1</code>. Это согласует формулы: пустую расстановку можно сделать ровно одним способом, и при таком соглашении <code>C(n,0)=1</code> работает корректно.</p>' },
        { q: 'Что считать — сочетания или размещения?', a: '<p>Спросите себя, влияет ли порядок на результат. Лотерейные шары, состав команды, выбор блюд — сочетания. Призовые места, пароли, расстановка по позициям — размещения.</p>' },
        { q: 'Почему стоит ограничение n ≤ 170?', a: '<p>Факториал растёт чрезвычайно быстро, и уже <code>171!</code> превышает максимальное число с плавающей точкой в браузере. Для бо́льших n результат был бы бесконечностью, поэтому ввод ограничен.</p>' },
      ],
    },
    {
      id: 'proportion', title: 'Пропорция', title_en: 'Proportion',
      desc: 'a / b = c / x — найти x.',
      tags: ['пропорция', 'отношение', 'proportion', 'cross multiply'],
      inputs: [{ key: 'a', label: 'a' }, { key: 'b', label: 'b' }, { key: 'c', label: 'c' }],
      compute(v) {
        if ([v.a, v.b, v.c].some(Number.isNaN)) return { note: 'Введите a, b, c.' };
        if (v.b === 0) return { error: 'b = 0: отношение a ⁄ b не определено (деление на ноль).' };
        if (v.a === 0) return { error: v.c === 0 ? 'При a = 0 и c = 0 подходит любой x ≠ 0 — однозначного ответа нет.' : 'Решений нет: 0 ⁄ b не может равняться c ⁄ x при c ≠ 0.' };
        if (v.c === 0) return { error: 'Решений нет: c ⁄ x = 0 не бывает ни при каком x, а a ⁄ b ≠ 0.' };
        const outputs = [{ label: 'x', value: v.b * v.c / v.a, primary: true }];
        const { n, p, pm, eq, done } = window.CE.step;
        return { outputs, formula: 'a⁄b = c⁄x → x = b·c ⁄ a', steps: done([
          `Дано: a = ${n(v.a)}, b = ${n(v.b)}, c = ${n(v.c)}: ${p(v.a)}/${p(v.b)} = ${p(v.c)}/x. Найти: x`,
          'Основное свойство пропорции: a·x = b·c',
          'Выразим искомую величину: x = b·c/a',
          `Подставим: x = ${p(v.b)}·${p(v.c)}/${p(v.a)} = ${pm(v.b * v.c)}/${p(v.a)} ${eq(outputs[0].value)}`,
        ], ['x', outputs[0]]) };
      },
      explain: '<p>Из пропорции <code>a/b = c/x</code> неизвестное находится перекрёстным умножением: <code>x = b·c/a</code>.</p>',
      faq: [
        { q: 'Что такое основное свойство пропорции?', a: '<p>В верной пропорции произведение крайних членов равно произведению средних: из <code>a/b=c/x</code> следует <code>a·x=b·c</code>. Отсюда и берётся перекрёстное умножение.</p>' },
        { q: 'Как решать задачи на прямую пропорциональность?', a: '<p>Составьте пропорцию так, чтобы одноимённые величины стояли друг под другом (например, метры под метрами, рубли под рублями), затем выразите неизвестное перекрёстным умножением.</p>' },
        { q: 'Что делать при обратной пропорциональности?', a: '<p>Если при росте одной величины другая убывает (скорость и время в пути), произведение величин постоянно: <code>a·b=c·x</code>. Тогда <code>x=a·b/c</code>, а не как в прямой пропорции.</p>' },
        { q: 'Почему a не может быть равно нулю?', a: '<p>В формуле <code>x=b·c/a</code> происходит деление на a. Деление на ноль не определено, к тому же дробь <code>a/b</code> с нулевым числителем не задаёт осмысленного отношения.</p>' },
      ],
    },
    {
      id: 'power-root', title: 'Степень и корень', title_en: 'Power & Root',
      desc: 'xⁿ и корень n-й степени.',
      tags: ['степень', 'корень', 'возведение', 'power', 'root', 'exponent'],
      inputs: [{ key: 'x', label: 'Основание x' }, { key: 'n', label: 'Показатель n', default: 2 }],
      compute(v) {
        if (Number.isNaN(v.x) || Number.isNaN(v.n)) return { note: 'Введите x и n.' };
        const out = [{ label: `x^n`, value: Math.pow(v.x, v.n), primary: true }];
        if (v.n === 0) { /* корень нулевой степени не определён */ }
        else if (v.x >= 0) out.push({ label: `корень n-й степени из x`, value: Math.pow(v.x, 1 / v.n) });
        else if (Number.isInteger(v.n) && Math.abs(v.n) % 2 === 1) out.push({ label: `корень n-й степени из x (нечётная n)`, value: -Math.pow(-v.x, 1 / v.n) });
        const { n, p, eq, done } = window.CE.step, x = p(v.x), k = n(v.n);
        const steps = [`Дано: x = ${n(v.x)}, n = ${k}. Найти: xⁿ` + (out[1] ? ' и ⁿ√x' : ''),
          'Формулы: xⁿ — степень' + (v.n < 0 ? ' (при n &lt; 0: xⁿ = 1/x⁻ⁿ)' : '') + (v.n === 0 ? ': при n = 0 она равна 1' : '') + (out[1] ? '; ⁿ√x = x^(1/n)' : ''),
          `xⁿ = ${x}<sup>${k}</sup>`
            + (Number.isInteger(v.n) && v.n > 1 && v.n <= 6 ? ` = ${Array(v.n).fill(x).join('·')}` : '')
            + (v.n < 0 ? ` = 1/${x}<sup>${n(-v.n)}</sup>` : '') + ` ${eq(out[0].value)}`];
        if (out[1]) steps.push(v.x >= 0 ? `ⁿ√x = ${x}<sup>1/${p(v.n)}</sup> ${eq(out[1].value)}`
          : `Показатель n нечётный, корень из отрицательного числа есть: ⁿ√x = −ⁿ√|x| = −${p(-v.x)}<sup>1/${p(v.n)}</sup> ${eq(out[1].value)}`);
        return { outputs: out, formula: 'xⁿ&nbsp;&nbsp;|&nbsp;&nbsp;ⁿ√x = x^(1⁄n)', steps: done(steps, ['xⁿ', out[0]], ...(out[1] ? [['ⁿ√x', out[1]]] : [])) };
      },
      explain: '<p>Возведение в степень и обратная операция — корень: <code>ⁿ√x = x^(1/n)</code>.</p>',
      faq: [
        { q: 'Почему корень — это дробная степень?', a: '<p>Корень n-й степени по определению обратен возведению в n-ю степень, а это в точности степень <code>1/n</code>: <code>ⁿ√x = x^(1/n)</code>. Например, <code>√x = x^(0,5)</code>.</p>' },
        { q: 'Чему равно число в нулевой и отрицательной степени?', a: '<p>Любое ненулевое число в нулевой степени равно 1, а отрицательная степень — это единица, делённая на положительную: <code>x^(−n)=1/xⁿ</code>.</p>' },
        { q: 'Почему калькулятор не даёт корень из отрицательного числа?', a: '<p>Чётный корень из отрицательного числа не существует среди действительных чисел: квадрат любого действительного числа неотрицателен. Поэтому при <code>x&lt;0</code> выводится только степень, без корня.</p>' },
        { q: 'Чему равно отрицательное число в дробной степени?', a: '<p>В общем случае это уже не действительное число, поэтому такие выражения обходят. Корни из отрицательных чисел корректно определяются только для нечётной степени или в комплексных числах.</p>' },
      ],
    },
    {
      id: 'fractions', title: 'Дроби — сложить, вычесть, умножить, разделить', title_en: 'Fraction Calculator',
      desc: 'a/b ∘ c/d с сокращением до несократимой дроби.',
      tags: ['дроби', 'дробь', 'сократить дробь', 'сложение дробей', 'fraction', 'нод'],
      inputs: [
        { key: 'a', label: 'Числитель 1 (a)', default: 1 },
        { key: 'b', label: 'Знаменатель 1 (b)', default: 2 },
        { key: 'op', label: 'Действие', options: [
          { value: 'add', label: '+ сложить' }, { value: 'sub', label: '− вычесть' },
          { value: 'mul', label: '× умножить' }, { value: 'div', label: '÷ разделить' },
        ], default: 'add' },
        { key: 'c', label: 'Числитель 2 (c)', default: 1 },
        { key: 'd', label: 'Знаменатель 2 (d)', default: 3 },
      ],
      compute(v) {
        if ([v.a, v.b, v.c, v.d].some(Number.isNaN)) return { note: 'Введите a, b, c, d.' };
        if (v.b === 0 || v.d === 0) return { error: 'Знаменатель не может быть 0.' };
        // десятичные части переводим в обыкновенную дробь: 1,5/2 = 15/20
        const rat = (x, y) => {
          const p = window.CE.toDecimal(x), q = window.CE.toDecimal(y), ten = BigInt(10);
          return [p.m * ten ** BigInt(q.k), q.m * ten ** BigInt(p.k)];
        };
        const [a, b] = rat(v.a, v.b), [c, d] = rat(v.c, v.d), zero = BigInt(0);
        let num, den;
        if (v.op === 'add') { num = a * d + c * b; den = b * d; }
        else if (v.op === 'sub') { num = a * d - c * b; den = b * d; }
        else if (v.op === 'mul') { num = a * c; den = b * d; }
        else { if (c === zero) return { error: 'Деление на дробь 0/d невозможно.' }; num = a * d; den = b * c; }
        let g = num < zero ? -num : num, y = den < zero ? -den : den;
        while (y) [g, y] = [y, g % y];
        let sn = num / g, sd = den / g;
        if (sd < zero) { sn = -sn; sd = -sd; }
        const out = [{ label: 'Дробь', text: `${sn}/${sd}`, primary: true }, { label: 'Десятичная', value: Number(sn) / Number(sd), digits: 6 }];
        if (sd === BigInt(1)) out.push({ label: 'Целое', value: Number(sn) });
        const { n, p, eq, done } = window.CE.step;
        const q = z => z < zero ? `(${z})` : `${z}`, fr = (x, y) => `${q(x)}/${q(y)}`;
        const isDec = ![v.a, v.b, v.c, v.d].every(Number.isInteger);
        const sign = { add: '+', sub: '−', mul: '·', div: ':' }[v.op];
        const [A, B, C, D] = [a, b, c, d].map(q);
        const rule = {
          add: ['Общий знаменатель b·d: a/b + c/d = (a·d + c·b)/(b·d)', `(${A}·${D} + ${C}·${B})/(${B}·${D})`],
          sub: ['Общий знаменатель b·d: a/b − c/d = (a·d − c·b)/(b·d)', `(${A}·${D} − ${C}·${B})/(${B}·${D})`],
          mul: ['Числитель на числитель, знаменатель на знаменатель: a/b · c/d = (a·c)/(b·d)', `(${A}·${C})/(${B}·${D})`],
          div: ['Деление — умножение на перевёрнутую дробь: a/b : c/d = (a·d)/(b·c)', `(${A}·${D})/(${B}·${C})`],
        }[v.op];
        const steps = [
          `Дано: ${p(v.a)}/${p(v.b)} ${sign} ${p(v.c)}/${p(v.d)}`,
          isDec && `Переведём десятичные в обыкновенные дроби: ${fr(a, b)} ${sign} ${fr(c, d)}`,
          `Формула. ${rule[0]}`,
          `Подставим: ${rule[1]} = ${fr(num, den)}`,
          num === zero ? 'Числитель равен 0 — вся дробь равна 0'
            : g > BigInt(1) ? `Сократим на НОД = ${g}: ${fr(num, den)} = ${sn}/${sd}` : `НОД = 1 — дробь несократима: ${sn}/${sd}`,
          `Десятичная запись: ${q(sn)}/${sd} ${eq(out[1].value, 6)}`,
        ].filter(Boolean);
        return { outputs: out, formula: 'привести к общему знаменателю → сократить на НОД', steps: Number.isFinite(out[1].value) ? done(steps, ['дробь', out[0]], ['десятичная', out[1]]) : undefined, note: g > BigInt(1) ? `Сократили на НОД = ${g}.` : 'Дробь уже несократима.' };
      },
      explain: '<p>Сложение/вычитание дробей — через общий знаменатель, умножение — «числитель на числитель», деление — умножением на обратную. Результат сокращается на НОД числителя и знаменателя.</p>',
      faq: [
        { q: 'Почему дроби нельзя складывать, просто сложив числители и знаменатели?', a: '<p>Складывать можно только доли одного размера, поэтому дроби сначала приводят к общему знаменателю. После этого складываются только числители, а знаменатель остаётся общим.</p>' },
        { q: 'Как разделить одну дробь на другую?', a: '<p>Деление заменяют умножением на перевёрнутую (обратную) дробь: <code>a/b ÷ c/d = a/b · d/c</code>. Поэтому делить на ноль (дробь вида 0/d) нельзя.</p>' },
        { q: 'Как сократить дробь до несократимой?', a: '<p>Нужно поделить числитель и знаменатель на их НОД. Когда НОД станет равен 1, дробь дальше не сокращается — она несократима.</p>' },
        { q: 'Зачем при умножении дробей сокращают накрест по диагонали?', a: '<p>Это не отдельное правило, а сокращение до умножения: общий множитель числителя одной дроби и знаменателя другой можно сократить заранее, чтобы получить меньшие числа.</p>' },
      ],
    },
    {
      id: 'linear-equation', title: 'Линейное уравнение', title_en: 'Linear Equation',
      desc: 'ax + b = 0 — найти корень.',
      tags: ['линейное уравнение', 'уравнение', 'корень', 'linear equation', '7 класс'],
      inputs: [{ key: 'a', label: 'a', default: 2 }, { key: 'b', label: 'b', default: -6 }],
      compute(v) {
        if ([v.a, v.b].some(Number.isNaN)) return { note: 'Введите a и b.' };
        if (v.a === 0) return { note: v.b === 0 ? 'a=0, b=0 → x — любое число (бесконечно решений).' : 'a=0, b≠0 → решений нет.' };
        const outputs = [{ label: 'x', value: -v.b / v.a, primary: true }];
        const { n, p, eq, done } = window.CE.step;
        return { outputs, formula: 'ax + b = 0 → x = −b ⁄ a', steps: done([
          `Дано: a = ${n(v.a)}, b = ${n(v.b)}: ${p(v.a)}·x + ${p(v.b)} = 0. Найти: x`,
          `Перенесём b вправо с обратным знаком: ax = −b, то есть ${p(v.a)}·x = ${n(-v.b || 0)}`,
          'Выразим искомую величину: x = −b/a',
          `Подставим: x = −${p(v.b)} / ${p(v.a)} ${eq(outputs[0].value)}`,
        ], ['x', outputs[0]]) };
      },
      explain: '<p>Линейное уравнение <code>ax+b=0</code> при <code>a≠0</code> имеет единственный корень <code>x=−b/a</code>. Если <code>a=0</code> — либо нет решений, либо их бесконечно много.</p>',
      faq: [
        { q: 'Как решить уравнение ax+b=0?', a: '<p>Перенесите свободный член вправо и разделите на коэффициент при x: <code>x=−b/a</code>. Это работает, когда <code>a≠0</code>.</p>' },
        { q: 'Что значит, если получилось a=0 и b=0?', a: '<p>Уравнение превращается в <code>0=0</code> — верное при любом x. Значит, корней бесконечно много, решение — любое число.</p>' },
        { q: 'А если a=0, но b не ноль?', a: '<p>Получается равенство вида <code>b=0</code> при <code>b≠0</code> — оно неверно ни при каком x. Значит, у уравнения нет решений.</p>' },
        { q: 'Почему линейное уравнение даёт не больше одного корня?', a: '<p>Графически <code>y=ax+b</code> — прямая, и она пересекает ось x не более чем в одной точке. Несколько корней возможны только у уравнений со степенью выше первой.</p>' },
      ],
    },
    {
      id: 'derivative-point', title: 'Производная в точке', title_en: 'Derivative at a Point',
      desc: 'Значения f′(x₀) и f″(x₀) по точным формулам производных.',
      tags: ['производная', 'derivative', 'дифференцирование', 'f прайм', 'матан', 'наклон касательной'],
      inputs: [
        { key: 'fx', label: 'f(x)', options: [
          { value: 'x*x', label: 'x²' }, { value: 'x*x*x', label: 'x³' },
          { value: 'Math.sin(x)', label: 'sin x' }, { value: 'Math.cos(x)', label: 'cos x' },
          { value: 'Math.exp(x)', label: 'eˣ' }, { value: 'Math.log(x)', label: 'ln x' },
          { value: '1/x', label: '1/x' }, { value: 'Math.sqrt(x)', label: '√x' },
        ], default: 'x*x*x' },
        { key: 'x0', label: 'Точка x₀', default: 2 },
      ],
      compute(v) {
        if (Number.isNaN(v.x0)) return { note: 'Введите точку x₀.' };
        const table = DERIV[v.fx];
        if (!table) return { error: 'Не удалось вычислить функцию.' };
        const [f0, d1, d2] = table(v.x0);
        const cell = (label, value, digits) => value === null ? { label, text: 'не существует' }
          : !Number.isFinite(value) ? { label, text: 'слишком велико' } : { label, value, digits };
        const undef = [f0, d1, d2].includes(null);
        const outputs = [
          Object.assign(cell("f′(x₀)", d1, 5), { primary: true }),
          cell("f(x₀)", f0, 5),
          cell("f″(x₀)", d2, 3),
        ];
        const { n, p, eq, done } = window.CE.step;
        const [s0, s1, s2, put] = DERIV_STEPS[v.fx], [t0, t1, t2] = put(p(v.x0));
        return {
          outputs,
          steps: [f0, d1, d2].every(Number.isFinite) ? done([
            `Дано: f(x) = ${s0}, x₀ = ${n(v.x0)}` + (/sin|cos/.test(v.fx) ? ' рад' : '') + '. Найти: f′(x₀), f″(x₀)',
            `По таблице производных: f′(x) = ${s1}; f″(x) = ${s2}`,
            `f(x₀) = ${t0} ${eq(f0, 5)}`,
            `Подставим: f′(x₀) = ${t1} ${eq(d1, 5)}`,
            t2 === '2' ? 'f″(x₀) = 2 (не зависит от x₀)' : `f″(x₀) = ${t2} ${eq(d2, 3)}`,
          ], ['f′(x₀)', outputs[0]], ['f″(x₀)', outputs[2]]) : undefined,
          formula: 'точные формулы производных f′(x) и f″(x)',
          note: undef ? 'В этой точке функция или её производная не определена: проверьте область определения (ln x — при x &gt; 0, √x — при x ≥ 0, 1/x — при x ≠ 0).'
            : 'Значения посчитаны по таблице производных, без численного приближения.',
        };
      },
explain: '<p>Производная — мгновенная скорость изменения функции, наклон касательной. Калькулятор считает её по точным формулам из таблицы производных. Также даёт f″ — для исследования на выпуклость.</p>',
      faq: [
        { q: 'Что геометрически означает производная в точке?', a: '<p>Это угловой коэффициент касательной к графику в данной точке, то есть тангенс угла наклона. Чем больше <code>f′(x₀)</code>, тем круче график идёт вверх в этой точке.</p>' },
        { q: 'Как калькулятор считает производную?', a: '<p>По точным формулам из таблицы производных: для x³ это <code>f′(x)=3x²</code> и <code>f″(x)=6x</code>. Приближений с малым шагом здесь нет.</p>' },
        { q: 'Что показывает вторая производная?', a: '<p>Знак <code>f″</code> определяет выпуклость: при <code>f″&gt;0</code> график вогнут вверх, при <code>f″&lt;0</code> — вниз. Точки, где f″ меняет знак, — точки перегиба.</p>' },
        { q: 'Чем этот калькулятор отличается от символьного?', a: '<p>Здесь функция выбирается из списка, а ответ — значения в точке. Символьный калькулятор принимает любое выражение и выдаёт формулу <code>f′(x)</code>.</p>' },
      ],
    },
    {
      id: 'derivative-symbolic', title: 'Производная функции (символьно)', title_en: 'Symbolic Derivative',
      desc: 'f′(x) в виде формулы для любого выражения — sin, cos, eˣ, ln, степени, цепное правило.',
      tags: ['производная', 'символьная производная', 'derivative', 'дифференцирование', 'f прайм', 'найти производную', 'матан', 'cas'],
      // Free-text выражение читаем из DOM (движок parseFloat-ит текстовые поля).
      inputs: [
        { key: 'expr', label: 'Функция f(x)', placeholder: 'x^2*sin(x)', default: 'x^2*sin(x)',
          hint: 'Операторы + − * / ^; функции sin, cos, tan, exp, ln, log, sqrt, abs.' },
        { key: 'vr', label: 'Переменная', placeholder: 'x', default: 'x' },
        { key: 'x0', label: 'Точка x₀ (необязательно)', optional: true,
          hint: 'Если заполнить — посчитаю значения f(x₀) и f′(x₀).' },
      ],
      // compute async: тяжёлая CAS-библиотека (math.js, ~0.6 МБ) грузится ЛЕНИВО,
      // только на этой странице, и живёт в браузере — сервер не нужен.
      async compute(v) {
        let expr = ((document.getElementById('in_expr') || {}).value || '').trim();
        const vr = (((document.getElementById('in_vr') || {}).value || 'x').trim()) || 'x';
        if (!expr) return { note: 'Введите функцию, например x^2*sin(x).' };
        expr = expr.replace(/\bln\s*\(/gi, 'log(');  // ln → натуральный log (math.js: log = ln)
        await window.CE.loadScript('/js/vendor/mathjs.min.js');
        const math = window.math;
        if (!math || !math.derivative) return { error: 'Математический модуль не загрузился.' };
        let node, der, derStr;
        try {
          node = math.parse(expr);
          der = math.derivative(node, vr);
          derStr = math.simplify(der).toString();
        } catch (e) {
          return { error: 'Не разобрал выражение: ' + e.message };
        }
        const outputs = [
          { label: 'f(' + vr + ')', text: node.toString() },
          { label: "f′(" + vr + ')', text: derStr, primary: true },
        ];
        // выражение и имя переменной ввёл пользователь, а шаги и формула вставляются как HTML
        const { n, esc, eq, done } = window.CE.step;
        const raw = math.derivative(node, vr, { simplify: false }).toString();
        const X = esc(vr), src = esc(node.toString()), res = esc(derStr);
        const uses = t => node.filter(t).length > 0, op = (q, sgn) => q.isOperatorNode && sgn.includes(q.op);
        const dep = q => q.filter(z => z.isSymbolNode && z.name === vr).length > 0;
        const rules = [
          uses(q => op(q, '+-') && q.args.length > 1) && 'суммы (u ± v)′ = u′ ± v′',
          uses(q => op(q, '*') && q.args.every(dep)) && 'произведения (u·v)′ = u′·v + u·v′',
          uses(q => op(q, '*') && q.args.some(dep) && !q.args.every(dep)) && 'постоянного множителя (c·u)′ = c·u′',
          uses(q => op(q, '/') && dep(q.args[1])) && 'частного (u/v)′ = (u′·v − u·v′)/v²',
          uses(q => op(q, '^') && dep(q.args[0])) && 'степени (uⁿ)′ = n·uⁿ⁻¹·u′',
          uses(q => op(q, '^') && dep(q.args[1])) && 'показательной функции (aᵘ)′ = aᵘ·ln a·u′',
          uses(q => q.isFunctionNode && q.args.some(z => dep(z) && !z.isSymbolNode)) && 'сложной функции f(g)′ = f′(g)·g′',
        ].filter(Boolean);
        const steps = [
          `Дано: f(${X}) = ${src}. Найти: f′(${X})`,
          rules.length ? `Применим правила: ${rules.join('; ')}` : 'Применим таблицу производных',
          raw !== derStr && raw.length <= 200 && `Дифференцируем: f′(${X}) = ${esc(raw)}`,
          `${raw !== derStr && raw.length <= 200 ? 'После упрощения' : 'Получаем'}: f′(${X}) = ${res}`,
        ].filter(Boolean);
        const pairs = [[`f′(${X})`, outputs[1]]];
        let note = 'Символьное дифференцирование (math.js, считается прямо в браузере). ln = натуральный логарифм.';
        if (!Number.isNaN(v.x0)) {
          try {
            const scope = {}; scope[vr] = v.x0;
            outputs.push({ label: 'f(' + F(v.x0) + ')', value: node.evaluate(scope), digits: 6 });
            outputs.push({ label: "f′(" + F(v.x0) + ')', value: der.evaluate(scope), digits: 6 });
            if (outputs.slice(2).every(o => Number.isFinite(o.value))) {
              steps.push(`Подставим ${X} = ${n(v.x0)}: f(${n(v.x0)}) ${eq(outputs[2].value, 6)}; f′(${n(v.x0)}) ${eq(outputs[3].value, 6)}`);
              pairs.push([`f′(${n(v.x0)})`, outputs[3]]);
            }
          } catch (e) { note = 'Производную нашёл, но в точке не вычислил (проверьте область определения).'; }
        }
        return {
          outputs,
          formula: 'd⁄d' + X + ' [ ' + src + ' ] = ' + res,
          steps: done(steps, ...pairs),
          note,
        };
      },
      explain: '<p>В отличие от производной в точке, здесь результат — <b>формула</b> f′(x), а не число. Дифференцирование символьное: применяются правила суммы, произведения, частного и цепное правило. Тяжёлая CAS-библиотека (math.js) подгружается лениво только на этой странице и работает целиком в браузере — серверу считать ничего не нужно. Заполните точку x₀, чтобы заодно получить значения f и f′ в ней.</p>',
      faq: [
        { q: 'Как записывать функцию в поле ввода?', a: '<p>Операторы — <code>+ − * / ^</code> (степень через ^), функции — <code>sin, cos, tan, exp, ln, log, sqrt, abs</code>. Например, произведение пишут явно: <code>x^2*sin(x)</code>, а не <code>x^2 sin(x)</code>.</p>' },
        { q: 'Что означает ln в этом калькуляторе?', a: '<p>Это натуральный логарифм по основанию e. Внутри он приводится к <code>log</code> библиотеки math.js, где <code>log</code> без основания тоже означает натуральный логарифм.</p>' },
        { q: 'Что такое цепное правило?', a: '<p>Правило дифференцирования сложной функции: производная <code>f(g(x))</code> равна <code>f′(g(x))·g′(x)</code>. Например, у <code>sin(x²)</code> производная равна <code>cos(x²)·2x</code> — библиотека применяет это автоматически.</p>' },
        { q: 'Почему результат отличается от записи из учебника?', a: '<p>Система упрощает выражение по своим правилам, поэтому форма ответа может отличаться от привычной, оставаясь равной ей. Раскройте скобки или приведите подобные — и обе записи совпадут.</p>' },
      ],
    },
    {
      id: 'definite-integral', title: 'Определённый интеграл', title_en: 'Definite Integral',
      desc: '∫ₐᵇ f(x)dx через первообразную — площадь под кривой.',
      tags: ['интеграл', 'определённый интеграл', 'integral', 'площадь под графиком', 'матан'],
      inputs: [
        { key: 'fx', label: 'f(x)', options: [
          { value: 'x*x', label: 'x²' }, { value: 'x*x*x', label: 'x³' },
          { value: 'Math.sin(x)', label: 'sin x' }, { value: 'Math.cos(x)', label: 'cos x' },
          { value: 'Math.exp(x)', label: 'eˣ' }, { value: '1/x', label: '1/x' },
          { value: 'Math.sqrt(x)', label: '√x' },
        ], default: 'x*x' },
        { key: 'a', label: 'Нижний предел a', default: 0 },
        { key: 'b', label: 'Верхний предел b', default: 1 },
      ],
      compute(v) {
        if ([v.a, v.b].some(Number.isNaN)) return { note: 'Введите пределы a и b.' };
        const table = INTEGRAL[v.fx];
        if (!table) return { error: 'Не удалось вычислить функцию.' };
        const lo = Math.min(v.a, v.b), hi = Math.max(v.a, v.b);
        if (v.fx === '1/x' && lo <= 0 && hi >= 0) {
          if (lo === hi) return { error: 'Функция 1/x не определена в точке x = 0.' };
          return { error: 'Интеграл расходится: 1/x неограниченно растёт около x = 0, а отрезок содержит эту точку.' };
        }
        if (v.fx === 'Math.sqrt(x)' && lo < 0) return { error: 'Функция √x не определена при x < 0 — оба предела должны быть неотрицательными.' };
        const val = v.a === v.b ? 0 : table(v.a, v.b);
        if (!Number.isFinite(val)) return { error: 'Значение интеграла слишком велико для вычисления.' };
        const outputs = [{ label: '∫ₐᵇ f(x)dx', value: val || 0, digits: 6, primary: true }];
        const { n, p, pm, eq, eqm, done } = window.CE.step;
        const [s, prim, put, Fx] = INTEGRAL_STEPS[v.fx], Fa = Fx(v.a) || 0, Fb = Fx(v.b) || 0;
        return {
          outputs,
          steps: Number.isFinite(Fa) && Number.isFinite(Fb) ? done([
            `Дано: f(x) = ${s}, a = ${n(v.a)}, b = ${n(v.b)}. Найти: ∫ₐᵇ f(x)dx`,
            'Формула Ньютона — Лейбница: ∫ₐᵇ f(x)dx = F(b) − F(a)',
            `Первообразная: F(x) = ${prim}`,
            `F(b) = ${put(p(v.b))} ${eqm(Fb)}; F(a) = ${put(p(v.a))} ${eqm(Fa)}`,
            v.a === v.b ? 'Пределы совпадают: F(b) − F(a) = 0' : `Подставим: F(b) − F(a) = ${pm(Fb)} − ${pm(Fa)} ${eq(outputs[0].value, 6)}`,
          ], ['∫ₐᵇ f(x)dx', outputs[0]]) : undefined,
          formula: 'формула Ньютона — Лейбница: F(b) − F(a)',
          note: 'Значение посчитано через первообразную, без численного приближения.',
        };
      },
      explain: '<p>Определённый интеграл — площадь между графиком f(x) и осью x на [a,b]. Калькулятор считает его по формуле Ньютона — Лейбница <code>F(b)−F(a)</code>.</p>',
      faq: [
        { q: 'Что геометрически означает определённый интеграл?', a: '<p>Это площадь фигуры между графиком функции и осью x на отрезке [a,b]. Части графика ниже оси входят со знаком минус, поэтому интеграл может быть и отрицательным.</p>' },
        { q: 'Как калькулятор считает интеграл?', a: '<p>Берёт точную первообразную F из таблицы и вычисляет <code>F(b)−F(a)</code>. Например, для x² это <code>(b³−a³)/3</code>.</p>' },
        { q: 'Что значит, что интеграл расходится?', a: '<p>Это значит, что площадь бесконечна или функция не определена на отрезке — например, <code>1/x</code> на интервале, включающем ноль. В таком случае калькулятор вместо числа сообщает, что интеграл расходится.</p>' },
        { q: 'Что такое формула Ньютона-Лейбница?', a: '<p>Аналитический способ: <code>∫ₐᵇ f(x)dx = F(b)−F(a)</code>, где F — первообразная f. Калькулятор берёт первообразную из таблицы; как находить её вручную, разберём на занятии.</p>' },
      ],
    },
  ]);
})();
