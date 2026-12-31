/* step-checks.js: "Check my code" for the lesson pages.
   The Python checker lives in check_step/check_step.py (single source of truth).
   Everything between the BEGIN/END markers is generated: run
   python3 check_step/make_checks_js.py to refresh it. Edit only outside the markers.
   No modules, no fetch(), so it works from https:// and from file://. */
(function (root) {
  'use strict';

  /* BEGIN CHECK_STEP_PY */
  const PY_SOURCE = `"""Check my code: friendly checks for the Station Monitor steps.

One self-contained file, standard library only (Python 3.9 and newer).
It runs in two places:

* in the browser, inside Pyodide: the lesson page calls run_checks_json()
* in Mu on a Raspberry Pi: run this file with no arguments and it checks
  the newest station_monitor_vNN.py saved in the same folder.

NOTE for developers: this whole file is copied into a JavaScript template
literal by make_checks_js.py, so it must never contain a backslash, a
backtick character or a dollar followed by an open brace.
"""
import contextlib
import io
import json
import os
import sys

MAX_LINES = 200000  # about this many line events means an endless loop
SEP = chr(10)
FIX_FIRST = "Fix the error above first."

# Which station_monitor_v<NN>.py file belongs to which step.
VERSION_TO_STEP = {"02": "variables"}

_MISSING = object()


def _result(name, ok, message, detail=None):
    item = {"name": name, "ok": bool(ok), "message": message}
    if detail:
        item["detail"] = detail
    return item


def _error_detail(err):
    """Last line of the error, like: NameError: name 'x' is not defined."""
    if isinstance(err, SyntaxError):
        text = "%s: %s" % (type(err).__name__, err.msg)
        if err.lineno:
            text += " (line %s)" % err.lineno
        return text
    text = str(err)
    if text:
        return "%s: %s" % (type(err).__name__, text)
    return type(err).__name__


def _fake_input(*args, **kwargs):
    raise RuntimeError(
        "This step does not use input(). Delete the line that calls input().")


def _run_student(source):
    """Run the student's source. Return (ns, lines, error_detail)."""
    ns = {"__name__": "__student__", "input": _fake_input}
    counter = [0]

    def tracer(frame, event, arg):
        counter[0] += 1
        if counter[0] > MAX_LINES:
            counter[0] = 0
            raise RuntimeError(
                "Your file ran for too long. Check for a loop that never ends.")
        return tracer

    out = io.StringIO()
    old_trace = sys.gettrace()
    try:
        code = compile(source, "my_file.py", "exec")
        sys.settrace(tracer)
        try:
            with contextlib.redirect_stdout(out):
                exec(code, ns)
        finally:
            sys.settrace(old_trace)
    except SyntaxError as err:
        return ns, out.getvalue().splitlines(), _error_detail(err)
    except (Exception, SystemExit) as err:
        return ns, out.getvalue().splitlines(), _error_detail(err)
    return ns, out.getvalue().splitlines(), None


def _check_variables(source):
    results = []

    # 1. No blanks left (before trying to run). Comments are ignored, because
    # the starter file has a comment that mentions the ___ blanks.
    code_only = SEP.join(line.split("#")[0] for line in source.splitlines())
    if "___" in code_only:
        results.append(_result(
            "No blanks left", False,
            "There is still a ___ blank in your file. "
            "Replace every ___ with a value."))
        blanks_ok = False
    else:
        results.append(_result("No blanks left", True,
                               "Good: no blanks left."))
        blanks_ok = True

    # 2. File runs.
    ns, lines, error = {}, [], None
    if not blanks_ok:
        results.append(_result("File runs", False, FIX_FIRST))
        ran = False
    else:
        ns, lines, error = _run_student(source)
        if error:
            results.append(_result(
                "File runs", False,
                "Your file stopped with an error. Read the error message, "
                "it tells you the line number.", error))
            ran = False
        else:
            results.append(_result("File runs", True,
                                   "Good: your file runs with no errors."))
            ran = True

    def need_run(name, build):
        if not ran:
            results.append(_result(name, False, FIX_FIRST))
        else:
            ok, message = build()
            results.append(_result(name, ok, message))

    # 3. Banner.
    def banner():
        if lines and lines[0].startswith("STATION MONITOR"):
            return True, "Good: the banner prints first."
        return False, ("The first thing printed should be the banner: "
                       "print(" + chr(34) + "STATION MONITOR v0.1" + chr(34)
                       + ") at the top of your file.")
    need_run("Banner", banner)

    # 4. station_name is text.
    def station_name():
        value = ns.get("station_name", _MISSING)
        if value is _MISSING:
            return False, ("I cannot find station_name. "
                           "Write station_name = " + chr(34) + "Alpha"
                           + chr(34) + " in your file.")
        if isinstance(value, str) and value != "":
            return True, "Good: station_name is text."
        if isinstance(value, str):
            return False, "station_name is empty. Put some text between the quotes."
        return False, ("station_name must be text. "
                       "Put it in quotes, like " + chr(34) + "Alpha" + chr(34)
                       + ".")
    need_run("station_name is text", station_name)

    # 5. crew is a whole number.
    def crew():
        value = ns.get("crew", _MISSING)
        if value is _MISSING:
            return False, "I cannot find crew. Write crew = 4 in your file."
        if isinstance(value, bool):
            return False, ("crew must be a whole number like 4. "
                           "True and False are for is_online.")
        if isinstance(value, int):
            return True, "Good: crew is a whole number."
        if isinstance(value, str):
            return False, ("crew is text because of the quotes. "
                           "Remove the quotes to make it a number.")
        return False, ("crew must be a whole number with no dot, "
                       "like 4.")
    need_run("crew is a whole number", crew)

    # 6. temperature has a decimal point.
    def temperature():
        value = ns.get("temperature", _MISSING)
        if value is _MISSING:
            return False, ("I cannot find temperature. "
                           "Write temperature = 21.5 in your file.")
        if isinstance(value, float):
            return True, "Good: temperature has a decimal point."
        if isinstance(value, int) and not isinstance(value, bool):
            return False, ("temperature is a whole number. "
                           "Add a decimal point, for example 21.0.")
        return False, ("temperature must be a number with a decimal point, "
                       "like 21.5.")
    need_run("temperature has a decimal point", temperature)

    # 7. is_online is True or False.
    def is_online():
        value = ns.get("is_online", _MISSING)
        if value is _MISSING:
            return False, ("I cannot find is_online. "
                           "Write is_online = True in your file.")
        if isinstance(value, bool):
            return True, "Good: is_online is True or False."
        if isinstance(value, str):
            return False, ("Remove the quotes and use a capital letter: "
                           "True or False.")
        return False, "is_online must be True or False (capital letter)."
    need_run("is_online is True or False", is_online)

    # 8. It prints them (uses whatever values the student chose).
    def prints_them():
        names = ("station_name", "crew", "temperature", "is_online")
        if any(ns.get(n, _MISSING) is _MISSING for n in names):
            return False, "Create all four variables first."
        expected = [str(ns[n]) for n in names]
        if lines[1:] == expected:
            return True, "Good: it prints all four values in order."
        if len(lines) - 1 < len(expected):
            return False, ("Print all four variables after the banner: "
                           "station_name, crew, temperature, is_online.")
        return False, ("After the banner, print the four variables in this "
                       "order: station_name, crew, temperature, is_online. "
                       "Print each one on its own line, and nothing else.")
    need_run("It prints them", prints_them)

    return results


CHECKS = {"variables": _check_variables}


def run_checks(step_id, source):
    """Run the checks for one step. Returns a JSON-serialisable dict."""
    check = CHECKS.get(step_id)
    if check is None:
        return {"ok": False, "results": [_result(
            "Checks", False,
            "This step has no checks yet (step: %s)." % step_id)]}
    results = check(source)
    return {"ok": all(r["ok"] for r in results), "results": results}


def run_checks_json(step_id, source):
    return json.dumps(run_checks(step_id, source))


# ---------------------------------------------------------------- Mu / CLI

def _here():
    try:
        return os.path.dirname(os.path.abspath(__file__))
    except NameError:
        return os.getcwd()


def _newest_station_file(folder):
    """Return (version, path) of the highest station_monitor_v<NN>.py."""
    best = None
    prefix, suffix = "station_monitor_v", ".py"
    try:
        names = os.listdir(folder)
    except OSError:
        names = []
    for name in names:
        if name.startswith(prefix) and name.endswith(suffix):
            version = name[len(prefix):-len(suffix)]
            if version.isdigit() and (best is None or int(version) > int(best[0])):
                best = (version, os.path.join(folder, name))
    return best


def _print_report(report):
    for item in report["results"]:
        mark = "OK " if item["ok"] else "FIX"
        print("%s  %s - %s" % (mark, item["name"], item["message"]))
        if item.get("detail"):
            print("       " + item["detail"])
    total = len(report["results"])
    passed = sum(1 for r in report["results"] if r["ok"])
    print("")
    if report["ok"]:
        print("All %d checks passed. Well done!" % total)
    else:
        print("%d of %d checks passed. Fix the lines marked FIX and run "
              "this again." % (passed, total))


def main(argv):
    path = argv[1] if len(argv) > 1 else None
    step_id = argv[2] if len(argv) > 2 else None
    if path is None:
        folder = _here()
        found = _newest_station_file(folder)
        if found is None:
            folder = os.getcwd()
            found = _newest_station_file(folder)
        if found is None:
            print("I cannot find your file.")
            print("Save it as station_monitor_v02.py in this folder:")
            print("  " + _here())
            print("Then run check_step.py again.")
            return 1
        version, path = found
        if step_id is None:
            step_id = VERSION_TO_STEP.get(version)
            if step_id is None:
                print("There are no checks yet for station_monitor_v%s.py."
                      % version)
                return 1
    elif step_id is None:
        base = os.path.basename(path)
        version = base[len("station_monitor_v"):-len(".py")]
        step_id = VERSION_TO_STEP.get(version)
        if step_id is None:
            print("I do not know which step %s belongs to." % base)
            print("Give the step name as the second argument.")
            return 1
    try:
        with open(path, encoding="utf-8") as handle:
            source = handle.read()
    except OSError as err:
        print("I could not open %s (%s)." % (path, err))
        return 1
    print("Checking %s" % os.path.basename(path))
    print("")
    report = run_checks(step_id, source)
    _print_report(report)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
`;
  /* END CHECK_STEP_PY */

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
