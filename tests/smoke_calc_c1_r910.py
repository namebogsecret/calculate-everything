"""Приёмка правок 9 и 10 ТЗ калькуляторов на телефоне 390×844.
Без аргумента поднимает локальный сервер, с аргументом-адресом проверяет живой сайт."""
import functools
import http.server
import re
import sys
import threading

from playwright.sync_api import sync_playwright

from smoke_calc_c1 import ROOT, Quiet

UA = ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
      "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")
REF = {"kinematics": [("v0", "10"), ("a", "2"), ("t", "3")], "kinetic-energy": [("m", "2"), ("v", "3")],
       "ohms-law": [("V", "12"), ("R", "4")], "wave": [("v", "340"), ("f", "170")],
       "triangle-area": [("x", "6"), ("y", "4")], "derivative-symbolic": [("x0", "2")],
       "percentage": [("a", "20"), ("b", "150")], "quadratic": [("a", "1"), ("b", "-5"), ("c", "6")],
       "descriptive": [("data", "4 8 15 16")], "fractions": [("a", "1"), ("b", "2"), ("c", "1"), ("d", "3")]}
CHANGE = {"kinematics": ("a", "-1"), "kinetic-energy": ("m", "5"), "ohms-law": ("R", "6"), "wave": ("f", "85"),
          "triangle-area": ("x", "9"), "derivative-symbolic": ("x0", "1"), "percentage": ("a", "45"),
          "quadratic": ("c", "4"), "descriptive": ("data", "1 2 30"), "fractions": ("a", "3")}
fails = []


def check(name, ok, got=""):
    print("PASS" if ok else "FAIL", name, "" if ok else f"→ {str(got)[:300]}", flush=True)
    if not ok:
        fails.append(name)


def text(pg, sel):
    return re.sub(r"[\u00a0\u202f]", " ", " ".join(pg.locator(sel).all_inner_texts()))


def go(pg, base, cid):
    pg.goto(f"{base}/calc/{cid}.html", wait_until="load")
    pg.wait_for_selector(".result", timeout=20000)
    pg.wait_for_timeout(200)


def put(pg, key, val):
    pg.locator(f"#in_{key}").fill(val)


def units(pg, base):
    go(pg, base, "ohms-law")
    check("R9 по умолчанию ЕГЭ: поле U", "U" in text(pg, "label[for=in_V]"), text(pg, "label[for=in_V]"))
    put(pg, "V", "9"); put(pg, "R", "36")
    pg.select_option("#in_R__u", "кОм")
    pg.wait_for_timeout(300)
    check("R9 9 В и 36 кОм → 0,25 мА", "0,25" in text(pg, ".res-main") and "мА" in text(pg, ".res-main"), text(pg, ".result"))
    st = text(pg, ".steps-body")
    check("R9 решение: перевод в СИ и U", "36 000 Ом" in st and "I = U / R" in st, st)
    pg.locator('[data-notation="ib"]').first.click()
    pg.wait_for_timeout(200)
    st = text(pg, ".steps-body")
    check("R9 IB/AP меняет поле и решение на V", "I = V / R" in st and "V" in text(pg, "label[for=in_V]"), st)
    go(pg, base, "pressure")
    check("R9 выбор обозначений запомнен", "A" in text(pg, "label[for=in_A]"), text(pg, "label[for=in_A]"))
    pg.locator('[data-notation="ege"]').first.click()
    check("R9 ЕГЭ: площадь S, давление p", "S" in text(pg, "label[for=in_A]") and "p" in text(pg, "label[for=in_P]"), text(pg, "label"))
    for cid, key, unit in (("density", "rho", "г/см³"), ("kinetic-energy", "v", "км/ч"), ("thin-lens", "d0", "см")):
        go(pg, base, cid)
        opts = pg.locator(f"#in_{key}__u option").all_inner_texts()
        check(f"R9 {cid}: есть {unit}", unit in opts, opts)
    lbl = text(pg, "label")
    check("R9 линза ЕГЭ: d, f, F", all(re.search(rf"(?<![A-Za-z]){s}(?![A-Za-z₀ᵢ])", lbl) for s in "dfF"), lbl)
    go(pg, base, "linear-equation")
    put(pg, "a", "3/4"); put(pg, "b", "-2·10³")
    pg.wait_for_timeout(200)
    check("R9 ввод 3/4 и 2·10³", re.search(r"2 ?666,6", text(pg, ".result")), text(pg, ".result"))
    put(pg, "a", "abc")
    pg.wait_for_timeout(200)
    check("R9 ошибка у поля, ответа нет", pg.locator("#in_a[aria-describedby]").count() == 1 and not pg.locator(".res-val").count())
    put(pg, "a", "2"); pg.locator('[data-sign="a"]').click()
    check("R9 кнопка ±", re.match(r"^[-−]2$", pg.input_value("#in_a")), pg.input_value("#in_a"))


def reference(pg, base):
    tasks = set()
    for cid, vals in REF.items():
        go(pg, base, cid)
        for k, v in vals:
            put(pg, k, v)
        pg.wait_for_selector('[data-ref="graph"] svg', timeout=15000)
        pg.wait_for_timeout(300)
        blocks = [pg.locator(f'[data-ref="{b}"]').count() for b in ("graph", "mistake", "task")]
        check(f"R10 {cid}: 5 блоков", blocks == [1, 1, 1] and pg.locator(".steps-body").count() == 1 and pg.locator("#in_" + vals[0][0]).count() == 1, blocks)
        svg = pg.locator('[data-ref="graph"]').inner_html()
        check(f"R10 {cid}: чистый график и ошибка", not re.search("NaN|undefined|Infinity", svg + text(pg, '[data-ref="mistake"]')), svg[:200])
        put(pg, *CHANGE[cid])
        pg.wait_for_timeout(500)
        check(f"R10 {cid}: график меняется с вводом", pg.locator('[data-ref="graph"]').inner_html() != svg)
        tasks.add(text(pg, '[data-ref="task"]'))
        wide = pg.evaluate("document.documentElement.scrollWidth - innerWidth")
        check(f"R10 {cid}: нет горизонтальной прокрутки", wide <= 1, wide)
    check("R10 задача своя на каждой странице", len(tasks) == 10, len(tasks))
    go(pg, base, "kinematics")
    box = pg.locator('[data-ref="task"]')
    box.locator("input").fill("518")
    box.locator("button", has_text="Проверить").click()
    pg.wait_for_timeout(200)
    check("R10 518 м → подсказка про км/ч", "км/ч" in text(pg, '[data-ref="task"]').split("Проверить")[-1], text(pg, '[data-ref="task"]'))
    box.locator("input").fill("214,7")
    box.locator("button", has_text="Проверить").click()
    pg.wait_for_timeout(200)
    check("R10 214,7 м → верно", re.search("Верно", text(pg, '[data-ref="task"]')), text(pg, '[data-ref="task"]'))


def main():
    srv, base = None, sys.argv[1].rstrip("/") if len(sys.argv) > 1 else None
    if not base:
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{srv.server_port}"
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(user_agent=UA, viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        if srv:
            ctx.route(lambda u: not u.startswith(base), lambda r: r.abort())
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        for part in (units, reference):
            try:
                part(pg, base)
            except Exception as e:  # noqa: BLE001 — падение сценария есть FAIL, а не обрыв смоука
                check(f"{part.__name__}: сценарий дошёл до конца", False, e)
        check("нет ошибок JS", not errors, errors[:3])
        b.close()
    print("smoke:", f"FAIL {len(fails)}" if fails else "OK")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
