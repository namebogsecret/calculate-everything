"""Playwright-репро C1 (ТЗ «10 правок», строки 1–4): то, что живёт в JSX (parseVals, ResultCard).
Свой http.server на свободном порту, внешние запросы блокируются. PASS/FAIL построчно, код 1 при FAIL.
Страницы грузят js/ui/ui.build.js — после правки *.jsx бандл надо пересобрать."""
import functools
import http.server
import re
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
RESULTS = []


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def check(name, ok, detail=""):
    RESULTS.append(ok)
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else " :: " + str(detail)[:240]), flush=True)


def norm(s):
    return re.sub(r"\s+", "", s or "")


def open_calc(page, base, cid):
    page.goto(f"{base}/calc/{cid}.html", wait_until="load")
    page.wait_for_selector(".result", timeout=8000)


def fill(page, values):
    for k, v in values.items():
        el = page.locator(f"#in_{k}").first
        if el.evaluate("e => e.tagName") == "SELECT":
            el.select_option(v)
        else:
            el.fill(v)
    page.wait_for_timeout(60)


def state(page):
    return page.evaluate("""() => {
      const r = document.querySelector('.result');
      const t = s => [...r.querySelectorAll(s)].map(e => e.textContent);
      return {text: r.textContent, hero: t('.res-val')[0] || null,
              lbl: t('.res-lbl')[0] || null,
              cells: [...r.querySelectorAll('.cell')].map(c => [c.querySelector('.k').textContent, c.querySelector('.v').textContent])};
    }""")


def values_by_label(st):
    d = dict(st["cells"])
    if st["hero"] is not None:
        d[st["lbl"]] = st["hero"]
    return d


def pick(st, label_re):
    for k, v in values_by_label(st).items():
        if re.search(label_re, k):
            return v.strip()
    return None


def highlighted(page, key):
    # контракт «поле подсвечено»: aria-invalid="true" либо класс invalid/error на поле или его .field
    return page.evaluate("""k => {
      const e = document.getElementById('in_' + k);
      const re = /(^|[\\s_-])(invalid|is-invalid|error|has-error|bad|err)($|[\\s_-])/i;
      if (e.getAttribute('aria-invalid') === 'true') return true;
      for (let n = e; n && n !== document.body; n = n.parentElement) {
        if (re.test(n.getAttribute('class') || '')) return true;
        if (n.classList.contains('field')) break;
      }
      return false;
    }""", key)


# ---------- правка 2 ----------
def input_tests(page, base):
    for raw in ("1,5 2,5 3,5", "1,5; 2,5; 3,5"):
        open_calc(page, base, "descriptive")
        fill(page, {"data": raw})
        st = state(page)
        got = (pick(st, r"Количество"), pick(st, r"Среднее"), pick(st, r"СКО выборочное"))
        check(f"R2 список «{raw}»: n=3, среднее 2,5, s=1", got == ("3", "2,5", "1"), got)

    for cid in ("correlation", "linear-regression"):
        open_calc(page, base, cid)
        fill(page, {"x": "1,5 2,5 3,5", "y": "3; 5; 7"})
        st = state(page)
        got = pick(st, r"Коэффициент r$") if cid == "correlation" else pick(st, r"Наклон")
        want = "1" if cid == "correlation" else "2"
        check(f"R2 {cid}: ряды с десятичной запятой и «;» разобраны", got == want, (got, st["text"][:120]))

    open_calc(page, base, "descriptive")
    fill(page, {"data": "1 000"})
    st = state(page)
    got = (pick(st, r"Количество"), norm(pick(st, r"Среднее")))
    check("R2 список «1 000» читается как 1000", got == ("1", "1000"), got)

    open_calc(page, base, "ohms-law")
    fill(page, {"V": "1 000", "R": "10", "I": ""})
    st = state(page)
    check("R2 числовое поле «1 000» читается как 1000 (I=100)", st["hero"] is not None and norm(st["hero"]) == "100А", st["text"][:120])

    for cid, key, other in (("ohms-law", "V", {"R": "10"}), ("quadratic", "a", {}), ("descriptive", "data", {})):
        open_calc(page, base, cid)
        fill(page, {**other, key: "abc"})
        st = state(page)
        hl = highlighted(page, key)
        check(f"R2 {cid}: «abc» — поле подсвечено, ответа нет", hl and st["hero"] is None,
              f"подсветка={hl}, ответ={st['hero']}")
        good = {"V": "5", "a": "1", "data": "1 2 3"}[key]
        fill(page, {key: good})
        check(f"R2 {cid}: после исправления ввода подсветка снята", not highlighted(page, key) and state(page)["hero"] is not None,
              state(page)["text"][:120])

    for label, vals in (("n=5,5", {"n": "5,5", "r": "2"}), ("k=2,5", {"n": "5", "r": "2,5"})):
        open_calc(page, base, "combinatorics")
        fill(page, vals)
        st = state(page)
        check(f"R2 комбинаторика {label} → ошибка, ответа нет",
              st["hero"] is None and re.search(r"цел", st["text"], re.I) is not None, st["text"][:120])

    open_calc(page, base, "fractions")
    fill(page, {"a": "1,5", "b": "2", "op": "add", "c": "1", "d": "3"}) if page.locator("#in_op").count() else fill(page, {"a": "1,5", "b": "2", "c": "1", "d": "3"})
    st = state(page)
    check("R2 дроби 1,5/2 + 1/3 = 13/12", norm(st["hero"]) == "13/12", st["text"][:120])


