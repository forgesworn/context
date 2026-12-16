"""Lexical import hints from explicitly selected committed source files.

Only return locations and identifier spellings. Never include code, arbitrary
module strings or script bodies in the impact report.
"""
import re
from pathlib import PurePosixPath

MAX_REFERENCES = 8
IDENTIFIER = r'[A-Za-z_$][A-Za-z0-9_$]{0,127}'
# Preserve string literals used as module names. Blank comments and JS template
# literals without changing line numbers. These are still lexical candidates.
NON_CODE = re.compile(r"""'(?:[^'\\\n]|\\.)*+'|"(?:[^"\\\n]|\\.)*+"|//[^\n]*|/\*(?s:.*?)(?:\*/|\Z)|`(?:[^`\\]|\\.)*+(?:`|\Z)""")
BINDINGS = rf'(?:\{{[^{{}};]{{0,2048}}\}}|\*(?:\s+as\s+{IDENTIFIER})?)'
CLAUSE = rf'(?:type\s+)?(?:{IDENTIFIER}(?:\s*,\s*{BINDINGS})?|{BINDINGS})'
MODULE = r"""(?P<quote>['"])(?P<module>[^"'\r\n]{1,500})(?P=quote)"""
JS_IMPORT = re.compile(
    rf'^[ \t]*(?:import|export)\b\s*+(?:(?P<clause>{CLAUSE})\s*from\s*)?{MODULE}', re.MULTILINE)
JS_REQUIRE = re.compile(
    rf'^[ \t]*(?:(?:const|let|var)\s+(?P<clause>{CLAUSE})\s*=\s*)?'
    rf'(?:require|import)\(\s*{MODULE}\s*\)', re.MULTILINE)
RUST_USE = re.compile(r'^[ \t]*(?:pub\s+)?use\s+(?P<module>[A-Za-z_][A-Za-z0-9_]*)::(?P<clause>[^;]{1,2048});', re.MULTILINE)


def strip_non_code(match):
    token = match[0]
    if token[0] in ("'", '"'):
        return token
    return ' ' + '\n' * token.count('\n')


def imported_names(clause, rust):
    if not clause:
        return []
    clause = clause.strip()
    names = []
    if rust:
        if not clause.startswith('{'):
            clause = clause.split('::', 1)[0]
    else:
        clause = clause.removeprefix('type ').strip()
        if not clause.startswith(('{', '*')):
            names.append('default')
            clause = clause.partition(',')[2].strip()
    if clause.startswith('*'):
        return names + ['*']
    for item in clause.strip('{}').split(','):
        match = re.fullmatch(rf'(?:type\s+)?({IDENTIFIER})(?:\s+as\s+{IDENTIFIER}|:\s*{IDENTIFIER})?', item.strip())
        if match:
            names.append(match[1])
    return names


def references(files, name, ecosystem):
    """One bounded set of lexical candidates for the selected witness declaration."""
    rust = ecosystem == 'cargo'
    matches = []
    for path, source in sorted(files.items()):
        source = NON_CODE.sub(strip_non_code, source)
        hits = []
        for pattern in ([RUST_USE] if rust else [JS_IMPORT, JS_REQUIRE]):
            for match in pattern.finditer(source):
                module = match['module']
                if rust:
                    if module != name.replace('-', '_'):
                        continue
                elif module != name and not module.startswith(name + '/'):
                    continue
                hits.append(match)
                if len(hits) > MAX_REFERENCES:
                    break
        for hit in sorted(hits, key=lambda m: m.start()):
            if len(matches) == MAX_REFERENCES:
                return matches, True
            clause = hit['clause']
            symbols = imported_names(clause, rust)
            if hit.re is JS_REQUIRE and clause and not clause.startswith('{'):
                symbols = ['*']
            matches.append({'path': path, 'line': source.count('\n', 0, hit.start()) + 1,
                            'symbols': symbols[:12], 'moreSymbols': len(symbols) > 12})
    return matches, False


def checks(path, manifest):
    if PurePosixPath(path).name == 'Cargo.toml':
        return ['cargo test'] if 'package' in manifest else []
    scripts = manifest.get('scripts')
    if not isinstance(scripts, dict):
        return []
    return [command for name, command in [('test', 'npm test'), ('typecheck', 'npm run typecheck')]
            if isinstance(scripts.get(name), str) and scripts[name].strip()]
