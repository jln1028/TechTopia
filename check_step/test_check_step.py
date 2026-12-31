"""Tests for check_step.py (run from the check_step folder)."""
import pathlib
import re
import subprocess
import sys
import tempfile
import time
import unittest

import check_step

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT))
import html_snippets_js  # noqa: E402

JS_FILE = (ROOT / "TechTopia_Industry_Challenge_Intro_Lessons_SenseHat"
           / "assets" / "step-checks.js")
PAGE = (ROOT / "TechTopia_Industry_Challenge_Intro_Lessons_SenseHat"
        / "4-intro-to-python.html")

GOOD = '''print("STATION MONITOR v0.1")
station_name = "Alpha"
crew = 4
temperature = 21.5
is_online = True
print(station_name)
print(crew)
print(temperature)
print(is_online)
'''

NAMES = [
    "No blanks left", "File runs", "Banner", "station_name is text",
    "crew is a whole number", "temperature has a decimal point",
    "is_online is True or False", "It prints them",
]


def run(source):
    return check_step.run_checks("variables", source)


def failed(report):
    return [r["name"] for r in report["results"] if not r["ok"]]


class VariablesChecks(unittest.TestCase):
    def test_good_file_passes(self):
        report = run(GOOD)
        self.assertTrue(report["ok"], report)
        self.assertEqual([r["name"] for r in report["results"]], NAMES)
        self.assertTrue(all(r["ok"] for r in report["results"]))

    def test_own_values_pass(self):
        src = GOOD.replace('"Alpha"', '"Zed"').replace("= 4", "= 7") \
                  .replace("21.5", "19.0").replace("True", "False")
        self.assertTrue(run(src)["ok"])

    def test_json_round_trip(self):
        import json
        self.assertEqual(json.loads(check_step.run_checks_json("variables", GOOD)),
                         run(GOOD))

    def test_blank_in_comment_is_ignored(self):
        self.assertTrue(run("# fill in each ___ blank" + chr(10) + GOOD)["ok"])

    def test_blank_left_in(self):
        report = run(GOOD.replace('"Alpha"', "___"))
        self.assertFalse(report["ok"])
        self.assertIn("No blanks left", failed(report))
        self.assertIn("File runs", failed(report))
        first = report["results"][0]
        self.assertIn("still a ___ blank", first["message"])
        self.assertEqual(report["results"][1]["message"],
                         "Fix the error above first.")

    def test_name_error(self):
        report = run(GOOD.replace("crew = 4\n", ""))
        self.assertIn("File runs", failed(report))
        runs = report["results"][1]
        self.assertEqual(runs["detail"], "NameError: name 'crew' is not defined")
        self.assertIn("line number", runs["message"])
        self.assertEqual(report["results"][2]["message"],
                         "Fix the error above first.")

    def test_syntax_error(self):
        report = run(GOOD.replace("crew = 4", "crew = = 4"))
        runs = report["results"][1]
        self.assertFalse(runs["ok"])
        self.assertTrue(runs["detail"].startswith("SyntaxError: "))
        self.assertRegex(runs["detail"], r"\(line 3\)$")

    def test_banner_missing(self):
        report = run(GOOD.replace('print("STATION MONITOR v0.1")\n', ""))
        self.assertEqual(failed(report), ["Banner", "It prints them"])

    def test_station_name_not_text(self):
        report = run(GOOD.replace('"Alpha"', "5"))
        self.assertIn("station_name is text", failed(report))

    def test_station_name_empty(self):
        report = run(GOOD.replace('"Alpha"', '""'))
        self.assertIn("station_name is text", failed(report))

    def test_crew_text(self):
        report = run(GOOD.replace("crew = 4", 'crew = "4"'))
        self.assertIn("crew is a whole number", failed(report))

    def test_crew_bool(self):
        report = run(GOOD.replace("crew = 4", "crew = True"))
        self.assertIn("crew is a whole number", failed(report))

    def test_temperature_int(self):
        report = run(GOOD.replace("21.5", "21"))
        self.assertEqual(failed(report), ["temperature has a decimal point"])
        msg = report["results"][5]["message"]
        self.assertIn("Add a decimal point, for example 21.0.", msg)

    def test_is_online_text(self):
        report = run(GOOD.replace("is_online = True", 'is_online = "True"'))
        self.assertIn("is_online is True or False", failed(report))
        msg = [r for r in report["results"]
               if r["name"] == "is_online is True or False"][0]["message"]
        self.assertIn("Remove the quotes and use a capital letter: True or False.",
                      msg)

    def test_wrong_print_order(self):
        src = GOOD.replace("print(crew)\nprint(temperature)",
                           "print(temperature)\nprint(crew)")
        self.assertEqual(failed(run(src)), ["It prints them"])

    def test_missing_print(self):
        src = GOOD.replace("print(is_online)\n", "")
        self.assertEqual(failed(run(src)), ["It prints them"])

    def test_infinite_loop_is_stopped(self):
        start = time.time()
        report = run("while True:\n    pass\n")
        self.assertLess(time.time() - start, 8)
        self.assertFalse(report["ok"])
        self.assertEqual(report["results"][1]["name"], "File runs")
        self.assertFalse(report["results"][1]["ok"])
        self.assertIn("RuntimeError", report["results"][1]["detail"])

    def test_trace_function_restored(self):
        before = sys.gettrace()
        run("while True: pass\n")
        self.assertIs(sys.gettrace(), before)

    def test_input_gives_friendly_error(self):
        report = run('name = input("Name? ")\n')
        runs = report["results"][1]
        self.assertFalse(runs["ok"])
        self.assertIn("input()", runs["detail"])

    def test_unknown_step(self):
        report = check_step.run_checks("nope", GOOD)
        self.assertFalse(report["ok"])
        self.assertEqual(len(report["results"]), 1)
        self.assertIn("no checks", report["results"][0]["message"])

    def test_checks_registry(self):
        self.assertIn("variables", check_step.CHECKS)
        self.assertEqual(check_step.VERSION_TO_STEP, {"02": "variables"})


