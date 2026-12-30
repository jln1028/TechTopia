"""Execute the Python snippets from the lesson and guide HTML against fakes.

Used by run_tests.py (WP 1.2). Each snippet runs in a fresh namespace with
fakes/pitop.py and fakes/sense_hat.py on sys.path. Standard library only.

How endless loops are handled, mirroring what the lesson pages do in the
browser: a tick is added at the top of every ``while`` body (like the pages'
``await __yield__()``) and ``time.sleep`` is replaced by the same tick. After
MAX_TICKS ticks the run is stopped with LoopEnded, which counts as success.
Any other exception (NameError, AttributeError, TypeError ...) is a failure.

Lesson 4 snippets use ``input()`` and ``turtle``: input returns "5" and turtle
is a MagicMock, so only the Python around them is checked.
"""
import contextlib
import io
import re
import sys
import time
from pathlib import Path
from unittest import mock

FAKES = Path(__file__).resolve().parent / 'fakes'
MAX_TICKS = 40

# Pages whose snippets are fragments by design: the Hub's one-to-three-line
# hints use names (led, level, p ...) defined in the surrounding activity text,
# so they cannot run alone. They are still checked by ast.parse in run_tests.py.
# Checks for fragments in context belong to WP 1.3.
FRAGMENT_PAGES = ('TechTopia_Physical_Computing_Hub.html',)


class LoopEnded(BaseException):
    """Raised after MAX_TICKS ticks to stop a ``while True`` loop."""


def add_ticks(source):
    """Put a ``__tick__()`` call at the top of every while body."""
    return re.sub(r'(while\s+[^\n:]*:[ \t]*\n)([ \t]+)',
                  lambda m: m.group(1) + m.group(2) + '__tick__()\n' + m.group(2),
                  source)


def run_snippet(label, source):
    """Run one snippet. Return None if it ran (or looped until stopped)."""
    ticks = [0]

    def tick(*_args, **_kwargs):
        ticks[0] += 1
        if ticks[0] > MAX_TICKS:
            raise LoopEnded()

    namespace = {'__name__': '__snippet__', '__tick__': tick}
    code = compile(add_ticks(source), label, 'exec')
    with mock.patch.object(time, 'sleep', tick), \
            mock.patch.dict(sys.modules, {'turtle': mock.MagicMock()}), \
            mock.patch('builtins.input', lambda *_a: '5'), \
            contextlib.redirect_stdout(io.StringIO()):
        sys.path.insert(0, str(FAKES))
        try:
            exec(code, namespace)
        except LoopEnded:
            pass
        finally:
            sys.path.remove(str(FAKES))
            for name in ('pitop', 'sense_hat'):
                sys.modules.pop(name, None)
    return None


def run_all(extractors):
    """Run every snippet from every page.

    Return (run, skipped, failure messages). Fragment pages are skipped.
    """
    total = 0
    skipped = 0
    problems = []
    for module in extractors:
        for page in module.PAGES:
            snippets = module.extract_snippets(page)
            if page.name in FRAGMENT_PAGES:
                skipped += len(snippets)
                continue
            for label, source in snippets:
                total += 1
                try:
                    run_snippet(label, source)
                except Exception as err:  # noqa: BLE001 - report any failure
                    problems.append(f'{label}: {type(err).__name__}: {err}')
    return total, skipped, problems
