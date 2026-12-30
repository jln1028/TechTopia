"""Extract student-facing Python from JavaScript template literals in the
Lesson 4 and Lesson 5 pages (standard library only, Python 3.9+).

    extract_snippets(path) -> [(label, python_source), ...]

Both pages hold lessons in ``const LESSONS = [ {id, title, intro, examples:[
{ name:'...', code:`...` }, ...], ideas:[...]}, ... ]``.  The only field that
holds Python is ``examples[].code``; it is passed unchanged (no HTML-entity
decoding) to ``editor.value`` and then to ``pyodide.runPythonAsync``, so only
JavaScript template-literal escapes are decoded here.  ``intro``/``ideas`` are
HTML (innerHTML) and are ignored.

The page runtime shims (``const TURTLE_SRC``/``SETUP_SRC``/``SENSE_HAT_SRC``)
are also Python in template literals, but are not lesson content; they are
returned only when ``include_shims=True``.

A template containing an unescaped ``${`` inside a code string raises
ValueError (the browser would interpolate it).
"""
import pathlib
import re

_HERE = pathlib.Path(__file__).resolve().parent
_DIR = _HERE / "TechTopia_Industry_Challenge_Intro_Lessons_SenseHat"
PAGES = [
    _DIR / "4-intro-to-python.html",
    _DIR / "5-sense-hat-interactive-lab.html",
]

_SIMPLE = {"n": "\n", "t": "\t", "r": "\r", "b": "\b", "f": "\f", "v": "\v"}


def _scan_string(s, i, quote):
    """s[i] is the opening quote. Return index after the closing quote."""
    i += 1
    while s[i] != quote:
        i += 2 if s[i] == "\\" else 1
    return i + 1


def _skip_braced(s, i):
    """s[i] is just after '{'. Return index after the matching '}' (JS expr)."""
    depth = 1
    while depth:
        c = s[i]
        if c in "'\"":
            i = _scan_string(s, i, c)
            continue
        if c == "`":
            i = _scan_template(s, i)[1]
            continue
        if s.startswith("//", i):
            i = s.index("\n", i)
            continue
        if s.startswith("/*", i):
            i = s.index("*/", i) + 2
            continue
        depth += (c == "{") - (c == "}")
        i += 1
    return i


def _scan_template(s, i):
    """s[i] is the opening backtick. Return (cooked_text, end_index, has_interp)."""
    i += 1
    out = []
    interp = False
    while True:
        c = s[i]
        if c == "`":
            return "".join(out), i + 1, interp
        if c == "$" and s[i + 1] == "{":
            interp = True
            i = _skip_braced(s, i + 2)
            continue
        if c == "\\":
            d = s[i + 1]
            if d in _SIMPLE:
                out.append(_SIMPLE[d]); i += 2
            elif d == "0" and not s[i + 2:i + 3].isdigit():
                out.append("\0"); i += 2
            elif d == "x":
                out.append(chr(int(s[i + 2:i + 4], 16))); i += 4
            elif d == "u":
                if s[i + 2] == "{":
                    j = s.index("}", i)
                    out.append(chr(int(s[i + 3:j], 16))); i = j + 1
                else:
                    out.append(chr(int(s[i + 2:i + 6], 16))); i += 6
            elif d == "\r":  # line continuation
                i += 3 if s[i + 2] == "\n" else 2
            elif d == "\n":
                i += 2
            else:  # \\ \` \$ \' \" and any other escaped char -> itself
                out.append(d); i += 2
        elif c == "\r":  # JS normalises CRLF / CR to LF in templates
            out.append("\n"); i += 2 if s[i + 1] == "\n" else 1
        else:
            out.append(c); i += 1


def _decode_js_string(raw):
    """Decode a quoted JS string literal's body ('...' or "...")."""
    return _scan_template("`" + raw.replace("`", "\\`") + "`", 0)[0]


def _lessons_array_span(s):
    m = re.search(r"\bconst\s+LESSONS\s*=\s*\[", s)
    if not m:
        raise ValueError("const LESSONS = [ not found")
    return m.end()  # index just after '['


_NAME_RE = re.compile(r"""name\s*:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\s*,\s*code\s*:\s*$""", re.S)
_KEY_RE = re.compile(r"(\w+)\s*:\s*$")


def _lesson_snippets(s, fname):
    """Walk the LESSONS array; yield (label, source) for every template that is
    the value of a `code:` key (examples[].code)."""
    i = _lessons_array_span(s)
    depth = 1          # inside LESSONS [
    lesson = -1        # index of current top-level lesson object
    results = []
    while depth:
        c = s[i]
        if c in "'\"":
            i = _scan_string(s, i, c)
        elif c == "`":
            text, end, interp = _scan_template(s, i)
            before = s[max(0, i - 300):i]
            km = _KEY_RE.search(before)
            if km and km.group(1) == "code":
                nm = _NAME_RE.search(before)
                name = _decode_js_string(nm.group(1) if nm.group(1) is not None else nm.group(2)) if nm else "?"
                if interp:
                    raise ValueError(f"{fname} lesson {lesson} {name!r}: ${{...}} interpolation in code")
                results.append((lesson, name, text if text.endswith("\n") else text + "\n"))
            i = end
        elif s.startswith("//", i):
            i = s.index("\n", i)
        elif s.startswith("/*", i):
            i = s.index("*/", i) + 2
        else:
            if c in "[{":
                depth += 1
                if c == "{" and depth == 2:
                    lesson += 1
            elif c in "]}":
                depth -= 1
            i += 1
    labels = []
    seen = {}
    for lesson_no, name, src in results:
        label = f'{fname} lesson {lesson_no} "{name}"'
        seen[label] = seen.get(label, 0) + 1
        if seen[label] > 1:
            label += f" #{seen[label]}"
        labels.append((label, src))
    return labels


def _shim_snippets(s, fname):
    out = []
    for m in re.finditer(r"\bconst\s+(\w+_SRC)\s*=\s*`", s):
        text, _end, interp = _scan_template(s, m.end() - 1)
        if interp:
            raise ValueError(f"{fname} {m.group(1)}: ${{...}} interpolation")
        out.append((f"{fname} [runtime shim] {m.group(1)}", text if text.endswith("\n") else text + "\n"))
    return out


def extract_snippets(path, include_shims=False):
    """Return [(label, python_source)] for the lesson code in one page."""
    path = pathlib.Path(path)
    s = path.read_text(encoding="utf-8")
    snippets = _lesson_snippets(s, path.name)
    if include_shims:
        snippets += _shim_snippets(s, path.name)
    return snippets
