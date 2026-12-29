"""Playwright-репро C1 (ТЗ «10 правок», строка 7): ввод с телефона. Мобильный viewport 390×844.
Свой http.server на свободном порту, внешние запросы блокируются. PASS/FAIL построчно, код 1 при FAIL.
Страницы грузят js/ui/ui.build.js — после правки *.jsx бандл надо пересобрать."""
import functools
import sys
import threading
import http.server

from playwright.sync_api import sync_playwright

from smoke_calc_c1 import RESULTS, ROOT, Quiet, check, fill, open_calc, pick, state


def attrs(page, key):
    return page.locator(f"#in_{key}").evaluate(
        "e => ({tag: e.tagName, type: e.getAttribute('type'), mode: e.getAttribute('inputmode')})")


def keyboard_ok(a):
    # на iPhone клавиатуры decimal/numeric не имеют минуса (и пробела для списка)
    return (a["mode"] or "").lower() not in ("decimal", "numeric") and (a["type"] or "").lower() != "number"


def minus_and_list(page, base):
    open_calc(page, base, "linear-equation")
    for key in ("a", "b"):
        a = attrs(page, key)
        check(f"R7 linear-equation: в поле {key} можно набрать минус", keyboard_ok(a), a)
    page.locator("#in_b").tap()
    page.locator("#in_b").fill("")
    page.keyboard.type("-7")
    page.wait_for_timeout(60)
    got = (page.input_value("#in_b"), pick(state(page), r"^x$"))
    check("R7 linear-equation: 2x − 7 = 0 → x = 3,5", got == ("-7", "3,5"), got)

    open_calc(page, base, "descriptive")
    a = attrs(page, "data")
    check("R7 descriptive: в поле списка можно набрать пробел", keyboard_ok(a), a)
    page.locator("#in_data").tap()
    page.locator("#in_data").fill("")
    page.keyboard.type("12 15 11")
    page.wait_for_timeout(60)
    got = (page.input_value("#in_data"), pick(state(page), r"Количество"))
    check("R7 descriptive принимает «12 15 11» (n=3)", got == ("12 15 11", "3"), got)


def steps_open(page, base):
    for cid in ("molar-mass", "solution-concentration"):
        open_calc(page, base, cid)
        check(f"R7 {cid}: это мобильная вёрстка с блоком «Решение»", page.locator(".steps-h").count() == 1,
              page.locator(".steps-h").count())
        body = page.locator(".steps-body")
        check(f"R7 {cid}: «Решение» открыто сразу, без клика", body.count() == 1 and body.first.is_visible(),
              f".steps-body: {body.count()}")


def labels(page, base):
    for cid in ("linear-equation", "descriptive", "ohms-law", "molar-mass", "triangle-area", "definite-integral"):
        open_calc(page, base, cid)
        r = page.evaluate("""() => {
          const els = [...document.querySelectorAll('.field input[id^=in_], .field textarea[id^=in_], .field select[id^=in_]')];
          return {n: els.length, bad: els.filter(e => {
            const l = e.closest('.field').querySelector('label');
            return !l || l.getAttribute('for') !== e.id;
          }).map(e => e.id)};
        }""")
        check(f"R7 {cid}: label[for] совпадает с id поля", r["n"] > 0 and not r["bad"], r)


def main():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = "http://127.0.0.1:%d" % srv.server_address[1]
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
            ctx.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
            page = ctx.new_page()
            page.set_default_timeout(8000)
            for group in (minus_and_list, steps_open, labels):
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
