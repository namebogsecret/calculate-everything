"""Регресс 31.12.2026: сборка Pages отменена без раннера → смоук сравнивал прод со старой версией."""
import unittest

from pages_wait import wait

SHA, OLD = "00d7515", "429776e"


class Fake:
    def __init__(self, frames, head=SHA):
        self.frames, self._head, self.t, self.rebuilds = list(frames), head, 0, 0

    def builds(self):
        f = self.frames.pop(0) if len(self.frames) > 1 else self.frames[0]
        if isinstance(f, Exception):
            raise f
        return [{"commit": c, "status": s} for c, s in f]

    def run(self, timeout=3600):
        def rebuild(): self.rebuilds += 1
        def sleep(s): self.t += s
        return wait(SHA, self.builds, lambda: self._head, rebuild, timeout,
                    clock=lambda: self.t, sleep=sleep, log=lambda m: None)


class PagesWait(unittest.TestCase):
    old = (OLD, "built")

    def test_cancelled_build_is_requested_again(self):
        f = Fake([[(SHA, "building"), self.old], [(SHA, "errored"), self.old],
                  [(SHA, "building"), (SHA, "errored"), self.old], [(SHA, "built"), (SHA, "errored"), self.old]])
        self.assertEqual((f.run(), f.rebuilds), (0, 1))

    def test_old_built_commit_is_not_ours(self):
        f = Fake([[self.old]])
        self.assertEqual((f.run(300), f.rebuilds), (75, 0))

    def test_github_outage_is_75_not_smoke_failure(self):
        f = Fake([[(SHA, "errored"), self.old]])
        self.assertEqual(f.run(200), 75)
        self.assertLessEqual(f.rebuilds, 4)

    def test_branch_moved(self):
        self.assertEqual(Fake([[self.old]], head="fffffff").run(), 2)

    def test_api_hiccup_is_survived(self):
        self.assertEqual(Fake([OSError("502"), [(SHA, "built")]]).run(), 0)


if __name__ == "__main__":
    unittest.main()
