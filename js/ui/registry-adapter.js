/* ============================================================
   Registry adapter — мост между движком (window.CE) и UI-дизайном.
   Движок (js/app.js) + data-файлы наполняют window.CE.registry.
   Этот файл выставляет глобали, которых ждёт дизайн-слой (app.jsx):
     window.CALCS, window.CATS, window.catById, window.fmt, window.raw, window.CEnorm
   ВАЖНО: CE_boot() на главной НЕ вызывается — старый рендерер не нужен,
   калькуляторы (и их compute) переиспользуются как есть → один источник
   правды с SEO-страницами /calc/*.html. Добавить калькулятор =
   по-прежнему один объект в js/calculators/*.js, ничего тут не менять.
   ============================================================ */
(function () {
  'use strict';
  var CE = window.CE;
  if (!CE) { console.error('[adapter] window.CE не найден — загрузите js/app.js до адаптера'); return; }

  /* ---------- форматирование чисел (ru) — из дизайн-системы ---------- */
  window.fmt = function (x, dp) {
    if (x === undefined || x === null || (typeof x === 'number' && !isFinite(x))) return '—';
    var n = Number(x);
    if (isNaN(n)) return '—';
    if (n === 0) return '0';
    if (CE.needsSci(n, dp)) return CE.sci(n);
    if (dp === undefined) {
      var a = Math.abs(n);
      if (Number.isInteger(n)) dp = 0;
      else if (a < 1) dp = Math.max(4, 3 - Math.floor(Math.log10(a)));   // не меньше 4 значащих
      else if (a < 10) dp = 3;
      else dp = 2;
    }
    var s = n.toFixed(dp);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    var parts = s.split('.'), int = parts[0], frac = parts[1];
    var neg = int.charAt(0) === '-'; if (neg) int = int.slice(1);
    int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    if (neg && /^[0 ]+$/.test(int) && !frac) neg = false; // не «-0»
    return (neg ? '-' : '') + int + (frac ? (',' + frac) : '');
  };
  // «сырое» значение для копирования (точка-десятичный, без группировки)
  window.raw = function (x, dp) {
    if (!isFinite(x)) return String(x);
    return (dp === undefined) ? String(+(+x).toPrecision(10)) : Number(x).toFixed(dp);
  };

  /* ---------- категории: CE.CATEGORIES → форма дизайна ----------
     Главная (tab:'home') = предметное ядро, где Vladimir репетитор (tut:true):
       Школа · Физика · Математика · Химия · Статистика.
     Вкладка «Все» (#/all) = полный каталог (все разделы, включая донорские
     tut:false: Экономика, IT, Здоровье, Быт, Стройка, Кухня, Генераторы).
     tab выводится из флага tut — один источник правды, не дублируем разметку.
     Glyph/cls совпадают с классами в css/app.css (.g-*). */
  var CATMETA = {
    school:      { glyph: 'А⁺', cls: 'g-school'   },
    physics:     { glyph: 'Ω',  cls: 'g-physics'  },
    math:        { glyph: '∑',  cls: 'g-math'     },
    chemistry:   { glyph: '⚗',  cls: 'g-chem'     },
    statistics:  { glyph: 'σ',  cls: 'g-stats'    },
    economics:   { glyph: '₽',  cls: 'g-econ'     },
    it:          { glyph: '01', cls: 'g-it'       },
    health:      { glyph: '♥',  cls: 'g-health'   },
    everyday:    { glyph: '≈',  cls: 'g-everyday' },
    construction:{ glyph: '⌂',  cls: 'g-construction' },
    cooking:     { glyph: '♨',  cls: 'g-cooking'  },
    generators:  { glyph: '⚙',  cls: 'g-generators' }
  };
  var ORDER = ['school', 'physics', 'math', 'chemistry', 'statistics', 'economics',
               'it', 'health', 'everyday', 'construction', 'cooking', 'generators'];
  window.CATS = ORDER.filter(function (id) { return CE.CATEGORIES[id]; }).map(function (id) {
    var m = CATMETA[id] || { glyph: '·', cls: 'g-everyday' };
    var tut = !!CE.CATEGORIES[id].tut;
    return { id: id, name: CE.CATEGORIES[id].title, glyph: m.glyph, cls: m.cls,
             tab: tut ? 'home' : 'other', tut: tut };
  });
  window.catById = function (id) { return window.CATS.find(function (c) { return c.id === id; }); };

  /* ---------- CE-input → design-field ---------- */
  function looksLikeList(inp) {
    if (inp.area || inp.list) return true;
    var lbl = inp.label || '', ph = inp.placeholder || '';
    // «выборк» без уточнения ловил «Размер выборки n» (скаляр!) → textarea-баг;
    // списком считаем только явные множественные формулировки.
    if (/список|числа|через пробел|новой строки|значения выборки|ряд значений/i.test(lbl)) return true;
    if (/\d[\s,;]+\d/.test(ph)) return true; // плейсхолдер вида «4 8 15 16»
    return false;
  }
  // Кнопка «±»: в физике — везде, кроме заведомо неотрицательных величин (nonneg у поля
  // или единица из NO_MINUS); в остальных разделах — только перечисленные поля.
  var NO_MINUS = ['кг', 'Ом', 'м²', 'м³', 'кг/м³', 'Гц', 'с', '°', 'Дж'];
  var SIGNED = {
    'quadratic': 'a b c', 'percentage': 'a b', 'linear-equation': 'a b', 'proportion': 'a b c',
    'fractions': 'a b c d', 'power-root': 'x n', 'derivative-point': 'x0', 'derivative-symbolic': 'x0',
    'definite-integral': 'a b', 'z-score': 'x mean', 'normal-prob': 'mean a b', 'confidence-interval': 'mean',
    'linear-regression': 'predict', 'temperature': 'val', 'random-number': 'min max'
  };
  function canBeNegative(inp, def) {
    if (inp.nonneg) return false;
    if (def.cat === 'physics') return NO_MINUS.indexOf(inp.unit) < 0;
    return (SIGNED[def.id] || '').split(' ').indexOf(inp.key) >= 0;
  }
  function toField(inp, def) {
    var f = { k: inp.key, label: inp.label };
    if (inp.unit) f.unit = inp.unit;
    if (inp.units && inp.units.length > 1) f.units = inp.units;
    if (inp.placeholder) f.ph = inp.placeholder;

    if (inp.options) {
      var opts = inp.options.map(function (o) { return { v: String(o.value), label: o.label }; });
      var maxLen = opts.reduce(function (m, o) { return Math.max(m, o.label.length); }, 0);
      f.type = (opts.length <= 3 && maxLen <= 12) ? 'seg' : 'select';
      f.opts = opts;
      f.def = (inp.default != null) ? String(inp.default) : opts[0].v;
    } else if (inp.text) {
      f.type = 'text';
      if (inp.default != null) f.def = String(inp.default);
    } else if (looksLikeList(inp)) {
      f.type = 'list';
      if (inp.default != null) f.def = String(inp.default);
    } else if (/\d{4}-\d{2}-\d{2}/.test(inp.placeholder || '') || /ГГГГ-ММ-ДД|YYYY-MM-DD/i.test(inp.label || '')) {
      f.type = 'date'; // нативный date-picker → value 'YYYY-MM-DD' (как и ждёт compute)
    } else {
      // свободный текст / формула? (нечисловой default, либо hint про операторы/функции)
      var numericDefault = (inp.default == null) || !isNaN(Number(String(inp.default).replace(',', '.')));
      var isFormula = /^(expr|formula)$/i.test(inp.key) || /оператор|функци|формул/i.test(inp.hint || '');
      if (isFormula) {
        f.type = 'expr';
        if (inp.hint) f.hint = inp.hint;
        if (inp.default != null) f.def = String(inp.default);
      } else if (!numericDefault) {
        f.type = 'text';
        if (inp.default != null) f.def = String(inp.default);
      } else {
        f.type = 'num';
        f.sign = canBeNegative(inp, def);
        if (inp.default != null) f.def = String(inp.default);
        if (!f.ph && inp.optional) f.ph = '—'; // «реши относительно пустого поля»
      }
    }
    return f;
  }

  /* ---------- нормализация результата CE → результат дизайна ---------- */
  function normalize(res) {
    if (!res) return { outputs: null };
    if (res.error) return { outputs: null, error: res.error, field: res.field };
    var out = { note: res.note, steps: res.steps, formula: res.formula };
    if (res.outputs && res.outputs.length) {
      out.outputs = res.outputs.map(function (o) {
        var value;
        if (o.text !== undefined) value = o.text;
        else if (o.digits != null && typeof o.value === 'number') value = CE.fmt(o.value, o.digits);
        else value = o.value;
        return { label: o.label, unit: o.unit, primary: !!o.primary, value: value, key: o.key };
      });
    } else {
      out.outputs = null;
    }
    return out;
  }
  window.CEnorm = normalize;

  /* ---------- единицы и обозначения ----------
     compute калькулятора живёт в СИ и в обозначениях кода. Здесь, снаружи, в решение
     добавляются исходные числа ученика, шаг перевода в СИ и ответ в удобной единице. */
  var SYM = /[A-Za-z\u0370-\u03ff]+[₀-₉ᵢₒ]*/g;
  function symOf(inp) {                     // «Сила тока I» → I
    var m = (inp.label || '').match(SYM);
    return inp.sym || (m ? m[m.length - 1] : '');
  }
  function digitsOf(x) { return String(x).replace(/e.*$/, '').replace(/\D/g, '').replace(/^0+/, '').length; }
  var SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  function factor(k) {                      // « · 1000», « · 10⁻⁶», « / 3,6»
    var plain = function (x) { return String(x).replace('.', ','); };
    var p = Math.round(Math.log10(k));
    if (p < -3 && Math.abs(k / Math.pow(10, p) - 1) < 1e-9) return ' · 10⁻' + String(-p).replace(/\d/g, function (d) { return SUP[d]; });
    if (digitsOf(k) > 10) return ' / ' + plain(Number((1 / k).toPrecision(12)));
    return ' · ' + (k < 1e4 ? plain(k) : CE.step.n(k));
  }
  // решение начинается с данных ученика: «R = 36 кОм», следом — перевод в СИ
  function explainUnits(steps, def, v, units) {
    var st = CE.step, lines = [], given = steps[0];
    (def.inputs || []).forEach(function (inp) {
      var c = units[inp.key], si = v[inp.key];
      if (!c || c.k === 1 || typeof si !== 'number' || !isFinite(si)) return;
      var x = Number.isFinite(c.x) ? c.x : CE.fromSI(si, c.k), sym = symOf(inp), siUnit = inp.units[0].u;
      var was = sym + ' = ' + st.n(si) + ' ' + siUnit, at = -1;
      while ((at = given.indexOf(was, at + 1)) >= 0) {
        if (/[A-Za-z]/.test(given.charAt(at - 1)) || /[а-яё\/·²³]/i.test(given.charAt(at + was.length))) continue;
        given = given.slice(0, at) + sym + ' = ' + st.n(x) + ' ' + c.u + given.slice(at + was.length);
        break;
      }
      var exact = Math.abs(Number(si.toPrecision(6)) - si) <= 1e-12 * Math.abs(si) || digitsOf(si) <= 10;
      lines.push(sym + ' = ' + st.n(x) + ' ' + c.u + ' = ' + st.p(x) + factor(c.k) + ' ' + siUnit +
        (exact ? ' = ' : ' ≈ ') + st.n(si) + ' ' + siUnit);
    });
    if (!lines.length) return steps;
    var isGiven = /^Дано/.test(given);
    return (isGiven ? [given] : []).concat('Переведём в СИ: ' + lines.join('; '), steps.slice(isGiven ? 1 : 0));
  }
  // какое поле нашёл калькулятор: key у выхода, та же подпись или тот же символ с той же единицей
  function fieldOf(o, blanks) {
    return blanks.find(function (i) { return o.key ? o.key === i.key : o.label === i.label; }) ||
      (o.key ? undefined : blanks.find(function (i) {
        return o.unit === i.unit && symOf(i) && (o.label.match(SYM) || []).indexOf(symOf(i)) >= 0;
      }));
  }
  // ответ — в выбранной единице пустого поля или, если число в СИ неудобно, в подходящей
  function convertOutputs(out, res, def, v, units) {
    var st = CE.step, blanks = (def.inputs || []).filter(function (i) { return i.units && Number.isNaN(v[i.key]); });
    if (!out.outputs || !blanks.length) return;
    var parts = null, steps = out.steps;
    if (steps && /^Ответ: /.test(steps[steps.length - 1])) parts = steps[steps.length - 1].split('</b>');
    res.outputs.forEach(function (o, i) {
      if (typeof o.value !== 'number' || !isFinite(o.value) || o.digits != null || o.text !== undefined) return;
      var inp = fieldOf(o, blanks);
      if (!inp) return;
      var to = units[inp.key] || CE.autoUnit(o.value, inp.units);
      if (!to || to.k === 1) return;
      var x = CE.fromSI(o.value, to.k), shown = st.shown(o);
      out.outputs[i].value = x;
      out.outputs[i].unit = to.u;
      out.outputs[i].si = { value: o.value, unit: o.unit };
      var j = parts ? parts.findIndex(function (s) { return s.slice(-shown.length) === shown; }) : -1;
      if (j >= 0) parts[j] += ' ' + st.eq(x) + ' ' + to.u;
    });
    if (parts) out.steps = steps.slice(0, -1).concat(parts.join('</b>'));
  }
  function applyNotation(out, map) {
    if (!map) return out;
    var tr = function (s) { return CE.notate(map, s); };
    ['error', 'note', 'formula'].forEach(function (k) { if (out[k]) out[k] = tr(out[k]); });
    if (out.steps) out.steps = out.steps.map(tr);
    (out.outputs || []).forEach(function (o) { o.label = tr(o.label); });
    return out;
  }

  /* ---------- compute-обёртка: design-parsed → CE.compute(vals) ----------
     Воспроизводит подготовку входов из старого recompute():
       num  → parseFloat | NaN (для «реши относительно пустого»)
       opt  → строковое значение (CE.compute сам делает Number при нужде)
       list → строка как есть (CE.compute парсит сам).
     opt = {notation:'ege'|'ib', units:{key:{u,k,x}}} — выбранные единицы и x, введённый
     учеником; parsed уже в СИ. Без opt ответ и обозначения — как их вернул compute. */
  function wrapCompute(def, fields) {
    return function (parsed, opt) {
      var v = {};
      fields.forEach(function (f) {
        var val = parsed[f.k];
        if (f.type === 'num' || f.type === 'int') {
          v[f.k] = (val === undefined || val === null || val === '') ? NaN : Number(val);
        } else if (f.type === 'list') {
          v[f.k] = (val == null ? '' : String(val));
        } else {
          v[f.k] = val; // seg/select → строка
        }
      });
      var units = (opt && opt.units) || {}, approx = new Set();
      fields.forEach(function (f) {
        var x = v[f.k], c = units[f.k];
        if (typeof x !== 'number' || !isFinite(x)) return;
        if (digitsOf(x) > (c && c.k !== 1 ? 10 : 15)) approx.add(Math.abs(x));
        if (c && digitsOf(c.x) > 15) approx.add(Math.abs(c.x));
      });
      return CE.step.withApprox(approx, function () {
        var res;
        try { res = def.compute(v); }
        catch (e) { return { outputs: null, error: e.message }; }
        if (res && typeof res.then === 'function') return res; // async → Promise отдаём как есть, useCalcState ждёт и зовёт CEnorm
        var out = normalize(res);
        if (!opt) return out;
        if (out.steps && out.steps.length) out.steps = explainUnits(out.steps, def, v, units);
        convertOutputs(out, res, def, v, units);
        return applyNotation(out, (def.notation || {})[opt.notation]);
      });
    };
  }

  /* ---------- сборка плоского реестра CALCS ----------
     Каталог, поиск и счётчики разделов живут на МЕТАДАННЫХ (window.CE_CALC_INDEX,
     22 КБ) — раньше ради них страница грузила все js/calculators/*.js, 412 КБ.
     Полный объект (inputs + compute) есть сразу только у калькулятора, открытого
     на этой странице; остальные дополняются на лету через window.CEensure(id).
     Если индекса нет (локальный запуск без пересборки) — работаем как раньше,
     целиком из CE.registry. */
  function fill(entry, def) {
    var fields = (def.inputs || []).map(function (inp) { return toField(inp, def); });
    entry.sub = def.sub;                                  // обычно undefined → строка падает на desc
    entry.explain = def.explain;                          // HTML
    entry.faq = def.faq;                                  // [{q,a}] — частые вопросы
    entry.fields = fields;
    entry.notation = def.notation;                        // {ege:{V:'U'}, ib:{…}} — замены символов
    entry.compute = def.compute ? wrapCompute(def, fields) : null;
    if (def.url || def.external) entry.external = def.url || def.external;
    return entry;
  }

  var loaded = {};
  CE.registry.forEach(function (d) { loaded[d.id] = d; });
  var index = window.CE_CALC_INDEX;
  var source = (index && index.length) ? index : CE.registry;

  window.CALCS = source.map(function (m) {
    var e = { id: m.id, cat: m.cat, title: m.title, desc: m.desc, tags: m.tags || [],
              fields: null, compute: null };
    if (m.url || m.external) e.external = m.url || m.external;   // ЕГЭ/ОГЭ → ссылка-наружу
    if (loaded[m.id]) fill(e, loaded[m.id]);
    return e;
  });

  /* Догрузка полного калькулятора: возвращает Promise с той же записью CALCS —
     объект мутируется на месте, потому что на него уже ссылается UI. */
  var pending = {};
  function calcUrl(name) {
    var v = (window.CE_CALC_VER || {})[name];
    return '/js/calculators/' + name + '.js' + (v ? '?v=' + v : '');
  }
  window.CEensure = function (id) {
    var entry = window.CALCS.find(function (c) { return c.id === id; });
    if (!entry) return Promise.reject(new Error('нет калькулятора ' + id));
    if (entry.fields || entry.external) return Promise.resolve(entry);
    if (pending[id]) return pending[id];
    var file = (window.CE_CALC_FILES || {})[id];
    if (!file || !CE.loadScript) return Promise.reject(new Error('нечего грузить для ' + id));
    var deps = (window.CE_CALC_DEPS || {})[file] || [];
    var chain = deps.reduce(function (p, d) {
      return p.then(function () { return CE.loadScript(calcUrl(d)); });
    }, Promise.resolve());
    pending[id] = chain
      .then(function () { return CE.loadScript(calcUrl(file)); })
      .then(function () {
        var def = CE.byId[id];      // byId в движке — объект-словарь, не функция
        if (!def) throw new Error('файл ' + file + ' загружен, но ' + id + ' в нём не нашёлся');
        return fill(entry, def);
      })
      .catch(function (e) { delete pending[id]; throw e; });   // дать шанс повторной попытке
    return pending[id];
  };
})();
