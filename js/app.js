/* ============================================================
   Calculate Everything — движок
   Калькулятор = одна декларация в js/calculators/*.js
   Добавить калькулятор = добавить объект в массив. Кода менять не нужно.
   ============================================================ */

// Глобальный реестр. Модули калькуляторов вызывают CE.register(cat, [defs]).
window.CE = (function () {
  const CATEGORIES = {
    school:     { title: 'Школа и экзамены', en: 'School & Exams', emoji: '🎓', tut: true },
    physics:    { title: 'Физика',      en: 'Physics',     emoji: '⚛️', tut: true  },
    math:       { title: 'Математика',  en: 'Math',        emoji: '∑',  tut: true  },
    chemistry:  { title: 'Химия',       en: 'Chemistry',   emoji: '⚗️', tut: true  },
    statistics: { title: 'Статистика',  en: 'Statistics',  emoji: '📊', tut: true  },
    economics:  { title: 'Экономика',   en: 'Economics',   emoji: '💰', tut: false },
    it:         { title: 'IT и программирование', en: 'IT & Programming', emoji: '💻', tut: false },
    health:     { title: 'Здоровье и тело', en: 'Health & Body', emoji: '🏥', tut: false },
    everyday:   { title: 'На каждый день', en: 'Everyday',  emoji: '🧮', tut: false },
    construction:{ title: 'Стройка и ремонт', en: 'Construction & Repair', emoji: '🧱', tut: false },
    cooking:    { title: 'Кухня и кулинария', en: 'Cooking', emoji: '🍳', tut: false },
    generators: { title: 'Генераторы', en: 'Generators', emoji: '⚙️', tut: false },
  };

  const registry = [];          // все калькуляторы
  const byId = {};

  function register(cat, defs) {
    for (const d of defs) {
      d.cat = cat;
      registry.push(d);
      byId[d.id] = d;
    }
  }

  // ---- утилиты форматирования ----
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  // стандартный вид: 2,5·10⁻⁴ (4 значащие цифры)
  function sci(x) {
    const [m, e] = Number(x).toExponential(3).split('e');
    const exp = String(Number(e)).replace('-', '⁻').replace(/\d/g, d => SUP[d]);
    return m.replace(/\.?0+$/, '').replace('.', ',') + '·10' + exp;
  }
  // когда обычная запись соврала бы: мелкое, огромное неточное или округлившееся в ноль
  function needsSci(x, digits) {
    const a = Math.abs(x);
    if (a === 0) return false;
    if (digits === 0 && a < 0.5) return false; // деньги: 0,3 копейки — это «0 ₽»
    if (a < 1e-3) return true;
    if (a >= 1e12 && !Number.isSafeInteger(x)) return true;
    return digits !== undefined && Number(a.toFixed(digits)) === 0;
  }
  function fmt(x, digits) {
    if (x === null || x === undefined || Number.isNaN(x)) return '—';
    if (!isFinite(x)) return '∞';
    x = Number(x);
    if (needsSci(x, digits)) return sci(x);
    const s = x.toLocaleString('ru-RU', { maximumFractionDigits: digits !== undefined ? digits : 6 });
    return /^[-−]0$/.test(s) ? '0' : s;
  }
  // остаток вычитания, ничтожный ОТНОСИТЕЛЬНО слагаемых, — это ноль (не общий порог: 2,5·10⁻⁴ остаётся)
  function snap(x, scale, rel) {
    if (!Number.isFinite(x) || !Number.isFinite(scale)) return x;
    return Math.abs(x) <= (rel || 1e-12) * Math.abs(scale) ? 0 : x;
  }

  // ---- «Решение по шагам» ----
  // Шаги вставляются как HTML: числа — через n/p/r/m, любой текст пользователя — через esc.
  const step = (function () {
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const paren = s => /^[-−]|·/.test(s) ? `(${s})` : s;
    // введённое число — без округления; исключение — значения с длинным хвостом (60 км/ч → 16,6667 м/с)
    let approx = null;
    function withApprox(set, fn) { approx = set; try { return fn(); } finally { approx = null; } }
    function n(x) {
      if (approx && approx.has(Math.abs(x))) x = Number(x.toPrecision(6));
      const a = Math.abs(x);
      if (!Number.isFinite(x) || a === 0) return fmt(x);
      if (a < 1e-3 || (a >= 1e12 && !Number.isSafeInteger(x))) {
        const [m, e] = x.toExponential().split('e');
        return m.replace('.', ',') + '·10' + String(Number(e)).replace('-', '⁻').replace(/\d/g, d => SUP[d]);
      }
      return x.toLocaleString('ru-RU', { maximumFractionDigits: 18 });
    }
    // ответ — ровно так, как его показывает карточка результата
    const r = (x, d) => d === undefined && window.fmt ? window.fmt(x) : fmt(x, d);
    // промежуточное число: 6 знаков, шум double срезан
    const m = x => fmt(Number.isFinite(x) ? Number(x.toPrecision(14)) : x);
    const back = s => {
      const [k, e] = s.replace(/\s/g, '').replace(',', '.').split('·10');
      return Number(k + (e ? 'e' + e.replace('⁻', '-').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, d => SUP.indexOf(d)) : ''));
    };
    // «=», если показано точное значение, иначе «≈»
    const sign = (x, s) => Math.abs(back(s) - x) <= 1e-12 * Math.abs(x) ? '=' : '≈';
    const eq = (x, d) => { const s = r(x, d); return sign(x, s) + ' ' + s; };
    const eqm = (x, pre = '', post = '') => { const s = m(x); return `${sign(x, s)} ${pre}${pre || post ? paren(s) : s}${post}`; };
    const shown = o => o.text !== undefined ? '= ' + esc(o.text) : eq(o.value, o.digits) + (o.unit ? ' ' + o.unit : '');
    return {
      esc, n, r, m, eq, eqm, shown, withApprox,
      p: x => paren(n(x)),
      pm: x => paren(m(x)),
      // длинный ряд: начало … конец
      cut: (arr, sep, max = 12) => (arr.length <= max ? arr : [...arr.slice(0, max - 2), '…', arr[arr.length - 1]]).join(sep),
      // pairs: [обозначение, выход]; ответа нет (∞, NaN) → нет и решения
      done(steps, ...pairs) {
        if (pairs.some(([, o]) => o.text === undefined && !Number.isFinite(o.value))) return undefined;
        return [...steps, 'Ответ: ' + pairs.map(([s, o]) => `<b>${s} ${shown(o)}</b>`).join('; ')];
      },
    };
  })();

  // ---- разбор ввода (единый для полей и списков) ----
  // Одно число: десятичная запятая или точка, разряды пробелами («1 000», «12 345,6»).
  // Всё остальное — NaN.
  function parsePlain(s) {
    let t = String(s == null ? '' : s).trim().replace(/[−–]/g, '-');
    if (/^[+-]?\d{1,3}([ \u00a0\u202f]\d{3})+([.,]\d+)?$/.test(t)) t = t.replace(/[ \u00a0\u202f]/g, '');
    t = t.replace(',', '.');
    return /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(t) ? Number(t) : NaN;
  }
  // Одиночное поле: ещё и «3/4», «2·10³», «2*10^3», «10^-6» (в списках такие записи не разбираем)
  function parseNum(s) {
    const t = String(s == null ? '' : s).trim().replace(/[−–]/g, '-');
    const frac = t.split('/');
    if (frac.length === 2) {
      const a = parsePlain(frac[0]), b = parsePlain(frac[1]);
      return b === 0 ? NaN : a / b;
    }
    const sciForm = t.match(/^(?:(.*\S)\s*[·⋅×*xх]\s*|([+-]?))10(?:\s*\^\s*\(?([+-]?\d+)\)?|([⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+))$/);
    if (!sciForm) return parsePlain(t);
    const mant = sciForm[1] === undefined ? (sciForm[2] === '-' ? -1 : 1) : parsePlain(sciForm[1]);
    const exp = sciForm[3] || sciForm[4].replace('⁺', '').replace('⁻', '-').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, d => SUP.indexOf(d));
    return Number(mant + 'e' + Number(exp));
  }
  // короткое объяснение у поля; '' — число прочитано
  function numError(s) {
    const t = String(s == null ? '' : s).trim(), x = parseNum(t);
    if (Number.isFinite(x)) return '';
    if (/^[+−–-]$/.test(t)) return 'Допишите число после знака.';
    if (x === Infinity || x === -Infinity) return 'Слишком большое число.';
    const frac = t.split('/');
    if (frac.length === 2 && Number.isFinite(parsePlain(frac[0])) && parsePlain(frac[1]) === 0) return 'На ноль делить нельзя.';
    return 'Это не число. Примеры: 0,5; 3/4; 2·10³.';
  }
  // Список: разделители — пробел, «;», перевод строки и запятая перед пробелом.
  // Запятая внутри числа — десятичная; две и более в одном куске («1,2,3») — это перечисление.
  // Разряды склеиваются только по неразрывному пробелу или перед группой «000» («1 000»).
  function parseList(s) {
    const src = String(s == null ? '' : s)
      .replace(/(\d)[\u00a0\u202f](?=\d{3}(?!\d))/g, '$1')
      .replace(/(^|[\s;])([+−–-]?[1-9]\d{0,2}(?: 000)+)(?=$|[\s;.,])/g, (m, p, n) => p + n.replace(/ /g, ''));
    const values = [], bad = [];
    for (const tok of src.split(/[\s;]+|,(?=\s|;|$)/)) {
      if (!tok) continue;
      // есть точка → она десятичная, а запятая — разделитель («1.5,2.5»)
      const split = tok.split(',').length > 2 || (tok.includes('.') && tok.includes(','));
      for (const part of (split ? tok.split(',') : [tok])) {
        if (!part) continue;
        const x = parsePlain(part);
        if (Number.isFinite(x)) values.push(x); else bad.push(part);
      }
    }
    return { values, bad };
  }
  // точная десятичная запись числа: x = m / 10^k (m — BigInt)
  function toDecimal(x) {
    const [mant, e] = String(x).split('e');
    const [int, frac = ''] = mant.split('.');
    let m = BigInt(int + frac), k = frac.length - Number(e || 0);
    if (k < 0) { m *= BigInt(10) ** BigInt(-k); k = 0; }
    return { m, k };
  }

  // ---- единицы полей: [{u:'м/с',k:1},{u:'км/ч',k:1/3.6}], первая — СИ, значение_СИ = введённое·k ----
  // округление до 15 (14) значащих срезает шум double: 36 км/ч — ровно 10 м/с
  const toSI = (x, k) => Number((x * k).toPrecision(15));
  const fromSI = (x, k) => Number((x / k).toPrecision(14));
  // Единица для неудобного ответа (< 0,01 или ≥ 10⁴): самая крупная, в которой
  // малое число не меньше 0,1 (0,25 мА), а большое — не меньше 1 (101 кПа, не 0,101 МПа).
  // Только десятичные приставки: переводить скорость света в км/ч или давление в атм никто не просил.
  function autoUnit(x, units) {
    const a = Math.abs(x);
    if (!Number.isFinite(x) || a === 0 || (a >= 0.01 && a < 1e4)) return null;
    const fits = units.slice(1).filter(({ k }) => {
      const lg = Math.log10(k), y = fromSI(a, k);
      return Math.abs(lg - Math.round(lg)) < 1e-9 && y >= (a < 1 ? 0.1 : 1) && y < 1e4;
    });
    return fits.sort((p, q) => q.k - p.k)[0] || null;
  }

  // ---- обозначения: одновременная замена целых латинских/греческих символов с индексами ----
  // HTML-теги и &сущности; пропускаются; единицы в текстах кириллические и под замену не попадают.
  function notate(map, html) {
    if (!map || typeof html !== 'string') return html;
    return html.replace(/<[^>]*>|&[a-z]+;|[A-Za-z\u0370-\u03ff]+[₀-₉ᵢₒ]*/g,
      t => Object.prototype.hasOwnProperty.call(map, t) ? map[t] : t);
  }

  // ---- ленивый загрузчик тяжёлых библиотек (CAS и т.п.) ----
  // Грузит <script> один раз, кэширует Promise. Так «серьёзная» математика
  // (символьные производные/интегралы через math.js) живёт в браузере и
  // подгружается ТОЛЬКО на своей странице — сервер не нужен, остальные
  // калькуляторы не утяжеляются. Используется calc'ами, чей compute() async.
  const _scripts = {};
  function loadScript(src) {
    if (_scripts[src]) return _scripts[src];
    _scripts[src] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { delete _scripts[src]; reject(new Error('Не удалось загрузить модуль: ' + src)); };
      document.head.appendChild(s);
    });
    return _scripts[src];
  }

  return { CATEGORIES, registry, byId, register, fmt, snap, sci, needsSci, step, parseNum, numError, parseList, toSI, fromSI, autoUnit, notate, toDecimal, loadScript };
})();

