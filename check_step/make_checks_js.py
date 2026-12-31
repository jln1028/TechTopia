#!/usr/bin/env python3
"""Regenerate the PY_SOURCE block of step-checks.js from check_step.py.

Usage: python3 check_step/make_checks_js.py

Only the text between the BEGIN/END CHECK_STEP_PY markers is replaced. The
hand-written wrapper around it is kept. If step-checks.js does not exist yet,
it is created from the wrapper in this file.
"""
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
PY_FILE = HERE / "check_step.py"
JS_FILE = (HERE.parent / "TechTopia_Industry_Challenge_Intro_Lessons_SenseHat"
           / "assets" / "step-checks.js")
BEGIN = "/* BEGIN CHECK_STEP_PY */"
END = "/* END CHECK_STEP_PY */"

BACKSLASH = chr(92)
BACKTICK = chr(96)

WRAPPER = r"""/* step-checks.js: "Check my code" for the lesson pages.
   The Python checker lives in check_step/check_step.py (single source of truth).
   Everything between the BEGIN/END markers is generated: run
   python3 check_step/make_checks_js.py to refresh it. Edit only outside the markers.
   No modules, no fetch(), so it works from https:// and from file://. */
(function (root) {
  'use strict';

__REGION__

  let checkerNs = null;

  function failure(err) {
    return {
      ok: false,
      results: [{
        name: 'Checker',
        ok: false,
        message: 'The checker could not run. Try again, or use check_step.py in Mu.',
        detail: String(err)
      }]
    };
  }

  // Resolves with {ok, results:[{name, ok, message, detail?}]}. Never rejects.
  function run(pyodide, stepId, source) {
    return new Promise(function (resolve) {
      try {
        if (!checkerNs) {
          const ns = pyodide.globals.get('dict')();
          ns.set('__name__', 'check_step');
          pyodide.runPython(PY_SOURCE, { globals: ns });
          checkerNs = ns;
        }
        const json = checkerNs.get('run_checks_json')(stepId, source);
        resolve(JSON.parse(json));
      } catch (err) {
        resolve(failure(err));
      }
    });
  }

  const api = { run: run, PY_SOURCE: PY_SOURCE };

  root.TechTopiaChecks = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
"""


def escape_for_template(text):
    """Escape text for a JavaScript template literal."""
    text = text.replace(BACKSLASH, BACKSLASH * 2)
    text = text.replace(BACKTICK, BACKSLASH + BACKTICK)
    return text.replace("${", BACKSLASH + "${")


def render_region(py_text):
    """The text that sits between the BEGIN and END markers."""
    return ("\n  const PY_SOURCE = " + BACKTICK + escape_for_template(py_text)
            + BACKTICK + ";\n  ")


def build(js_text, py_text):
    """Return js_text with the marked region replaced by py_text."""
    start = js_text.index(BEGIN) + len(BEGIN)
    stop = js_text.index(END)
    return js_text[:start] + render_region(py_text) + js_text[stop:]


def main():
    py_text = PY_FILE.read_text(encoding="utf-8")
    if JS_FILE.exists():
        js_text = JS_FILE.read_text(encoding="utf-8")
    else:
        js_text = WRAPPER.replace("__REGION__", "  " + BEGIN + END)
    JS_FILE.write_text(build(js_text, py_text), encoding="utf-8")
    print("Wrote " + str(JS_FILE))
    return 0


if __name__ == "__main__":
    sys.exit(main())
