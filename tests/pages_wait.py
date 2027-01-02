#!/usr/bin/env python3
"""Ждёт, пока GitHub Pages опубликует нужный коммит; сорванную сборку перезапрашивает.

31.12.2026 смоук покраснел без дефекта в коде: обе сборки Pages отменились, не дождавшись
раннера (инцидент GitHub Actions). Смоук имеет смысл только после built нужного коммита.
Запуск: pages_wait.py <sha> [--timeout 3600] [--repo owner/name]
Код: 0 — опубликован; 75 — не дождались сборки (сбой GitHub, а не кода); 2 — gh-pages ушла на другой коммит.
"""
import argparse
import json
import subprocess
import sys
import time

REPO = "namebogsecret/calculate-everything"


def gh(*args):
    p = subprocess.run(["gh", "api", *args], capture_output=True, text=True, timeout=60, check=False)
    if p.returncode:
        raise OSError(p.stderr.strip()[:200])
    return json.loads(p.stdout)


def wait(sha, builds, head, rebuild, timeout=3600, pause=15, retry_gap=60,
         clock=time.monotonic, sleep=time.sleep, log=print):
    """builds() -> сборки от новой к старой; head() -> sha gh-pages; rebuild() — запросить сборку."""
    end, last_retry, seen = clock() + timeout, None, None
    while clock() < end:
        try:
            mine = [b for b in builds() if b["commit"] == sha]
            if any(b["status"] == "built" for b in mine):
                log(f"Pages: {sha[:7]} опубликован")
                return 0
            if head() != sha:
                log(f"Pages: gh-pages уже не на {sha[:7]}")
                return 2
            status = mine[0]["status"] if mine else "нет сборки"
            if status != seen:
                log(f"Pages: {sha[:7]} — {status}")
                seen = status
            now = clock()
            if status == "errored" and (last_retry is None or now - last_retry >= retry_gap):
                last_retry = now
                log("Pages: сборка сорвана, запрашиваю новую")
                rebuild()
        except (OSError, ValueError, subprocess.TimeoutExpired) as e:
            log(f"Pages: API не ответил: {e}")
        sleep(pause)
    log(f"Pages: за {timeout} с сборка {sha[:7]} не опубликована — сбой GitHub, не кода")
    return 75


def main():
    a = argparse.ArgumentParser()
    a.add_argument("sha")
    a.add_argument("--timeout", type=int, default=3600)
    a.add_argument("--repo", default=REPO)
    a = a.parse_args()
    base = f"repos/{a.repo}"
    return wait(a.sha, lambda: gh(f"{base}/pages/builds?per_page=10"),
                lambda: gh(f"{base}/git/ref/heads/gh-pages")["object"]["sha"],
                lambda: gh("-X", "POST", f"{base}/pages/builds"), a.timeout,
                log=lambda m: print(m, flush=True))


if __name__ == "__main__":
    sys.exit(main())