class EmbeddingSafety(unittest.TestCase):
    def test_no_backslash_backtick_or_template_interpolation(self):
        text = (HERE / "check_step.py").read_text(encoding="utf-8")
        self.assertNotIn(chr(92), text, "check_step.py must not contain a backslash")
        self.assertNotIn(chr(96), text, "check_step.py must not contain a backtick")
        self.assertNotIn("$" + "{", text, "check_step.py must not contain dollar-brace")


class JsSync(unittest.TestCase):
    def test_js_matches_python(self):
        js = JS_FILE.read_text(encoding="utf-8")
        begin, end = "/* BEGIN CHECK_STEP_PY */", "/* END CHECK_STEP_PY */"
        self.assertIn(begin, js)
        self.assertIn(end, js)
        region = js[js.index(begin) + len(begin):js.index(end)]
        m = re.search(r"const PY_SOURCE = " + chr(96), region)
        self.assertIsNotNone(m)
        text, stop, _ = html_snippets_js._scan_template(region, m.end() - 1)
        py = (HERE / "check_step.py").read_text(encoding="utf-8")
        self.assertEqual(
            text, py,
            "step-checks.js is out of date. Run: python3 check_step/make_checks_js.py")
        # The generator's escaping is the identity for this file.
        sys.path.insert(0, str(HERE))
        import make_checks_js
        self.assertEqual(region, make_checks_js.render_region(py),
                         "step-checks.js is out of date. "
                         "Run: python3 check_step/make_checks_js.py")


def page_starter():
    html = PAGE.read_text(encoding="utf-8")
    m = re.search(r"starter:\s*" + chr(96), html)
    assert m, "starter: template literal not found in 4-intro-to-python.html"
    return html_snippets_js._scan_template(html, m.end() - 1)[0]


class LessonPage(unittest.TestCase):
    def test_unmodified_starter_fails_blank_check(self):
        report = run(page_starter())
        self.assertFalse(report["ok"])
        self.assertEqual(report["results"][0]["name"], "No blanks left")
        self.assertFalse(report["results"][0]["ok"])

    def test_filled_starter_passes(self):
        starter = page_starter()
        # Replace the four blanks that are in code, in order. (A comment at
        # the top also mentions ___; the checker ignores comments.)
        lines = starter.splitlines()
        values = iter(('"Alpha"', "4", "21.5", "True"))
        for i, line in enumerate(lines):
            if "___" in line.split("#")[0]:
                lines[i] = line.replace("___", next(values), 1)
        self.assertEqual(list(values), [])
        starter = chr(10).join(lines) + chr(10)
        report = run(starter)
        self.assertTrue(report["ok"], report)


class CommandLine(unittest.TestCase):
    def _run_in(self, source, *extra):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = pathlib.Path(tmp)
            (tmp / "check_step.py").write_text(
                (HERE / "check_step.py").read_text(encoding="utf-8"),
                encoding="utf-8")
            if source is not None:
                (tmp / "station_monitor_v02.py").write_text(source, encoding="utf-8")
            return subprocess.run(
                [sys.executable, "check_step.py", *extra], cwd=tmp,
                capture_output=True, text=True, timeout=60)

    def test_good_file(self):
        proc = self._run_in(GOOD)
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        self.assertIn("All 8 checks passed", proc.stdout)
        self.assertIn("OK", proc.stdout)

    def test_bad_file(self):
        proc = self._run_in(GOOD.replace("crew = 4", 'crew = "4"'))
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("FIX", proc.stdout)

    def test_no_file(self):
        proc = self._run_in(None)
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("station_monitor_v02.py", proc.stdout)

    def test_highest_version_is_used(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = pathlib.Path(tmp)
            (tmp / "check_step.py").write_text(
                (HERE / "check_step.py").read_text(encoding="utf-8"),
                encoding="utf-8")
            (tmp / "station_monitor_v02.py").write_text(GOOD, encoding="utf-8")
            (tmp / "station_monitor_v03.py").write_text(GOOD, encoding="utf-8")
            proc = subprocess.run([sys.executable, "check_step.py"], cwd=tmp,
                                  capture_output=True, text=True, timeout=60)
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("station_monitor_v03.py", proc.stdout)


if __name__ == "__main__":
    unittest.main()