# ---------- правка 4 (сквозная) ----------
def format_tests(page, base):
    open_calc(page, base, "ohms-law")
    fill(page, {"V": "9", "R": "36000", "I": ""})
    st = state(page)
    # с правки 9 крупно — удобная единица, значение в СИ обязано стоять рядом
    check("R4 9 В / 36000 Ом → 0,25 мА, в СИ 2,5·10⁻⁴ А", norm(st["hero"]) == "0,25мА" and "вСИ:2,5·10⁻⁴А" in norm(st["text"]), st["text"])

    open_calc(page, base, "sphere")
    fill(page, {"r": "0,02"})
    st = state(page)
    check("R4 объём шара r=0,02 → 3,351·10⁻⁵", norm(st["hero"]).startswith("3,351·10⁻⁵"), st["hero"])

    open_calc(page, base, "normal-prob")
    fill(page, {"mean": "0", "sd": "1", "a": "4", "b": ""})
    got = pick(state(page), r"P\(X > 4\)")
    check("R4 P(X>4) → 3,17·10⁻⁵", re.match(r"^3,1(7|67\d*)·10⁻⁵$", norm(got)) is not None, got)


# ---------- правка 1 ----------
# Для каждого калькулятора подбираем входы, при которых compute даёт И ответ, И note.
PROBE = """async () => {
  const id = document.body.dataset.calc;
  const c = await window.CEensure(id);
  if (!c.compute) return null;
  const fields = c.fields;
  const cand = f => {
    const out = [];
    if (f.def !== undefined) out.push(String(f.def));
    if (f.type === 'seg' || f.type === 'select') return out.concat(f.opts.map(o => o.v));
    if (f.type === 'list') return out.concat(['1 2 3 4 6']);
    if (f.type === 'date') return out.concat(['2000-01-15']);
    const ph = String(f.ph || '').replace(/^например:?\\s*/i, '');
    if (/^-?\\d+([.,]\\d+)?$/.test(ph)) out.push(ph);
    return out;
  };
  for (const nums of [['10','3','2','1','5'], ['2','5','10','3','1'], ['100','15','36','95','1'], ['0.3','0.1','0.2','1','2']]) {
    const base = {}; let i = 0;
    for (const f of fields) {
      const own = cand(f);
      base[f.k] = own.length ? own[0] : nums[i++ % nums.length];
    }
    // все поля; затем по одному и по два пустых («реши относительно пустого»)
    const free = fields.filter(f => f.type !== 'seg' && f.type !== 'select');
    const blanks = [[]].concat(free.map(f => [f.k]));
    for (let a = 0; a < free.length; a++) for (let b = a + 1; b < free.length; b++) blanks.push([free[a].k, free[b].k]);
    // переключатели режима перебираем по всем вариантам: note бывает только в одном из них
    let modes = [{}];
    for (const f of fields) if (f.type === 'seg' || f.type === 'select') modes = modes.flatMap(m => f.opts.map(o => ({...m, [f.k]: o.v}))).slice(0, 40);
    for (const mode of modes) for (const bl of blanks) {
      const raw = {...base, ...mode}; bl.forEach(k => raw[k] = '');
      const parsed = {};
      fields.forEach(f => parsed[f.k] = (f.type === 'num' || f.type === 'int') ? (raw[f.k] === '' ? undefined : Number(raw[f.k].replace(',', '.'))) : raw[f.k]);
      let r; try { r = c.compute(parsed); if (r && r.then) r = window.CEnorm(await r); } catch (e) { continue; }
      if (r && r.outputs && r.note) {
        const d = document.createElement('div'); d.innerHTML = r.note;
        return {raw, note: d.textContent, html: /<[a-z]|&[a-z]+;/i.test(r.note),
                segs: fields.filter(f => f.type === 'seg').map(f => ({label: f.label, opt: f.opts.find(o => o.v === raw[f.k]).label})),
                keys: fields.filter(f => f.type !== 'seg' && f.type !== 'date').map(f => f.k)};
      }
    }
  }
  return null;
}"""

