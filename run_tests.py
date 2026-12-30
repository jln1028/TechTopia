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
import snippet_runner  # noqa: E402
import undefined_names  # noqa: E402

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


def run_html_snippets():
    """Execute every snippet against the fake pitop and sense_hat modules.

    Returns the number of snippets that raised an error.
    """
    print('\n=== HTML snippets (run against fakes) ===', flush=True)
    run, skipped, problems = snippet_runner.run_all(SNIPPET_EXTRACTORS)
    for problem in problems:
        print(f'FAIL  {problem}')
    print(f'{run} snippets run, {skipped} fragments skipped, '
          f'{len(problems)} problem(s)')
    return len(problems)


def check_undefined_names():
    """Report names a snippet uses but never defines (WP 1.3).

    Returns the number of problems.
    """
    print('\n=== HTML snippets (undefined names) ===', flush=True)
    count, problems = undefined_names.check_all(
        SNIPPET_EXTRACTORS, snippet_runner.FRAGMENT_PAGES)
    for problem in problems:
        print(f'FAIL  {problem}')
    print(f'{count} snippets checked, {len(problems)} problem(s)')
    return len(problems)


def main():
    failures = []
    if check_html_snippets():
        failures.append('html snippets')
    if run_html_snippets():
        failures.append('html snippets run')
    if check_undefined_names():
        failures.append('html undefined names')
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
    for name in ('html snippets', 'html snippets run', 'html undefined names'):
        status = 'FAIL' if name in failures else 'ok'
        print(f'{status:4}  {name}')
    for directory in dirs:
        status = 'FAIL' if directory.name in failures else 'ok'
        print(f'{status:4}  {directory.name}')
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
