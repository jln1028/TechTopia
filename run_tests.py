#!/usr/bin/env python3
"""Run the unittest suite of every project folder in this repository.

Each project imports its own modules by bare name, so its tests must run with
that project folder as the working directory. Usage: python3 run_tests.py
"""
import ast
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

import html_snippets_js  # noqa: E402
import html_snippets_pre  # noqa: E402

SNIPPET_EXTRACTORS = (html_snippets_pre, html_snippets_js)


def project_dirs():
    """Return every directory that directly contains a test_*.py file."""
    return sorted({p.parent for p in ROOT.glob('*/test_*.py')})


def check_html_snippets():
    """Run ast.parse on every Python snippet in the lesson and guide HTML.

    Returns the number of snippets that fail to parse. A page that yields no
    snippets also counts as a failure, so a broken extractor cannot pass.
    """
    print('\n=== HTML snippets (ast.parse) ===', flush=True)
    bad = 0
    total = 0
    for module in SNIPPET_EXTRACTORS:
        for page in module.PAGES:
            snippets = module.extract_snippets(page)
            if not snippets:
                print(f'FAIL  {page.name}: no snippets found')
                bad += 1
            for label, source in snippets:
                total += 1
                try:
                    ast.parse(source, filename=label)
                except SyntaxError as err:
                    print(f'FAIL  {label}: {err.msg} (line {err.lineno})')
                    bad += 1
    print(f'{total} snippets checked, {bad} problem(s)')
    return bad


def main():
    failures = []
    if check_html_snippets():
        failures.append('html snippets')
    dirs = project_dirs()
    if not dirs:
        print('No test folders found.')
        return 1
    for directory in dirs:
        print(f'\n=== {directory.name} ===', flush=True)
        result = subprocess.run(
            [sys.executable, '-m', 'unittest', 'discover', '-v'], cwd=directory)
        if result.returncode != 0:
            failures.append(directory.name)
    print('\n=== Summary ===')
    status = 'FAIL' if 'html snippets' in failures else 'ok'
    print(f'{status:4}  html snippets')
    for directory in dirs:
        status = 'FAIL' if directory.name in failures else 'ok'
        print(f'{status:4}  {directory.name}')
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