/* ============================================================
   Рендер — выполняется после загрузки всех модулей калькуляторов
   ============================================================ */
function CE_boot() {
  const CE = window.CE;
  const app = document.getElementById('app');

  // --- роутер по hash: #/  | #/cat/physics | #/calc/ohms-law ---
  function parseHash() {
    const h = (location.hash || '#/').replace(/^#/, '');
    const parts = h.split('/').filter(Boolean);
    if (parts[0] === 'calc' && parts[1]) return { view: 'calc', id: parts[1] };
    if (parts[0] === 'cat' && parts[1])  return { view: 'cat', cat: parts[1] };
    // статическая предрендеренная страница: <body data-calc="id"> и пустой hash
    const dc = document.body && document.body.dataset && document.body.dataset.calc;
    if (dc && (!location.hash || location.hash === '#/' || location.hash === '#')) return { view: 'calc', id: dc };
    return { view: 'home' };
  }

  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    for (const kid of kids) {
      if (kid == null) continue;
      e.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    }
    return e;
  }

  // ---------- HOME ----------
  function renderHome() {
    app.innerHTML = '';
    // hero
    app.appendChild(el('section', { class: 'hero' },
      el('h1', null, 'Calculate ', el('em', null, 'Everything')),
      el('p', { class: 'lead' },
        'Калькуляторы на все случаи жизни. Физика · математика · экономика · статистика. ' +
        'С формулами и пояснениями, а в физике, математике и статистике — с решением по шагам.'),
      (function () {
        const box = el('div', { class: 'searchbox' });
        const inp = el('input', { type: 'search', id: 'q', placeholder: '🔎  Поиск калькулятора: «закон ома», «ипотека», «z-score»…', autocomplete: 'off' });
        inp.addEventListener('input', () => renderResults(inp.value.trim().toLowerCase()));
        box.appendChild(inp);
        return box;
      })()
    ));

    const results = el('div', { id: 'results' });
    app.appendChild(results);
    renderResults('');
  }

  // карточка калькулятора: внутренняя (#/calc/id) или внешняя ссылка (d.url → открыть на другом сайте)
  function calcCard(d) {
    if (d.url) return el('a', { class: 'card external', href: d.url, target: '_blank', rel: 'noopener' },
      el('h3', null, d.title + ' ↗'),
      el('p', null, d.desc || ''));
    return el('a', { class: 'card', href: '#/calc/' + d.id },
      el('h3', null, d.title),
      el('p', null, d.desc || ''));
  }

  function matches(d, q) {
    if (!q) return true;
    const hay = (d.title + ' ' + (d.title_en || '') + ' ' + (d.desc || '') + ' ' + (d.tags || []).join(' ')).toLowerCase();
    return q.split(/\s+/).every(w => hay.includes(w));
  }

  function renderResults(q) {
    const wrap = document.getElementById('results');
    if (!wrap) return;
    wrap.innerHTML = '';
    for (const key in CE.CATEGORIES) {
      const c = CE.CATEGORIES[key];
      const items = CE.registry.filter(d => d.cat === key && matches(d, q));
      if (!items.length) continue;
      const sec = el('section', { class: 'cat' },
        el('h2', null, el('span', { class: 'emoji' }, c.emoji), c.title,
          el('span', { class: 'count' }, String(items.length))));
      const grid = el('div', { class: 'grid' });
      for (const d of items) grid.appendChild(calcCard(d));
      sec.appendChild(grid);
      wrap.appendChild(sec);
    }
    if (!wrap.children.length) {
      wrap.appendChild(el('p', { class: 'empty' }, 'Ничего не найдено. Попробуйте другой запрос.'));
    }
  }

  // ---------- CALC ----------
  function renderCalc(id, opts) {
    opts = opts || {};
    const d = CE.byId[id];
    if (!d) { location.hash = '#/'; return; }
    if (d.url) { window.location.href = d.url; return; }  // внешняя карточка — уводим на другой сайт
    app.innerHTML = '';
    const c = CE.CATEGORIES[d.cat];

    if (!opts.embed) app.appendChild(el('nav', { class: 'crumbs' },
      el('a', { href: '#/' }, '← Все калькуляторы'),
      el('span', null, ' · '),
      el('span', { class: 'crumb-cat' }, c.emoji + ' ' + c.title)));

    const head = el('header', { class: 'calc-head' },
      el('h1', null, d.title),
      d.title_en ? el('p', { class: 'en' }, d.title_en) : null,
      d.desc ? el('p', { class: 'desc' }, d.desc) : null);
    app.appendChild(head);

    const form = el('div', { class: 'calc-form' });
    const inputs = {};
    for (const f of (d.inputs || [])) {
      const id2 = 'in_' + f.key;
      const row = el('div', { class: 'field' });
      row.appendChild(el('label', { for: id2 }, f.label + (f.unit ? '' : '')));
      const inWrap = el('div', { class: 'in-wrap' });
      let control;
      if (f.options) {
        control = el('select', { id: id2 });
        for (const o of f.options) control.appendChild(el('option', { value: String(o.value) }, o.label));
        if (f.default !== undefined) control.value = String(f.default);
      } else {
        control = el('input', { id: id2, type: 'text', inputmode: 'decimal',
          placeholder: f.placeholder || (f.optional ? 'оставьте пустым, чтобы найти' : '') });
        if (f.default !== undefined) control.value = String(f.default);
      }
      control.addEventListener('input', recompute);
      control.addEventListener('change', recompute);
      inWrap.appendChild(control);
      if (f.unit) inWrap.appendChild(el('span', { class: 'unit' }, f.unit));
      row.appendChild(inWrap);
      if (f.hint) row.appendChild(el('small', { class: 'hint' }, f.hint));
      form.appendChild(row);
      inputs[f.key] = control;
    }
    app.appendChild(form);

    const out = el('div', { class: 'calc-out', id: 'out' });
    app.appendChild(out);

    let _seq = 0;
    function recompute() {
      const my = ++_seq;
      const vals = {};
      for (const f of (d.inputs || [])) {
        const raw = inputs[f.key].value;
        if (f.options) { vals[f.key] = raw; }
        else if (raw.trim() === '') { vals[f.key] = NaN; }
        else { vals[f.key] = parseFloat(raw.replace(',', '.')); }
      }
      let res;
      try { res = d.compute(vals); }
      catch (e) { res = { error: e.message }; }
      // compute() может вернуть Promise (calc, грузящий тяжёлую CAS-библиотеку).
      // Синхронные калькуляторы возвращают объект — путь не меняется.
      if (res && typeof res.then === 'function') {
        if (!out.querySelector('.outputs')) renderOut(out, { note: '⏳ Загружаю математический модуль…' });
        res.then(r => { if (my === _seq) renderOut(out, r); })
           .catch(e => { if (my === _seq) renderOut(out, { error: e.message }); });
      } else {
        renderOut(out, res);
      }
    }

    function renderOut(out, res) {
      out.innerHTML = '';
      if (!res) return;
      if (res.error) {
        out.appendChild(el('div', { class: 'err' }, res.error));
        return;
      }
      if (res.outputs && res.outputs.length) {
        const ob = el('div', { class: 'outputs' });
        for (const o of res.outputs) {
          ob.appendChild(el('div', { class: 'result' + (o.primary ? ' primary' : '') },
            el('span', { class: 'r-label' }, o.label),
            el('span', { class: 'r-val' }, (o.text !== undefined ? o.text : CE.fmt(o.value, o.digits)),
              o.unit ? el('span', { class: 'r-unit' }, ' ' + o.unit) : null)));
        }
        out.appendChild(ob);
      }
      if (res.formula) out.appendChild(el('div', { class: 'formula', html: res.formula }));
      if (res.steps && res.steps.length) {
        const ul = el('ul', { class: 'steps' });
        for (const s of res.steps) ul.appendChild(el('li', { html: s }));
        out.appendChild(el('details', { class: 'steps-d', open: '' },
          el('summary', null, 'Пошаговое решение'), ul));
      }
      if (res.note) out.appendChild(el('p', { class: 'note', html: res.note }));
    }

    recompute();

    // embed-режим (Трек 2): только калькулятор, без статьи/CTA/связанных
    if (opts.embed) {
      app.appendChild(el('p', { class: 'embed-credit' },
        el('a', { href: 'https://calculators.podlevskikh.com/#/calc/' + d.id, target: '_blank', rel: 'noopener' },
          'Калькулятор · calculators.podlevskikh.com')));
      return;
    }

    // короткое объяснение (лид)
    if (d.explain) {
      app.appendChild(el('section', { class: 'explain' },
        el('h2', null, 'Как это работает'),
        el('div', { html: d.explain })));
    }

    // полная статья «теория за расчётом» (SEO + образование + воронка)
    const art = (window.CE_ARTICLES || {})[d.id];
    if (art) {
      app.appendChild(el('article', { class: 'article', html: art }));
    }

    // FAQ — частые вопросы (SEO: FAQPage JSON-LD генерит build-pages.py из d.faq)
    if (d.faq && d.faq.length) {
      const sec = el('section', { class: 'faq' }, el('h2', null, 'Частые вопросы'));
      for (const qa of d.faq) {
        sec.appendChild(el('details', { class: 'faq-item' },
          el('summary', { class: 'faq-q' }, qa.q),
          el('div', { class: 'faq-a', html: qa.a })));
      }
      app.appendChild(sec);
    }

    // ВОРОНКА: для предметов, где Vladimir репетитор — CTA на бронь
    if (c.tut) app.appendChild(tutorCTA(c));

    // связанные калькуляторы той же категории
    const related = CE.registry.filter(x => x.cat === d.cat && x.id !== d.id).slice(0, 6);
    if (related.length) {
      const sec = el('section', { class: 'related' }, el('h2', null, 'Похожие калькуляторы'));
      const grid = el('div', { class: 'grid' });
      for (const r of related) grid.appendChild(calcCard(r));
      sec.appendChild(grid);
      app.appendChild(sec);
    }
  }

  // ---- Воронка на репетиторство (физика/математика/статистика) ----
  function tutorCTA(c) {
    return el('section', { class: 'cta' },
      el('div', { class: 'cta-inner' },
        el('h2', null, 'Застряли в ' + c.title.toLowerCase() + '?'),
        el('p', null,
          'Я — Владимир, преподаю физику и математику 23 года (МГУ, IB/AP/SAT, Praxis 200/200). ' +
          'Разберём вашу задачу на бесплатной 20-минутной консультации.'),
        el('div', { class: 'cta-btns' },
          el('a', { class: 'btn primary', href: 'https://tutor.podlevskikh.com', target: '_blank', rel: 'noopener' }, '🎓 Мой сайт репетитора'),
          el('a', { class: 'btn', href: 'https://calendly.com/vladimir-podlevskikh/30min', target: '_blank', rel: 'noopener' }, '📅 Записаться'),
          el('a', { class: 'btn', href: 'https://t.me/VladimirPodlevskikh', target: '_blank', rel: 'noopener' }, '✈️ Telegram'),
          el('a', { class: 'btn', href: 'https://wa.me/37455873402', target: '_blank', rel: 'noopener' }, '💬 WhatsApp'))));
  }

  // ---- роутинг ----
  function route() {
    const r = parseHash();
    window.scrollTo(0, 0);
    if (r.view === 'calc') renderCalc(r.id);
    else renderHome();
    // обновить <title> для SEO
    if (r.view === 'calc' && CE.byId[r.id]) {
      document.title = CE.byId[r.id].title + ' — онлайн-калькулятор · Calculate Everything';
    } else {
      document.title = 'Calculate Everything — калькуляторы: физика, математика, экономика, статистика';
    }
  }
  // embed-режим (Трек 2): ?embed=<id>&brand=<hex> (iframe) ИЛИ window.CE_EMBED={id,brand} (автономный файл)
  const qs = new URLSearchParams(location.search);
  const ce = window.CE_EMBED || {};
  const embedId = ce.id || qs.get('embed');
  if (embedId) {
    document.body.classList.add('embed');
    const brand = ce.brand || qs.get('brand');
    if (brand && /^[0-9a-fA-F]{3,8}$/.test(brand)) {
      document.documentElement.style.setProperty('--accent', '#' + brand);
    }
    if (CE.byId[embedId]) {
      renderCalc(embedId, { embed: true });
      document.title = CE.byId[embedId].title;
    } else {
      app.appendChild(el('p', { class: 'empty' }, 'Калькулятор не найден.'));
    }
    return;
  }

  window.addEventListener('hashchange', route);
  route();
}
