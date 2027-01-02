/* Три блока под решением у десяти калькуляторов: график по введённым числам, типичная ошибка
   на этих же числах и задача для самопроверки. Грузится лениво из js/ui/app.jsx (RefBlocks).
   window.CE_REF[id] = { graph(v, res, opt) → строка SVG, cap(v, res, opt) → подпись, mistake(v, res, opt) → HTML, task }.
   v — значения в СИ, opt — { notation: 'ege' | 'ib' }. Чистые функции, DOM не трогают (тесты гоняют их в node). */
(function () {
  'use strict';
  const CE = window.CE, { esc } = CE.step;
  const F = x => esc(window.fmt ? window.fmt(x) : CE.fmt(x));
  const P = x => { const s = F(x); return /^[-−]|·/.test(s) ? `(${s})` : s; };
  const abs = Math.abs, R1 = x => Math.round(x * 10) / 10;
  const SUP = n => String(n).replace('-', '⁻').replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);

  /* ---------- рисование ---------- */
  const W = 340, PAD = { l: 50, r: 14, t: 24, b: 34 };
  const txt = (x, y, s, o = {}) => `<text x="${R1(x)}" y="${R1(y)}"${o.a ? ` text-anchor="${o.a}"` : ''} class="${o.c || 'rg-t'}">${s}</text>`;
  const line = (x1, y1, x2, y2, c) => `<line x1="${R1(x1)}" y1="${R1(y1)}" x2="${R1(x2)}" y2="${R1(y2)}" class="${c}"/>`;
  const rect = (x, y, w, h, c) => `<rect x="${R1(x)}" y="${R1(y)}" width="${R1(Math.max(0, w))}" height="${R1(Math.max(0, h))}" class="${c}"/>`;
  const dot = (x, y, c = 'rg-pt') => `<circle cx="${R1(x)}" cy="${R1(y)}" r="4" class="${c}"/>`;
  const poly = (pts, c) => `<polygon points="${pts.map(p => R1(p[0]) + ',' + R1(p[1])).join(' ')}" class="${c}"/>`;
  const path = (pts, c) => (pts.length > 1 ? `<polyline points="${pts.map(p => R1(p[0]) + ',' + R1(p[1])).join(' ')}" class="${c}"/>` : '');
  const svg = (h, aria, body) => `<svg viewBox="0 0 ${W} ${h}" role="img" aria-label="${aria}" class="rg" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
  const blank = s => svg(70, s, rect(1, 1, W - 2, 68, 'rg-box') + txt(W / 2, 40, s, { a: 'middle' }));

  // границы оси: все значения и ноль, с запасом
  function rng(vals, zero = true) {
    const a = zero ? [0, ...vals] : vals;
    let lo = Math.min(...a), hi = Math.max(...a);
    const big = Math.max(abs(lo), abs(hi));
    if (hi - lo <= big * 1e-9) { const d = big || 1; lo -= d / 2; hi += d / 2; }
    const d = (hi - lo) * 0.14;
    return [zero && lo === 0 ? 0 : lo - d, zero && hi === 0 ? 0 : hi + d];
  }
  function ticks(lo, hi, n) {
    const raw = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].find(k => k * mag >= raw * 0.999) * mag, out = [];
    for (let i = Math.ceil(lo / step); i <= hi / step && out.length < 20; i++) out.push(i * step);
    return out;
  }
  // большие и мелкие значения: множитель 10ⁿ уходит в подпись оси
  const power = (lo, hi) => { const a = Math.max(abs(lo), abs(hi)); return a >= 1e5 || a < 0.01 ? 3 * Math.floor(Math.log10(a) / 3) : 0; };
  const name = (s, u, e) => s + (e ? `, 10${SUP(e)}${u ? ' ' + u : ''}` : u ? ', ' + u : '');
  // одна система координат; o.y0 — сдвиг вниз, o.draw(X, Y, box) — содержимое
  function panel(o) {
    const h = o.h || 210, top = (o.y0 || 0) + PAD.t, bot = (o.y0 || 0) + h - PAD.b, [xa, xb] = o.x, [ya, yb] = o.y;
    const X = x => PAD.l + (x - xa) / (xb - xa) * (W - PAD.l - PAD.r);
    const Y = y => bot - (y - ya) / (yb - ya) * (bot - top);
    const ex = power(xa, xb), ey = power(ya, yb), lab = (x, e) => F(Number((x / Math.pow(10, e)).toPrecision(9)));
    let s = '';
    for (const t of ticks(xa, xb, 5)) s += line(X(t), top, X(t), bot, abs(t) < (xb - xa) * 1e-9 ? 'rg-ax' : 'rg-gr') + txt(X(t), bot + 14, lab(t, ex), { a: 'middle', c: 'rg-n' });
    for (const t of ticks(ya, yb, 4)) s += line(PAD.l, Y(t), W - PAD.r, Y(t), abs(t) < (yb - ya) * 1e-9 ? 'rg-ax' : 'rg-gr') + txt(PAD.l - 5, Y(t) + 4, lab(t, ey), { a: 'end', c: 'rg-n' });
    s += txt(4, (o.y0 || 0) + 13, name(o.yl, o.yu, ey), { c: 'rg-l' }) + txt(W - 4, (o.y0 || 0) + h - 5, name(o.xl, o.xu, ex), { a: 'end', c: 'rg-l' });
    // подпись у точки, не вылезающая за поле
    const tag = (x, y, t, below) => {
      const right = X(x) > W * 0.58;
      return txt(X(x) + (right ? -8 : 8), Math.min(bot - 5, Math.max(top + 11, Y(y) + (below ? 17 : -8))), t, { a: right ? 'end' : 'start' });
    };
    return s + o.draw(X, Y, { top, bot, left: PAD.l, right: W - PAD.r, tag });
  }
  const sample = (f, a, b, n = 80) => Array.from({ length: n + 1 }, (_, i) => { const x = a + (b - a) * i / n; return [x, f(x)]; });

  /* ---------- типичная ошибка ---------- */
  const differ = (a, b) => Number.isFinite(a) && Number.isFinite(b) && abs(a - b) > 0.011 * Math.max(abs(a), abs(b));
  const SAME = '<p>На этих числах типичная ошибка даёт тот же ответ, поэтому её легко не заметить. Введите другие числа — без нулей, единиц и совпадающих значений, — и здесь появится разбор.</p>';
  // list: [что делают, что выйдет, по какому признаку заметить]
  function slip(right, unit, list) {
    const c = list.find(q => q && differ(q[1], right)), u = unit ? ' ' + unit : '';
    return c ? `<p>${c[0]} Вышло бы <b>${F(c[1])}${u}</b>, а верно <b>${F(right)}${u}</b>.</p><p><b>Как заметить:</b> ${c[2]}</p>` : SAME;
  }

  const REF = window.CE_REF = window.CE_REF || {};
  const SAFE = s => (/NaN|Infinity|undefined/.test(s) ? '' : s);
  // нет ответа у калькулятора → нет графика и ошибки; прямой compute нужен, чтобы числа были в СИ
  function add(id, d) {
    const wrap = f => (v, res, opt) => {
      const def = CE.byId[id], x = { ...v };
      let r = res;
      for (const i of def.inputs) if (x[i.key] == null && !i.options) x[i.key] = NaN;
      if (!d.async) { try { r = def.compute(x); } catch (e) { return ''; } }
      if (!r || r.error || !r.outputs || !r.outputs.length) return '';
      try { return SAFE(f(x, r, { ege: !!opt && opt.notation === 'ege' })); } catch (e) { return ''; }
    };
    REF[id] = { graph: wrap(d.graph), cap: wrap(d.cap), mistake: wrap(d.mistake), task: d.task };
  }
  const main = r => r.outputs.find(o => o.primary).value;
  // a = b·c, одно из трёх неизвестно
  const triple = (v, r, a, b, c) => { const k = [a, b, c].find(q => Number.isNaN(v[q])); return { k, q: { ...v, [k]: main(r) } }; };

  /* ---------- кинематика ---------- */
  // два решения с общей v₀ — одно движение, рисуем до дальней точки; иначе первый случай
  const shown = r => (r.sol.length > 1 && r.sol[0].v0 === r.sol[1].v0 ? r.sol[1] : r.sol[0]);
  add('kinematics', {
    graph(v, r) {
      const q = shown(r), T = q.t || 1, still = q.t === 0;
      const vt = t => q.v0 + q.a * t, st = t => q.v0 * t + q.a * t * t / 2;
      const marks = q === r.sol[1] ? r.sol : [q];
      const x = [0, T * 1.14];
      const a = panel({ x, y: rng([q.v0, q.v]), xl: 't', xu: 'с', yl: 'v', yu: 'м/с', draw(X, Y, b) {
        let s = '';
        const areas = still ? [] : q.turn ? [[0, q.tStop, q.s1], [q.tStop, q.t, q.s - q.s1]] : [[0, q.t, q.s]];
        for (const [t1, t2, S] of areas) {                                          // при развороте подпись — по свободную сторону оси
          s += poly([[X(t1), Y(0)], [X(t1), Y(vt(t1))], [X(t2), Y(vt(t2))], [X(t2), Y(0)]], S < 0 ? 'rg-neg' : 'rg-fill');
          if (X(t2) - X(t1) > 62) s += txt((X(t1) + X(t2)) / 2, (S > 0) === q.turn ? Y(0) + 14 : Y(0) - 6, (q.turn ? 'площадь ' : 's = ') + F(S) + ' м', { a: 'middle' });
        }
        if (!still) s += path([[X(0), Y(q.v0)], [X(q.t), Y(q.v)]], 'rg-line');
        s += dot(X(0), Y(q.v0));
        if (!still) s += dot(X(q.t), Y(q.v)) + b.tag(q.t, q.v, `v = ${F(q.v)}`, q.v < q.v0);
        return s + b.tag(0, q.v0, `v₀ = ${F(q.v0)}`, q.v0 < q.v);
      } });
      const ys = [0, q.s, ...(q.turn ? [q.s1] : [])];
      const c = panel({ y0: 216, x, y: rng(ys), xl: 't', xu: 'с', yl: 's', yu: 'м', draw(X, Y, b) {
        let s = still ? '' : path(sample(st, 0, q.t).map(p => [X(p[0]), Y(p[1])]), 'rg-line');
        if (q.turn) s += line(X(q.tStop), b.top, X(q.tStop), b.bot, 'rg-dash') + dot(X(q.tStop), Y(q.s1), 'rg-pt2') + b.tag(q.tStop, q.s1, `разворот: ${F(q.s1)} м`, q.a > 0);
        for (const m of marks) s += dot(X(m.t), Y(m.s)) + (m === q ? b.tag(m.t, m.s, `s = ${F(m.s)}`, m.s < 0 || q.turn && q.a < 0) : '');
        return s;
      } });
      return svg(426, `Графики скорости и перемещения от времени: за ${F(q.t)} с скорость меняется от ${F(q.v0)} до ${F(q.v)} м/с, перемещение ${F(q.s)} м`, a + c);
    },
    cap(v, r) {
      const q = shown(r), two = r.sol.length > 1 && q === r.sol[0] ? 'Показан первый случай. ' : '';
      return two + `Закрашенная площадь под графиком v(t) — это перемещение s, а наклон прямой — ускорение a = ${F(q.a)} м/с².`
        + (q.turn ? ' Площадь ниже оси берём со знаком минус: тело едет назад.' : '');
    },
    mistake(v, r) {
      const has = k => Number.isFinite(v[k]), q = r.sol[0], { v0, a, t, s } = q;
      if (r.sol.length > 1) return `<p>Берут только один корень и записывают один ответ: t = <b>${F(r.sol[0].t)} с</b>. Второй случай, t = <b>${F(r.sol[1].t)} с</b>, теряется.</p><p><b>Как заметить:</b> в решении извлекали корень из v², а у него два знака. Проверьте время для каждого: здесь оба не отрицательны, значит, подходят оба.</p>`;
      if (!has('s') && !has('t')) return slip(s, 'м', [
        ['Разность квадратов заменяют квадратом разности: s = (v − v₀)²/(2a).', (q.v - v0) ** 2 / (2 * a), 'v² − v₀² и (v − v₀)² — разные числа. Проверьте через время: s = (v₀ + v)/2 · t.'],
        ['Забывают двойку в знаменателе: s = (v² − v₀²)/a.', (q.v * q.v - v0 * v0) / a, 'проверьте через время: s = (v₀ + v)/2 · t — с ответом не сойдётся ровно вдвое.']]);
      if (!has('s')) return slip(s, 'м', [
        ['Забывают квадрат у времени: s = v₀·t + a·t/2.', v0 * t + a * t / 2, 'посмотрите на единицы: a·t — это м/с² · с = м/с, то есть скорость. Складывать её с метрами нельзя.'],
        ['Умножают на всё время конечную скорость: s = v·t.', q.v * t, 'такая скорость у тела только в последний момент. На графике v(t) вышла бы площадь прямоугольника, а нужна площадь под наклонной прямой.'],
        ['Берут скорость в км/ч и не переводят в м/с: ' + `${F(v0)} м/с — это ${F(v0 * 3.6)} км/ч.`, v0 * 3.6 * t + a * t * t / 2, 'время дано в секундах, значит, и скорость нужна в метрах в секунду. Ответ получился в 3,6 раза больше.']]);
      if (!has('t')) {
        if (has('v0') && has('v')) return slip(t, 'с', [['Забывают двойку: t = s/(v₀ + v).', s / (v0 + q.v), 'подставьте ответ обратно: s = (v₀ + v)/2 · t даст вдвое меньше, чем в условии.']]);
        const g = has('v0') ? 'v₀' : 'v', c = has('v0') ? v0 : q.v;
        return slip(t, 'с', [
          s / c > 0 && [`Считают движение равномерным: t = s/${g}.`, s / c, 'так можно только при a = 0. Подставьте ответ в s = v₀·t + a·t²/2 — получится не то перемещение.'],
          v0 !== 0 && ['Забывают начальную скорость: t = √(2s/a).', Math.sqrt(2 * s / a), 'эта формула верна только при старте с места. Подставьте ответ в s = v₀·t + a·t²/2 — перемещение не сойдётся.'],
          has('v0') && v0 === 0 && ['Забывают двойку: t = √(s/a).', Math.sqrt(s / a), 'подставьте ответ в s = a·t²/2 — получится вдвое меньше, чем в условии.'],
          ['Делят наоборот: скорость на перемещение.', c / s, 'единицы: м/с делить на м — это 1/с, а нужны секунды.']]);
      }
      if (!has('a')) return slip(a, 'м/с²', [
        !has('s') || !has('v') ? ['Забывают начальную скорость: a = 2s/t².', 2 * s / (t * t), 'эта формула верна только при старте с места. Подставьте ответ в s = v₀·t + a·t²/2 — перемещение не сойдётся.']
          : ['Забывают начальную скорость: a = v/t.', q.v / t, 'ускорение показывает, как скорость изменилась, поэтому делить надо разность v − v₀, а не саму v.'],
        ['Забывают двойку: a = s/t².', s / (t * t), 'подставьте ответ в s = v₀·t + a·t²/2 — перемещение не сойдётся.'],
        ['Вместо ускорения берут скорость: s/t.', s / t, 'единицы: м/с — это скорость, а у ускорения м/с².']]);
      return slip(v0, 'м/с', [
        ['Принимают среднюю скорость за начальную: v₀ = s/t.', s / t, 's/t — скорость в середине отрезка времени. Начальная отличается от неё на a·t/2.'],
        ['Делят наоборот: v₀ = t/s.', t / s, 'единицы: с/м вместо м/с.']]);
    },
    task: {
      text: 'Машина ехала со скоростью 60 км/ч и 7 секунд разгонялась с ускорением 4 м/с². Какое перемещение она совершила за это время?',
      answer: 60 / 3.6 * 7 + 4 * 49 / 2, unit: 'м', tol: 0.01,
      wrong: [
        { value: 518, hint: 'Похоже, вы подставили 60 км/ч как 60 м/с: 60·7 + 4·49/2 = 518. Сначала переведите скорость: 60 км/ч = 60/3,6 м/с.' },
        { value: 60 / 3.6 * 7 + 4 * 49, hint: 'Похоже, потеряна половина: во втором слагаемом a·t²/2, а не a·t².' },
        { value: 60 / 3.6 * 7 + 4 * 7 / 2, hint: 'Похоже, время не возвели в квадрат: в формуле a·t²/2, а не a·t/2.' },
      ],
      solution: '<p>Переведём скорость: v₀ = 60/3,6 ≈ 16,67 м/с.</p><p>s = v₀·t + a·t²/2 = 16,67·7 + 4·7²/2 ≈ 116,7 + 98 = 214,7 м.</p>',
    },
  });

  /* ---------- кинетическая энергия ---------- */
  const energy = (v, r) => { const k = ['m', 'v', 'E'].find(q => Number.isNaN(v[q])); return { k, q: { ...v, [k]: main(r) } }; };
  add('kinetic-energy', {
    graph(v, r) {
      const { q } = energy(v, r), V = abs(q.v), f = x => q.m * x * x / 2, end = (V || 1) * 1.18;
      return svg(226, `График энергии от скорости: при ${F(V)} м/с энергия ${F(q.E)} Дж, при вдвое меньшей скорости — вчетверо меньше`, panel({
        h: 226, x: [0, end], y: [0, (f(end) || 1) * 1.08], xl: 'v', xu: 'м/с', yl: 'E', yu: 'Дж', draw(X, Y, b) {
          let s = path(sample(f, 0, end).map(p => [X(p[0]), Y(p[1])]), 'rg-line');
          s += line(X(V), Y(0), X(V), Y(q.E), 'rg-dash') + line(X(0), Y(q.E), X(V), Y(q.E), 'rg-dash');
          if (V && q.m) s += dot(X(V / 2), Y(q.E / 4), 'rg-pt2') + txt(X(V / 2) - 8, Y(q.E / 4) - 9, `v/2: E/4 = ${F(q.E / 4)}`, { a: X(V / 2) > 150 ? 'end' : 'start' });
          return s + dot(X(V), Y(q.E)) + b.tag(V, q.E, `E = ${F(q.E)} Дж`);
        } }));
    },
    cap: (v, r) => `Кривая построена для массы ${F(energy(v, r).q.m)} кг. Это ветвь параболы: скорость в формуле стоит в квадрате, поэтому при вдвое меньшей скорости энергия вчетверо меньше.`,
    mistake(v, r) {
      const { k, q } = energy(v, r), V = abs(q.v);
      if (k === 'E') return slip(q.E, 'Дж', [
        ['Забывают возвести скорость в квадрат: E = m·v/2.', q.m * V / 2, 'единицы: кг·м/с — это импульс, а джоуль — это кг·м²/с².'],
        ['Забывают половину: E = m·v².', q.m * V * V, 'ответ ровно вдвое больше верного. Сверьтесь с формулой E = m·v²/2.']]);
      if (k === 'm') return slip(q.m, 'кг', [
        ['Забывают возвести скорость в квадрат: m = 2E/v.', 2 * q.E / V, 'подставьте ответ в E = m·v²/2 — энергия не сойдётся с условием.'],
        ['Забывают двойку: m = E/v².', q.E / V / V, 'подставьте ответ в E = m·v²/2 — получится половина энергии.']]);
      return slip(q.v, 'м/с', [
        ['Забывают извлечь корень: v = 2E/m.', 2 * q.E / q.m, 'единицы: Дж/кг — это м²/с², то есть квадрат скорости, а не сама скорость.'],
        ['Забывают двойку: v = √(E/m).', Math.sqrt(q.E / q.m), 'подставьте ответ в E = m·v²/2 — получится половина энергии.']]);
    },
    task: {
      text: 'Автомобиль массой 1,2 т едет со скоростью 72 км/ч. Найдите его кинетическую энергию в килоджоулях.',
      answer: 1200 * 20 * 20 / 2 / 1000, unit: 'кДж', tol: 0.01,
      wrong: [
        { value: 1200 * 72 * 72 / 2 / 1000, hint: 'Похоже, скорость осталась в км/ч. Переведите: 72 км/ч = 72/3,6 = 20 м/с.' },
        { value: 480, hint: 'Похоже, потеряна половина: E = m·v²/2, а не m·v².' },
        { value: 12, hint: 'Похоже, скорость не возвели в квадрат: в формуле v², а не v.' },
      ],
      solution: '<p>Переведём в СИ: m = 1200 кг, v = 72/3,6 = 20 м/с.</p><p>E = m·v²/2 = 1200·20²/2 = 240 000 Дж = 240 кДж.</p>',
    },
  });

  /* ---------- закон Ома ---------- */
  add('ohms-law', {
    graph(v, r, o) {
      const { q } = triple(v, r, 'V', 'I', 'R'), U = o.ege ? 'U' : 'V', wire = q.R === 0;
      const u = q.V || (wire ? 0 : q.R || 1), i = wire ? q.I : u / q.R, e = 1.2;
      return svg(226, `График силы тока от напряжения: при ${F(q.V)} В ток ${F(q.I)} А`, panel({
        h: 226, x: rng([u * e]), y: rng([i * e]), xl: U, xu: 'В', yl: 'I', yu: 'А', draw(X, Y, b) {
          return path([[X(0), Y(0)], [X(u * e), Y(i * e)]], 'rg-line') + line(X(q.V), Y(0), X(q.V), Y(q.I), 'rg-dash') + line(X(0), Y(q.I), X(q.V), Y(q.I), 'rg-dash')
            + dot(X(q.V), Y(q.I)) + b.tag(q.V, q.I, `${F(q.V)} В; ${F(q.I)} А`, q.I < 0);
        } }));
    },
    cap(v, r, o) {
      const { q } = triple(v, r, 'V', 'I', 'R'), U = o.ege ? 'U' : 'V';
      return q.R === 0 ? 'Сопротивление 0 — прямая вертикальна: ток идёт, а напряжения на участке нет.'
        : `Наклон прямой равен 1/R = 1/${P(q.R)} ${CE.step.eq(1 / q.R)} А/В, то есть I/${U}. Чем больше сопротивление, тем положе прямая.`;
    },
    mistake(v, r, o) {
      const { k, q } = triple(v, r, 'V', 'I', 'R'), U = o.ege ? 'U' : 'V';
      if (k === 'I') return slip(q.I, 'А', [
        [`Умножают вместо деления: I = ${U}·R.`, q.V * q.R, 'при большем сопротивлении ток должен быть меньше, а по такой формуле он растёт.'],
        ['Берут сопротивление в килоомах и не переводят в омы.', q.V / (q.R / 1000), 'ответ получается в 1000 раз больше. Ток в школьной цепи — обычно миллиамперы или единицы ампер.']]);
      if (k === 'R') return slip(q.R, 'Ом', [
        [`Делят наоборот: R = I/${U}.`, q.I / q.V, 'единицы: А/В — это не омы. 1 Ом = 1 В/А, сверху стоит напряжение.'],
        [`Умножают вместо деления: R = ${U}·I.`, q.V * q.I, 'единицы: В·А — это ватты, то есть мощность.'],
        ['Берут ток в миллиамперах и не переводят в амперы.', q.V / (q.I * 1000), 'ответ получается в 1000 раз меньше.']]);
      return slip(q.V, 'В', [
        [`Делят вместо умножения: ${U} = I/R.`, q.I / q.R, 'при большем сопротивлении для того же тока нужно большее напряжение, а по такой формуле оно падает.'],
        [`Делят вместо умножения: ${U} = R/I.`, q.R / q.I, 'единицы: Ом/А — это не вольты. 1 В = 1 А · 1 Ом.'],
        ['Берут ток в миллиамперах и не переводят в амперы.', q.I * 1000 * q.R, 'ответ получается в 1000 раз больше.']]);
    },
    task: {
      text: 'К резистору приложили напряжение 12 В, и через него пошёл ток 80 мА. Найдите сопротивление резистора в омах.',
      answer: 12 / 0.08, unit: 'Ом', tol: 0.01,
      wrong: [
        { value: 12 / 80, hint: 'Похоже, ток остался в миллиамперах. Переведите: 80 мА = 0,08 А.' },
        { value: 12 * 0.08, hint: 'Похоже, вы умножили напряжение на ток. Это мощность, а для сопротивления напряжение делят на ток.' },
        { value: 960, hint: 'Похоже, вы умножили 12 на 80. Нужно разделить напряжение на ток, а ток взять в амперах: 0,08 А.' },
      ],
      solution: '<p>Переведём ток: 80 мА = 0,08 А.</p><p>Сопротивление — это напряжение, делённое на ток: R = 12 В / 0,08 А = 150 Ом.</p>',
    },
  });

  /* ---------- волна ---------- */
  add('wave', {
    graph(v, r) {
      const { q } = triple(v, r, 'v', 'f', 'lam'), L = q.lam;
      if (!L) return blank('Длина волны 0 м — рисовать нечего');
      return svg(226, `Волна: длина волны ${F(L)} м, частота ${F(q.f)} Гц`, panel({
        h: 226, x: [0, 2.25 * L], y: [-1.5, 1.9], xl: 'x', xu: 'м', yl: 'смещение, доли амплитуды', draw(X, Y) {
          const a = X(L / 4), b = X(5 * L / 4), y = Y(1.3);
          return path(sample(x => Math.sin(2 * Math.PI * x / L), 0, 2.25 * L, 120).map(p => [X(p[0]), Y(p[1])]), 'rg-line')
            + line(a, Y(1), a, y - 5, 'rg-dash') + line(b, Y(1), b, y - 5, 'rg-dash') + line(a, y, b, y, 'rg-mark') + dot(a, Y(1)) + dot(b, Y(1))
            + txt((a + b) / 2, y - 7, `λ = ${F(L)} м`, { a: 'middle' });
        } }));
    },
    cap(v, r) { const { q } = triple(v, r, 'v', 'f', 'lam'); return `Длина волны λ — расстояние между соседними гребнями. За 1 с источник делает ${F(q.f)} колебаний, и волна уходит на f·λ = ${F(q.v)} м. Это и есть скорость.`; },
    mistake(v, r) {
      const { k, q } = triple(v, r, 'v', 'f', 'lam');
      if (k === 'v') return slip(q.v, 'м/с', [
        ['Делят вместо умножения: v = λ/f.', q.lam / q.f, 'единицы: м/Гц = м·с, а скорость измеряют в м/с.'],
        ['Делят вместо умножения: v = f/λ.', q.f / q.lam, 'единицы: Гц/м — это 1/(м·с), а скорость измеряют в м/с.'],
        ['Берут частоту в килогерцах и не переводят в герцы.', q.f / 1000 * q.lam, 'ответ получается в 1000 раз меньше.']]);
      const [n, x, y, u] = k === 'lam' ? ['λ', 'f', q.f, 'м'] : ['f', 'λ', q.lam, 'Гц'];
      return slip(q[k], u, [
        [`Делят наоборот: ${n} = ${x}/v.`, y / q.v, `подставьте ответ в v = f·λ — скорость не сойдётся с условием.`],
        [`Умножают вместо деления: ${n} = v·${x}.`, q.v * y, 'при той же скорости чем выше частота, тем короче волна. По такой формуле обе величины растут вместе.'],
        k === 'lam' ? ['Берут частоту в килогерцах и не переводят в герцы.', q.v / (y / 1000), 'ответ получается в 1000 раз больше.']
          : ['Берут длину волны в сантиметрах и не переводят в метры.', q.v / (y * 100), 'ответ получается в 100 раз меньше.']]);
    },
    task: {
      text: 'Звук частотой 1,7 кГц идёт в воздухе со скоростью 340 м/с. Найдите длину волны в сантиметрах.',
      answer: 340 / 1700 * 100, unit: 'см', tol: 0.01,
      wrong: [
        { value: 0.2, hint: 'Это длина волны в метрах. В задаче просят сантиметры.' },
        { value: 500, hint: 'Похоже, вы разделили частоту на скорость. Длина волны — это скорость, делённая на частоту.' },
        { value: 20000, hint: 'Похоже, частота осталась в килогерцах. Переведите: 1,7 кГц = 1700 Гц.' },
      ],
      solution: '<p>Переведём частоту: 1,7 кГц = 1700 Гц.</p><p>λ = v/f = 340/1700 = 0,2 м = 20 см.</p>',
    },
  });

  /* ---------- площадь треугольника ---------- */
  add('triangle-area', {
    graph(v, r) {
      const S = main(r), bh = v.mode === 'bh', a = v.x, h = bh ? v.y : 2 * S / a;
      if (!(a > 0 && h > 0)) return blank('Сторона или высота равна 0 — площадь 0');
      const ax = bh ? a * 0.35 : (v.z * v.z - v.y * v.y + a * a) / (2 * a);       // основание на оси x, c — слева, b — справа
      const lo = Math.min(0, ax), hi = Math.max(a, ax), sx = 250 / (hi - lo), sy = 140 / h;
      let kx = Math.min(sx, sy), ky = kx, note = '';
      if ((hi - lo) * kx < 90 || h * ky < 45) { kx = sx; ky = sy; note = 'масштаб не соблюдён'; }
      const X = x => W / 2 + (x - (lo + hi) / 2) * kx, base = 176, Y = y => base - y * ky, A = [X(ax), Y(h)], B = [X(0), base], C = [X(a), base];
      let s = poly([B, C, A], 'rg-tri') + line(A[0], A[1], A[0], base, 'rg-dash');
      if (ax < 0 || ax > a) s += line(A[0], base, ax < 0 ? B[0] : C[0], base, 'rg-dash');
      s += txt((B[0] + C[0]) / 2, base + 18, `a = ${F(a)}`, { a: 'middle' }) + txt(A[0] + 6, (A[1] + base) / 2 + 14, `h ${bh ? '=' : CE.step.eq(h)[0]} ${F(h)}`);
      if (!bh) s += txt((A[0] + B[0]) / 2 - 8, (A[1] + base) / 2 - 8, `c = ${F(v.z)}`, { a: 'end' }) + txt((A[0] + C[0]) / 2 + 8, (A[1] + base) / 2 - 8, `b = ${F(v.y)}`);
      s += txt(W / 2, 16, `S = ${F(S)}`, { a: 'middle', c: 'rg-l' }) + (note ? txt(W - 6, 212, note, { a: 'end', c: 'rg-n' }) : '');
      return svg(218, `Треугольник: основание ${F(a)}, высота ${F(h)}, площадь ${F(S)}`, s);
    },
    cap: v => (v.mode === 'bh' ? 'Площадь — половина прямоугольника со сторонами a и h. Форма треугольника на площадь не влияет: важны только основание и высота к нему.'
      : 'Высоту h здесь нашли из площади: h = 2S/a. Ею удобно проверить ответ по формуле Герона.'),
    mistake(v, r) {
      const S = main(r), { x: a, y: b, z: c } = v;
      if (v.mode === 'bh') return slip(S, '', [['Забывают половину: S = a·h.', a * b, 'a·h — это площадь всего прямоугольника, а треугольник занимает ровно его половину.']]);
      const p = a + b + c;
      return slip(S, '', [
        ['Перемножают две стороны и делят пополам: S = a·b/2.', a * b / 2, 'так можно, только если стороны a и b образуют прямой угол. Проверьте теорему Пифагора: a² + b² здесь не равно c².'],
        ['Берут весь периметр вместо полупериметра.', Math.sqrt(p * (p - a) * (p - b) * (p - c)), 'площадь не может быть больше половины произведения двух сторон, а здесь она больше.']]);
    },
    task: {
      text: 'Стороны треугольника 10 см, 10 см и 12 см. Найдите его площадь в квадратных сантиметрах.',
      answer: 48, unit: 'см²', tol: 0.01,
      wrong: [
        { value: 60, hint: 'Похоже, вы приняли боковую сторону 10 за высоту: 12·10/2 = 60. Высота короче боковой стороны.' },
        { value: 96, hint: 'Похоже, потеряна половина: S = a·h/2.' },
        { value: 50, hint: 'Похоже, вы перемножили две равные стороны и разделили пополам. Так можно, только если угол между ними прямой.' },
      ],
      solution: '<p>Полупериметр: p = (10 + 10 + 12)/2 = 16.</p><p>S = √(16·(16 − 10)·(16 − 10)·(16 − 12)) = √(16·6·6·4) = √2304 = 48 см².</p><p>Проверка: высота к основанию 12 делит его пополам, h = √(10² − 6²) = 8, S = 12·8/2 = 48.</p>',
    },
  });

  /* ---------- производная ---------- */
  function parsed(v) {
    const math = window.math, vr = String(v.vr || 'x').trim() || 'x', src = String(v.expr || '').replace(/\bln\s*\(/gi, 'log(');
    const node = math.parse(src), der = math.derivative(node, vr), cf = node.compile(), cd = der.compile();
    const num = c => x => { try { const y = c.evaluate({ [vr]: x }); return typeof y === 'number' && Number.isFinite(y) ? y : NaN; } catch (e) { return NaN; } };
    const f = num(cf), d = num(cd), given = Number.isFinite(v.x0);
    // точка не задана или не годится → первая, где есть и значение, и производная
    const x0 = (given ? [v.x0] : [1, 2, 0.5, 3, -1, 0]).find(x => Number.isFinite(f(x)) && Number.isFinite(d(x)));
    return { math, vr, node, f, d, x0, given };
  }
  add('derivative-symbolic', {
    async: true,
    graph(v) {
      const { node, f, d, x0, vr } = parsed(v);
      if (x0 === undefined) return '';
      const trig = node.filter(q => q.isFunctionNode && /^(sin|cos|tan|cot|sec|csc)$/.test(q.fn.name)).length > 0;
      const w = trig ? 4 : Math.max(3, abs(x0) * 0.4), y0 = f(x0), k = d(x0);
      const pts = sample(f, x0 - w, x0 + w, 160), ok = pts.map(p => p[1]).filter(Number.isFinite).sort((a, b) => a - b);
      const at = q => ok[Math.min(ok.length - 1, Math.floor(q * ok.length))];
      const y = rng([at(0.06), at(0.94), y0], false), span = y[1] - y[0], x = vr.length > 6 ? 'x' : esc(vr);
      const clamp = t => Math.min(y[1] + 2 * span, Math.max(y[0] - 2 * span, t));
      return svg(240, `График функции и касательная в точке ${F(x0)}: наклон касательной ${F(k)}`, panel({
        h: 240, x: [x0 - w, x0 + w], y, xl: x, yl: `f(${x})`, draw(X, Y, b) {
          let s = '', run = [], prev = NaN;
          for (const [px, py] of [...pts, [0, NaN]]) {
            const gap = !Number.isFinite(py) || abs(py - prev) > 2 * span && (py > y[1]) !== (prev > y[1]) && (py < y[0]) !== (prev < y[0]); // разрыв, а не крутой подъём
            if (gap) { s += path(run, 'rg-line'); run = []; }
            if (Number.isFinite(py)) run.push([X(px), Y(clamp(py))]);
            prev = py;
          }
          // касательная: только часть, попавшая в поле
          const half = k ? Math.min(w, span / abs(k)) : w;
          s += path([-half, half].map(q => [X(x0 + q), Y(y0 + k * q)]), 'rg-tan') + dot(X(x0), Y(y0));
          // вложенный svg обрезает всё, что вышло за оси
          return `<svg x="${b.left}" y="${b.top}" width="${b.right - b.left}" height="${b.bot - b.top}" viewBox="${b.left} ${b.top} ${b.right - b.left} ${b.bot - b.top}">${s}</svg>` + b.tag(x0, y0, `наклон ${F(k)}`, k > 0);
        } }));
    },
    cap(v) {
      const { x0, d, f, given, vr } = parsed(v);
      return x0 === undefined ? '' : `${given ? '' : `Точка не задана, для примера взята ${esc(vr)} = ${F(x0)}. `}Пунктир — касательная в точке (${F(x0)}; ${F(f(x0))}). Её наклон и есть значение производной: f′(${F(x0)}) = ${F(d(x0))}.`;
    },
    mistake(v) {
      const { math, vr, node, f, d, x0, given } = parsed(v);
      if (x0 === undefined) return '';
      const at = q => math.derivative(q, vr).evaluate({ [vr]: x0 }), open = q => (q.isParenthesisNode ? open(q.content) : q), top = open(node);
      const dep = q => q.filter(z => z.isSymbolNode && z.name === vr).length > 0;
      const list = [];
      if (top.isOperatorNode && top.op === '*' && top.args.every(dep)) list.push(['Производную произведения считают как произведение производных: (u·v)′ = u′·v′.', at(top.args[0]) * at(top.args[1]), 'проверьте правило на x·x: вышло бы 1·1 = 1, а (x²)′ = 2x. Верное правило: u′·v + u·v′.']);
      if (top.isOperatorNode && top.op === '/' && top.args.every(dep)) list.push(['Производную частного считают как частное производных: (u/v)′ = u′/v′.', at(top.args[0]) / at(top.args[1]), 'проверьте правило на x²/x: вышло бы 2x, а (x)′ = 1. Верное правило: (u′·v − u·v′)/v².']);
      if (top.isFunctionNode && top.args.length === 1 && dep(top.args[0]) && !open(top.args[0]).isSymbolNode) { const g = at(top.args[0]); list.push(['Забывают производную внутренней функции: f(g)′ = f′(g) без множителя g′.', d(x0) / g, 'внутри функции стоит не просто переменная, значит, в ответе обязан быть множитель g′.']); }
      list.push([`Вместо производной подставляют точку в саму функцию: f(${F(x0)}).`, f(x0), 'это высота точки на графике, а производная — наклон касательной в ней.'],
        [`Делят значение функции на ${esc(vr)}: f(${F(x0)})/${P(x0)}.`, f(x0) / x0, 'это наклон прямой из начала координат в точку графика, а не касательной.']);
      return (given ? '' : `<p>Для примера возьмём точку ${esc(vr)} = ${F(x0)}.</p>`) + slip(d(x0), '', list);
    },
    task: {
      text: 'Дана функция f(x) = (2x − 1)³. Найдите f′(2).',
      answer: 54, unit: '', tol: 0.01,
      wrong: [
        { value: 27, hint: 'Похоже, забыта производная внутренней функции: (2x − 1)′ = 2, на неё нужно умножить. Число 27 — это ещё и само значение f(2).' },
        { value: 18, hint: 'Похоже, скобку не возвели в квадрат: степень уменьшается с 3 до 2, а не до 1.' },
        { value: 162, hint: 'Похоже, степень не уменьшили: (u³)′ = 3u²·u′, а не 3u³·u′.' },
      ],
      solution: '<p>Это сложная функция: (u³)′ = 3u²·u′, где u = 2x − 1 и u′ = 2.</p><p>f′(x) = 3(2x − 1)²·2 = 6(2x − 1)².</p><p>f′(2) = 6·3² = 54.</p>',
    },
  });

  /* ---------- проценты ---------- */
  add('percentage', {
    graph(v, r) {
      const p = v.mode === 'of' ? v.a : v.mode === 'is' ? main(r) : v.b / v.a * 100;   // сколько % составляет часть от целого
      const val = v.mode === 'of' ? [v.b, main(r)] : v.mode === 'is' ? [v.b, v.a] : [v.a, v.b];
      const names = v.mode === 'chg' ? ['Y₁', 'Y₂'] : ['Y', v.mode === 'of' ? 'искомое' : 'X'];
      const lo = Math.min(0, p), hi = Math.max(100, p), X = x => 14 + (x - lo) / (hi - lo) * (W - 28);
      let s = '';
      [100, p].forEach((q, i) => {
        const y = 34 + i * 62;
        s += txt(14, y - 8, `${names[i]} = ${F(val[i])} — это ${F(q)}%`) + rect(14, y, W - 28, 24, 'rg-box') + rect(X(Math.min(0, q)), y, X(Math.max(0, q)) - X(Math.min(0, q)), 24, i ? (q < 0 ? 'rg-neg' : 'rg-fill') : 'rg-fill2');
      });
      for (const t of [0, 25, 50, 75, 100].filter(t => X(100) - X(0) > 130 || t % 100 === 0)) if (t !== 100 || X(100) - X(0) > 34) s += line(X(t), 30, X(t), 124, 'rg-dash') + txt(X(t), 138, t + '%', { a: X(t) > W - 24 ? 'end' : X(t) < 20 ? 'start' : 'middle', c: 'rg-n' });
      return svg(146, `Полоса: целое ${F(val[0])} — 100%, часть ${F(val[1])} — ${F(p)}%`, s);
    },
    cap: (v, r) => (v.mode === 'chg' ? `За 100% берём начальное значение Y₁. Разница между полосами — изменение: ${F(main(r))}%.` : 'Верхняя полоса — целое, 100%. Нижняя — часть в том же масштабе.'),
    mistake(v, r) {
      const S = main(r), { a, b } = v;
      if (v.mode === 'of') return slip(S, '', [
        ['Забывают разделить на 100: X·Y.', a * b, 'X% — это X сотых долей. 1% от числа в 100 раз меньше самого числа.']]);
      if (v.mode === 'is') return slip(S, '%', [
        ['Делят наоборот: Y/X · 100%.', b / a * 100, 'за 100% берут то, ОТ чего считают, оно стоит внизу. Если X меньше Y, ответ должен быть меньше 100%.'],
        ['Забывают умножить на 100%.', a / b, 'X/Y — это доля. Доля 1 — это 100%.'],
        ['Вычитают числа: Y − X.', b - a, 'разность показывает, на сколько единиц одно число больше, а не долю.']]);
      return slip(S, '%', [
        ['Делят на новое значение: (Y₂ − Y₁)/Y₂ · 100%.', (b - a) / b * 100, 'изменение считают от того, что было сначала, поэтому внизу стоит Y₁.'],
        ['Находят, сколько процентов Y₂ составляет от Y₁, и забывают вычесть 100%.', b / a * 100, 'если число не изменилось, ответ должен быть 0%, а не 100%.'],
      ]);
    },
    task: {
      text: 'Кроссовки стоили 2500 ₽. Цену подняли на 20%, а потом снизили на 20%. Сколько они стоят теперь?',
      answer: 2400, unit: '₽', tol: 0.01,
      wrong: [
        { value: 2500, hint: 'Кажется, что +20% и −20% отменяют друг друга, но второй раз проценты берут от новой, большей цены.' },
        { value: 3000, hint: 'Это цена после подъёма. Осталось снизить её на 20%.' },
        { value: 2000, hint: 'Это 2500 минус 20%. Забыт первый шаг: сначала цену подняли.' },
      ],
      solution: '<p>После подъёма: 2500·1,2 = 3000 ₽.</p><p>Снижение считаем уже от 3000: 3000·0,8 = 2400 ₽.</p>',
    },
  });

  /* ---------- квадратное уравнение ---------- */
  const roots = r => r.outputs.filter(o => /^(x|Линейное)/.test(o.label) && typeof o.value === 'number').map(o => o.value);
  add('quadratic', {
    graph(v, r) {
      const { a, b, c } = v, x = roots(r), f = t => (a * t + b) * t + c;
      if (a === 0) {
        const w = abs(x[0]) || 1;
        return svg(226, `Прямая пересекает ось x в точке ${F(x[0])}`, panel({ h: 226, x: [x[0] - w * 1.3, x[0] + w * 1.3], y: rng([f(x[0] - w * 1.3), f(x[0] + w * 1.3)]), xl: 'x', yl: 'y',
          draw: (X, Y, q) => path([x[0] - w * 1.3, x[0] + w * 1.3].map(t => [X(t), Y(f(t))]), 'rg-line') + dot(X(x[0]), Y(0)) + q.tag(x[0], 0, `x = ${F(x[0])}`) }));
      }
      const xv = -b / (2 * a) || 0, yv = c - b * b / (4 * a), one = x.length === 1, D = r.outputs[0].value;
      const d = x.length === 2 ? abs(x[0] - x[1]) / 2 : 0;
      const w = d > 0 ? d * 1.7 : D < 0 ? Math.sqrt(abs(yv / a)) * 1.3 : abs(xv) || 2;
      const top = a * w * w, g = t => (one ? 0 : yv) + a * (t - xv) * (t - xv);              // от вершины: без потери точности при больших числах
      return svg(240, `Парабола: вершина (${F(xv)}; ${F(one ? 0 : yv)}), ${x.length ? 'корни ' + x.map(F).join(' и ') : 'ось x не пересекает'}`, panel({
        h: 240, x: [xv - w, xv + w], y: rng([g(xv), g(xv) + top]), xl: 'x', yl: 'y', draw(X, Y, q) {
          let s = line(X(xv), q.top, X(xv), q.bot, 'rg-dash') + path(sample(g, xv - w, xv + w).map(p => [X(p[0]), Y(p[1])]), 'rg-line');
          x.forEach(t => { const left = t < xv; s += dot(X(t), Y(0)) + (one ? '' : txt(X(t) + (left ? 8 : -8), Y(0) + (a > 0 ? -8 : 17), F(t), { a: left ? 'start' : 'end' })); });
          return s + dot(X(xv), Y(g(xv)), 'rg-pt2') + txt(X(xv), Y(g(xv)) + (a > 0 ? 18 : -9), `${one ? 'x = ' + F(x[0]) : `(${F(xv)}; ${F(yv)})`}`, { a: 'middle' });
        } }));
    },
    cap(v, r) {
      const x = roots(r), D = r.outputs[0].value;
      if (v.a === 0) return 'При a = 0 это прямая. Корень — точка, где она пересекает ось x.';
      return `Корни — точки, где парабола пересекает ось x. Вершина стоит при x = −b/(2a), ровно посередине между корнями. `
        + (x.length === 2 ? 'D > 0 — пересечений два.' : x.length ? `D = ${F(D)} — парабола касается оси в одной точке.` : 'D < 0 — парабола ось не пересекает, действительных корней нет.').replace('>', '&gt;').replace('<', '&lt;');
    },
    mistake(v, r) {
      const { a, b, c } = v, x = roots(r), f = t => (a * t + b) * t + c, back = t => `подставьте x = ${F(t)} в уравнение: получится ${F(f(t))}, а должен быть 0.`;
      if (a === 0) return slip(x[0], '', [['Теряют минус: x = c/b.', c / b, back(c / b)], ['Делят наоборот: x = −b/c.', -b / c, back(-b / c)]]);
      const D = r.outputs[0].value, q = Math.sqrt(abs(D));
      if (!x.length) { const t = (-b + q) / (2 * a); if (!Number.isFinite(t)) return ''; return `<p>Не замечают, что D отрицательный, и извлекают корень из ${F(-D)}. Вышло бы x = <b>${F(t)}</b>, а действительных корней нет.</p><p><b>Как заметить:</b> ${back(t)}</p>`; }
      // ошибочный корень не должен случайно совпасть ни с одним верным
      const miss = t => Number.isFinite(t) && x.every(z => differ(t, z)) && abs(f(t)) > 1e-6 * (abs(a * t * t) + abs(b * t) + abs(c));
      const c1 = [
        ['Берут b вместо −b: x = (b + √D)/(2a).', (b + q) / (2 * a)],
        ['Делят только на 2, а не на 2a: x = (−b + √D)/2.', (-b + q) / 2],
        ['Делят на 2a только корень из D: x = −b + √D/(2a).', -b + q / (2 * a)],
        ['Забывают двойку в знаменателе: x = (−b + √D)/a.', (-b + q) / a],
      ].find(z => miss(z[1]));
      return c1 ? `<p>${c1[0]} Вышло бы <b>${F(c1[1])}</b>, а верно <b>${x.map(F).join(' и ')}</b>.</p><p><b>Как заметить:</b> ${back(c1[1])}</p>` : SAME;
    },
    task: {
      text: 'Решите уравнение 2x² − 5x − 3 = 0. В ответ запишите больший корень.',
      answer: 3, unit: '', tol: 0.01,
      wrong: [
        { value: -0.5, hint: 'Это второй корень, меньший. В ответ просят больший.' },
        { value: 0.5, hint: 'Похоже, потерян знак: b = −5, поэтому −b = +5.' },
        { value: 6, hint: 'Похоже, вы разделили на 2, а не на 2a. Здесь a = 2, значит, делить нужно на 4.' },
        { value: 1.5, hint: 'Похоже, D посчитан как 25 − 24. Но c = −3, поэтому −4ac = +24 и D = 49.' },
      ],
      solution: '<p>D = b² − 4ac = (−5)² − 4·2·(−3) = 25 + 24 = 49, √D = 7.</p><p>x₁ = (5 + 7)/4 = 3; x₂ = (5 − 7)/4 = −0,5. Больший корень: 3.</p>',
    },
  });

  /* ---------- описательная статистика ---------- */
  const stat = v => {
    const a = CE.parseList(v.data).values, n = a.length, mean = a.reduce((s, x) => s + x / n, 0), ss = a.reduce((s, x) => s + (x - mean) ** 2, 0);
    return { a, n, mean, s: n > 1 ? Math.sqrt(ss / (n - 1)) : NaN, sigma: Math.sqrt(ss / n) };
  };
  add('descriptive', {
    graph(v) {
      const { a, n, mean, s } = stat(v), sd = n > 1 ? s : 0, x = rng([Math.min(...a), Math.max(...a), mean - sd, mean + sd], false);
      const col = {};
      return svg(200, `Точки на числовой оси: среднее ${F(mean)}` + (n > 1 ? `, стандартное отклонение ${F(s)}` : ''), panel({
        h: 200, x, y: [0, 1], xl: 'x', yl: '', draw(X, Y, b) {
          let out = rect(0, b.top - 24, b.left - 1, b.bot - b.top + 30, 'rg-hide');                // по вертикали шкалы нет: точки просто стоят стопкой
          if (sd) out += rect(X(mean - sd), b.top + 18, X(mean + sd) - X(mean - sd), b.bot - b.top - 18, 'rg-fill') + txt(X(mean), b.bot - 6, '', {});
          for (const q of a) { const k = Math.round(X(q) / 8); col[k] = (col[k] || 0) + 1; }
          const step = Math.min(10, (b.bot - b.top - 30) / Math.max(...Object.values(col)));
          const seen = {};
          for (const q of a) { const k = Math.round(X(q) / 8), i = seen[k] = (seen[k] || 0) + 1; if (i * step > ((i - 1) * step | 0)) out += dot(X(q), b.bot - 5 - (i - 1) * step); }
          out += line(X(mean), b.top + 4, X(mean), b.bot, 'rg-mark');
          const right = X(mean) > W * 0.55;
          return out + txt(X(mean) + (right ? -6 : 6), b.top + 11, `x̄ = ${F(mean)}` + (sd ? `, s = ${F(s)}` : ''), { a: right ? 'end' : 'start' });
        } }));
    },
    cap(v) { const q = stat(v); return 'Линия — среднее, «точка равновесия» ряда. ' + (q.n > 1 && q.s > 0 ? `Закрашено от x̄ − s до x̄ + s: от ${F(q.mean - q.s)} до ${F(q.mean + q.s)}. Чем шире разброс точек, тем шире полоса.` : 'Разброса нет, поэтому полосы ±s тоже нет.'); },
    mistake(v) {
      const { a, n, mean, s, sigma } = stat(v), z = [...a].sort((x, y) => x - y), h = n >> 1;
      if (n < 2) return SAME;
      if (differ(sigma, s)) return slip(s, '', [['Для выборки делят сумму квадратов на n, а не на n − 1.', sigma, `при делении на n разброс выборки получается заниженным. Делить на n = ${n} можно, только если это все данные целиком, а не выборка.`]]);
      const med = q => (n % 2 ? q[h] : (q[h - 1] + q[h]) / 2);
      if (differ(med(a), med(z))) return slip(med(z), '', [['Берут медиану, не упорядочив числа.', med(a), 'медиана — середина ряда по возрастанию. Слева и справа от неё должно быть поровну чисел.']]);
      return slip(mean, '', [['Считая среднее, делят сумму на n − 1.', mean * n / (n - 1), 'среднее не может быть больше самого большого числа или меньше самого маленького. На n − 1 делят только в выборочной дисперсии.']]);
    },
    task: {
      text: 'Пять измерений: 3, 5, 5, 7, 10. Найдите выборочное стандартное отклонение s. Ответ округлите до сотых.',
      answer: Math.sqrt(7), unit: '', tol: 0.01,
      wrong: [
        { value: 7, hint: 'Это дисперсия s². Осталось извлечь корень.' },
        { value: Math.sqrt(5.6), hint: 'Похоже, вы разделили на n = 5. Для выборки делят на n − 1 = 4.' },
        { value: 6, hint: 'Это среднее. Стандартное отклонение показывает разброс вокруг него.' },
      ],
      solution: '<p>Среднее: (3 + 5 + 5 + 7 + 10)/5 = 6.</p><p>Квадраты отклонений: 9 + 1 + 1 + 1 + 16 = 28.</p><p>s² = 28/4 = 7, s = √7 ≈ 2,65.</p>',
    },
  });

  /* ---------- дроби ---------- */
  const SIGN = { add: '+', sub: '−', mul: '·', div: ':' };
  add('fractions', {
    graph(v, r) {
      const frac = esc(r.outputs[0].text), den = Number(r.outputs[0].text.split('/')[1]);
      const rows = [[`${F(v.a)}/${P(v.b)}`, v.a / v.b, abs(v.b)], [`${F(v.c)}/${P(v.d)}`, v.c / v.d, abs(v.d)], [frac.replace('-', '−'), r.outputs[1].value, den]];
      const units = Math.max(1, ...rows.map(q => Math.ceil(abs(q[1]) - 1e-12))), one = (W - 28) / units;
      let s = '';
      rows.forEach(([label, x, d], i) => {
        const y = 24 + i * 56, cell = one / d;
        s += txt(14, y - 7, `${['', SIGN[v.op] + ' ', '= '][i]}${label.length > 30 ? F(x) : label}${x < 0 ? ' (меньше нуля)' : ''}`);
        s += rect(14, y, W - 28, 24, 'rg-box') + rect(14, y, abs(x) * one, 24, x < 0 ? 'rg-neg' : i === 2 ? 'rg-fill2' : 'rg-fill');
        if (Number.isInteger(d) && cell >= 5) for (let k = 1; k * cell < W - 28.5; k++) s += line(14 + k * cell, y, 14 + k * cell, y + 24, 'rg-cut');
        if (units <= 20) for (let k = 1; k < units; k++) s += line(14 + k * one, y - 3, 14 + k * one, y + 27, 'rg-ax');
      });
      return svg(178, `Полосы: ${rows.map((q, i) => ['', SIGN[v.op] + ' ', '= '][i] + F(q[1])).join(' ')}`, s + txt(14, 176, units > 1 ? (units <= 20 ? 'жирная черта — целая единица' : `вся полоса — ${F(units)} единиц`) : 'вся полоса — целая единица', { c: 'rg-n' }));
    },
    cap: (v, r) => (v.op === 'add' || v.op === 'sub' ? `Доли разного размера напрямую не сложить. Поэтому обе дроби сначала делят на одинаковые доли, и в ответе выходит ${esc(r.outputs[0].text)}.`
      : v.op === 'mul' ? 'Умножить на дробь — значит взять от первого числа такую часть.' : 'Разделить — значит узнать, сколько раз вторая дробь помещается в первой.'),
    mistake(v, r) {
      const { a, b, c, d } = v, S = r.outputs[1].value, sg = v.op === 'sub' ? -1 : 1, z = SIGN[v.op];
      const list = {
        add: () => [[`Складывают отдельно верх и низ: (a + c)/(b + d) = ${F(a + c)}/${P(b + d)}.`, (a + c) / (b + d), 'проверьте на ½ + ½: так вышло бы 2/4, то есть снова половина, а должна быть единица.'],
          [`Берут общий знаменатель, но не умножают числители: (a + c)/(b·d) = ${F(a + c)}/${P(b * d)}.`, (a + c) / (b * d), 'если знаменатель умножили, числитель умножают на то же число, иначе сама дробь меняется.']],
        mul: () => [[`Умножают крест-накрест: (a·d)/(b·c) = ${F(a * d)}/${P(b * c)}.`, a * d / (b * c), 'крест-накрест — это деление. При умножении числитель идёт на числитель, знаменатель на знаменатель.'],
          ['Складывают верх и низ вместо умножения.', (a + c) / (b + d), 'между дробями стоит знак умножения: перемножают и верх, и низ.']],
        div: () => [[`Забывают перевернуть вторую дробь: (a·c)/(b·d) = ${F(a * c)}/${P(b * d)}.`, a * c / (b * d), 'проверьте умножением: ответ, умноженный на вторую дробь, должен дать первую.'],
          [`Переворачивают не ту дробь: (b·c)/(a·d) = ${F(b * c)}/${P(a * d)}.`, b * c / (a * d), 'проверьте умножением: ответ, умноженный на вторую дробь, должен дать первую.']],
      };
      list.sub = () => [[`Вычитают отдельно верх и низ: (a − c)/(b − d) = ${F(a - c)}/${P(b - d)}.`, (a - c) / (b - d), 'проверьте сложением: ответ плюс вторая дробь должны дать первую.'],
        [`Берут общий знаменатель, но не умножают числители: (a − c)/(b·d) = ${F(a - c)}/${P(b * d)}.`, (a + sg * c) / (b * d), 'если знаменатель умножили, числитель умножают на то же число, иначе сама дробь меняется.'],
        [`Переставляют дроби местами: c/d ${z} a/b.`, -S, 'от перестановки при вычитании меняется знак. Если первая дробь больше второй, ответ положительный.']];
      return slip(S, '', list[v.op]());
    },
    task: {
      text: 'Вычислите 3/4 − 1/6. Ответ запишите дробью, например 5/8.',
      answer: 7 / 12, unit: '', tol: 0.01,
      wrong: [
        { value: -1, hint: 'Похоже, вы вычли отдельно верх и низ: 2/(−2). Сначала приведите дроби к общему знаменателю.' },
        { value: 1 / 6, hint: 'Похоже, общий знаменатель 12 взят, а числители не умножены: 2/12. Числитель умножают на то же число, что и знаменатель.' },
        { value: 11 / 12, hint: 'Похоже, вы сложили дроби, а нужно вычесть.' },
      ],
      solution: '<p>Общий знаменатель 12: 3/4 = 9/12, 1/6 = 2/12.</p><p>9/12 − 2/12 = 7/12. Дробь несократима.</p>',
    },
  });

  /* ---------- разбор ввода и проверка ответа ---------- */
  // число, дробь «7/12», смешанная «1 1/4», «2·10³»
  function num(str) {
    const s = String(str == null ? '' : str).trim().replace(/[−–]/g, '-');
    const mix = s.match(/^(-?)(\d+) (\d+)\s*\/\s*(\d+)$/);
    if (mix) return (mix[1] ? -1 : 1) * (Number(mix[2]) + Number(mix[3]) / Number(mix[4]));
    const fr = s.split('/');
    if (fr.length === 2) { const x = CE.parseNum(fr[0]) / CE.parseNum(fr[1]); return Number.isFinite(x) ? x : NaN; }
    const ten = s.match(/^(.+?)\s*[·*×]\s*10\s*(?:\^?\s*\(?([+-]?\d+)\)?|([⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+))$/);
    if (ten) return CE.parseNum(ten[1]) * Math.pow(10, Number(ten[2] || ten[3].replace('⁻', '-').replace('⁺', '').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(d))));
    return CE.parseNum(s);
  }
  // сырые строки полей → значения в СИ (единица поля лежит в raw[key + '__u'])
  window.CE_REF_VALS = (fields, inputs, raw) => {
    const out = {};
    for (const f of fields) {
      const s = String(raw[f.k] == null ? (f.def == null ? '' : f.def) : raw[f.k]).trim(), t = f.type || 'num';
      if (t !== 'num' && t !== 'int') { out[f.k] = s || (f.opts ? f.def : ''); continue; }
      const units = (inputs.find(i => i.key === f.k) || {}).units || [], u = units.find(q => q.u === raw[f.k + '__u']) || units[0];
      out[f.k] = s === '' ? NaN : num(s) * (u ? u.k : 1);
    }
    return out;
  };
  window.CE_REF_CHECK = (task, str) => {
    let s = String(str == null ? '' : str).trim().replace(/^[a-zа-яλ]′?\s*=\s*/i, '');
    if (task.unit && s.endsWith(task.unit)) s = s.slice(0, -task.unit.length).trim();
    const x = num(s), tol = task.tol || 0.01, is = y => abs(x - y) <= tol * abs(y) + 1e-12;
    const other = s.match(/^(.*\d)\s*[a-zа-яё][a-zа-яё0-9²³/·.\s]*$/i);
    if (task.unit && !Number.isFinite(x) && other && Number.isFinite(num(other[1].trim()))) return { kind: 'bad', html: `<p>Запишите ответ в единицах «${task.unit}», само обозначение можно не писать.</p>` };
    if (!Number.isFinite(x)) return { kind: 'bad', html: '<p>Введите ответ числом, например 2,5.</p>' };
    if (is(task.answer)) return { kind: 'right', html: '<p><b>Верно!</b></p>' + task.solution };
    const w = task.wrong.find(q => is(q.value));
    if (w) return { kind: 'wrong', html: `<p>${w.hint}</p>` };
    return { kind: 'other', html: '<p>Пока не сходится. Выпишите, что дано и в каких единицах, затем формулу, и только потом подставляйте числа. Знак ответа тоже проверьте.</p>' };
  };
})();
