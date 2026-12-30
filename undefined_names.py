"""A small pyflakes-style check for names that a snippet uses but never defines.

Used by run_tests.py (WP 1.3). Standard library only (ast), so no dependency.

This complements snippet_runner.py: running a snippet only finds a bad name on
the lines that actually execute, but this check reads every line, including
branches a run never reaches (for example an ``else`` that needs a rare input).

The check is deliberately simple. A name counts as defined if it is bound
anywhere in the snippet (assignment, import, def, class, argument, for, with,
except, comprehension, global/nonlocal) or is a builtin. It does not check
the order of definitions, and it does not follow scopes. That is enough to
catch a misspelt or forgotten variable.

Fragments (the Hub's short hints) rely on names from the surrounding activity
text. Those names are listed in CONTEXT_NAMES, so a new undefined name in a
fragment still fails.
"""
import ast
import builtins

# Names the Hub fragments use that the surrounding activity text defines.
CONTEXT_NAMES = {
    'led', 'button', 'buzzer', 'Buzzer', 'red', 'amber', 'green', 'sleep',
    'level', 'light_level', 'sound_level', 'p',
    'THRESHOLD', 'LIGHT_THRESHOLD', 'SOUND_THRESHOLD',
}

_BUILTINS = set(dir(builtins))


def undefined_names(source, extra_names=()):
    """Return the sorted names `source` loads but never defines."""
    tree = ast.parse(source)
    defined = set(_BUILTINS) | set(extra_names)
    used = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Name):
            if isinstance(node.ctx, ast.Load):
                used.setdefault(node.id, node.lineno)
            else:
                defined.add(node.id)
        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            for alias in node.names:
                defined.add((alias.asname or alias.name).split('.')[0])
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            defined.add(node.name)
        elif isinstance(node, ast.arg):
            defined.add(node.arg)
        elif isinstance(node, ast.ExceptHandler) and node.name:
            defined.add(node.name)
        elif isinstance(node, (ast.Global, ast.Nonlocal)):
            defined.update(node.names)
    return sorted(name for name in used if name not in defined)


def check_all(extractors, fragment_pages=()):
    """Check every snippet. Return (count, list of failure messages)."""
    count = 0
    problems = []
    for module in extractors:
        for page in module.PAGES:
            extra = CONTEXT_NAMES if page.name in fragment_pages else ()
            for label, source in module.extract_snippets(page):
                count += 1
                missing = undefined_names(source, extra)
                if missing:
                    problems.append(f'{label}: undefined name(s) {", ".join(missing)}')
    return count, problems
