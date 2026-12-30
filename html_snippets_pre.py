"""Extract Python snippets from <pre><code>...</code></pre> blocks in the
Showcase Team Guides and the Physical Computing Hub page.

Selection rule (decided by inspecting every <pre><code> block in PAGES):
every static <pre><code> block in these pages is Python (no shell commands,
expected output or file trees are present), so every block is returned EXCEPT
a block whose text contains a JavaScript template placeholder ``${...}``.
The only such block is in the Hub's inline <script> (a template literal,
``${escapeHtml(a.code)}``), which is JS source, not a Python snippet.

Source text is html.unescape()d. Indentation is preserved as written (the
first line of each block starts at column 0 in the HTML, so no dedent is
needed) and every snippet ends with a single trailing newline.

Labels: '<file> stepN' for blocks inside <div id="stepN" class="step-body">,
'<file> Finished Working Code' for the final-code card, and
'<file> snippet #N' (1-based, document order among returned blocks) for Hub.
"""
import html
import re
from pathlib import Path

_ROOT = Path(__file__).resolve().parent / "TechTopia_Industry_Challenge_Physical_Computing_Materials"
_TEAMS = _ROOT / "03_Showcase_Team_Guides"
PAGES = [
    _TEAMS / "Team_1_Smart_Security_System.html",
    _TEAMS / "Team_2_Reaction_Challenge.html",
    _TEAMS / "Team_3_Smart_Crosswalk.html",
    _ROOT / "01_Curriculum_Websites" / "TechTopia_Physical_Computing_Hub.html",
]

_PRE = re.compile(r"<pre><code>(.*?)</code></pre>", re.DOTALL)
_STEP = re.compile(r'<div id="(step\d+)" class="step-body">')
_FINAL = re.compile(r"<h2>Finished Working Code</h2>")


def extract_snippets(path):
    path = Path(path)
    text = path.read_text(encoding="utf-8")
    results = []
    n = 0
    for m in _PRE.finditer(text):
        raw = m.group(1)
        if "${" in raw:  # JS template literal, not Python
            continue
        n += 1
        before = text[: m.start()]
        step = None
        for step in _STEP.finditer(before):
            pass
        final = None
        for final in _FINAL.finditer(before):
            pass
        if final is not None and (step is None or final.start() > step.start()):
            label = "%s Finished Working Code" % path.name
        elif step is not None:
            label = "%s %s" % (path.name, step.group(1))
        else:
            label = "%s snippet #%d" % (path.name, n)
        src = html.unescape(raw).rstrip("\n") + "\n"
        results.append((label, src))
    return results