# note под ответом: элемент после .res-val вне статьи/разбора/FAQ, содержащий весь текст пояснения
BELOW = """note => {
  const n = s => s.replace(/\\s+/g, '');
  const ans = document.querySelector('.res-val');
  if (!ans) return 'нет ответа';
  const hit = [...document.querySelectorAll('div,p,span,aside,small')].some(e =>
    !e.closest('.article,.app-article,.explain,.faq,.steps') && !e.contains(ans) &&
    (ans.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) &&
    n(e.textContent).includes(n(note)) && e.getClientRects().length > 0);
  return hit ? 'ok' : 'пояснения под ответом нет';
}"""


def note_tests(page, base):
    open_calc(page, base, "thin-lens")
    fill(page, {"d0": "0,3", "f": "0,1", "di": ""})
    res = page.evaluate(BELOW, "M<0 — изображение перевёрнутое и действительное")
    check("R1 линза d0=0,3 f=0,1: пояснение «M < 0, …» под ответом, разметкой",
          res == "ok" and "&lt;" not in state(page)["text"], res)

    failed, covered, html = [], 0, 0
    for f in sorted((ROOT / "calc").glob("*.html")):
        cid = f.stem
        try:
            page.goto(f"{base}/calc/{cid}.html", wait_until="load")
            if page.locator("#in_expr").count():
                continue
            p = page.evaluate(PROBE)
            if not p:
                continue
            page.wait_for_selector(".result", timeout=8000)
            for seg in p["segs"]:
                page.locator(".field", has_text=seg["label"]).locator(".seg button", has_text=seg["opt"]).first.click()
            for k in p["keys"]:
                el = page.locator(f"#in_{k}")
                if el.count():
                    fill(page, {k: p["raw"][k]})
            res = page.evaluate(BELOW, p["note"])
            if res == "нет ответа":
                continue  # у калькуляторов с динамическими полями входы пробы не воспроизвелись
            covered += 1
            html += p["html"]
            if res != "ok":
                failed.append(cid)
        except Exception as e:
            failed.append(f"{cid}({type(e).__name__})")
    print(f"note-sweep: проверено {covered}, с HTML {html}, без пояснения {len(failed)}")
    check("R1 все /calc/*: note виден под hero-ответом", covered >= 30 and not failed,
          f"проверено {covered}, нет у {len(failed)}: {', '.join(failed)}")


def main():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = "http://127.0.0.1:%d" % srv.server_address[1]
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context()
            ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
            page = ctx.new_page()
            page.set_default_timeout(8000)
            for group in (input_tests, format_tests, note_tests):
                try:
                    group(page, base)
                except Exception as e:
                    check(f"{group.__name__} упал", False, e)
            browser.close()
    finally:
        srv.shutdown()
        srv.server_close()
    print(f"smoke: {RESULTS.count(True)} pass, {RESULTS.count(False)} fail")
    return 1 if False in RESULTS or not RESULTS else 0


if __name__ == "__main__":
    sys.exit(main())
