"""Selected consumer chains, including Cargo workspace inheritance."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import ecosystem_snapshot as snapshot


class ImpactTests(unittest.TestCase):
    def test_import_hints_ignore_comments_templates_and_unrelated_exports(self):
        files = {'source.ts': """export function other() {}
import { tint } from 'palette'
/*
import { fake } from "palette"
*/
const example = `
import { fake } from 'palette'
`
const pal = require('palette')
const { fade: f } = require('palette')
"""}
        refs, more = snapshot.ecosystem_references.references(files, 'palette', 'npm')
        self.assertFalse(more)
        self.assertEqual([(r['line'], r['symbols']) for r in refs], [(2, ['tint']), (9, ['*']), (10, ['fade'])])

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.selection = self.root / 'selection.json'
        self.spec = {'version': 1, 'repositories': []}

    def repo(self, name, files):
        directory = self.root / name
        directory.mkdir()
        for path, text in files.items():
            target = directory / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(text)
        env = {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}
        for args in [('init', '-q'), ('add', '.'), ('commit', '-qm', 'fixture')]:
            subprocess.run(['git', '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false',
                            '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
                            *args], cwd=directory, env=env, check=True)
        self.spec['repositories'].append(dict(id=name, path=name,
            manifests=[x for x in files if x.endswith(('Cargo.toml', 'package.json'))]))
        self.selection.write_text(json.dumps(self.spec))

    def workspace(self, extra=''):
        self.repo('site', {
            'Cargo.toml': '[workspace]\nmembers=["crates/*"]\n' + extra + '''
[workspace.dependencies]
colours = {package="palette",path="../paint"}
view = {path="crates/view"}
''',
            'crates/view/Cargo.toml': '''[package]
name="view"
[dependencies]
colours.workspace=true
''',
            'crates/app/Cargo.toml': '''[package]
name="app"
[dev-dependencies]
view.workspace=true
'''})

    def run_cli(self, *args, code=0):
        result = subprocess.run([sys.executable, '-B', snapshot.__file__, 'impact',
                                 '--root', self.root, '--spec', self.selection, *args],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, code, result.stderr)
        if code:
            self.assertEqual(result.stdout, '')
            self.assertNotIn(str(self.root), result.stderr)
            return result.stderr
        self.assertLessEqual(len(result.stdout.encode()), 1024 if '--max-bytes' in args else 16384)
        return result.stdout if '--format' in args else json.loads(result.stdout)

    def test_inherited_alias_and_reverse_chain_across_repos(self):
        self.workspace()
        self.repo('paint', {'Cargo.toml': '[package]\nname="palette"'})
        self.repo('duplicate', {'Cargo.toml': '[package]\nname="palette"'})
        args = ['--package', 'palette', '--producer', 'paint']
        output = self.run_cli(*args)
        self.assertTrue(output['complete'])
        direct, indirect = output['results']
        self.assertEqual(direct['depth'], 1)
        self.assertEqual(direct['name'], 'colours')
        self.assertEqual(direct['source']['repo'], 'paint')
        self.assertEqual(direct['workspace'], 'Cargo.toml')
        self.assertEqual(indirect['depth'], 2)
        self.assertEqual(indirect['scope'], 'dev-dependencies')
        self.assertEqual(indirect['source'], direct['consumer'])
        self.assertEqual(self.run_cli('--package', 'palette', '--producer', 'duplicate')['matches'], 0)
        cut = self.run_cli(*args, '--max-results', '1', '--max-bytes', '1024')
        self.assertFalse(cut['complete'])
        self.assertEqual(cut['matches'], 2)
        self.assertLessEqual(len(cut['results']), 1)
        text = self.run_cli(*args, '--format', 'text', '--max-results', '1', '--max-bytes', '1024')
        self.assertIn('colours=palette via "Cargo.toml" -> paint@', text)
        self.assertIn('Incomplete output', text)
        data = snapshot.capture(self.root, self.selection)
        row = next(r for r in data['dependencies'] if r['name'] == 'colours')
        self.assertEqual(row['requested'], {'workspace': True})
        self.assertEqual(row['inherited']['path'], '../paint')
        self.assertEqual(len(row['evidence']), 3)

    def test_missing_sibling_stays_unresolved_and_dirty_input_is_visible(self):
        self.workspace()
        (self.root / 'paint').symlink_to(self.root / 'site', target_is_directory=True)
        (self.root / 'site/Cargo.toml').write_text('# changed')
        output = self.run_cli('--package', 'palette')
        self.assertEqual(output['workingInputsDiffer'], 1)
        self.assertEqual(output['matches'], 2)
        self.assertEqual(output['results'][0]['reason'], 'local-target-not-selected')
        self.assertIsNone(output['results'][0]['source'])
        self.run_cli('--package', 'palette', '--producer', 'paint', code=2)

    def test_every_failing_repository_is_named_without_private_detail(self):
        self.repo('library', {'package.json': '{"name": "palette"}'})
        self.repo('broken', {'package.json': '{"name": PRIVATE}'})
        (self.root / 'link').symlink_to(self.root / 'library', target_is_directory=True)
        self.spec['repositories'] += [{'id': 'alias', 'path': 'link', 'manifests': ['package.json']},
                                      {'id': 'gone', 'path': 'PRIVATE', 'manifests': ['package.json']}]
        self.selection.write_text(json.dumps(self.spec))
        self.assertEqual(self.run_cli('--package', 'palette', code=2).splitlines(), [
            'ecosystem-snapshot: alias: Symlink selection is forbidden',
            'ecosystem-snapshot: broken: Malformed manifest or lockfile',
            'ecosystem-snapshot: gone: Selected path is missing'])

    def test_unsupported_declarations_name_their_repository(self):
        self.repo('library', {'Cargo.toml': '[package]\nname="palette"'})
        self.repo('odd', {'Cargo.toml': '[package]\nname="odd"\n[dependencies]\npalette={path="../library",PRIVATE=1}'})
        self.assertEqual(self.run_cli('--package', 'palette', code=2),
                         'ecosystem-snapshot: odd: Unsupported dependency declarations\n')
        with patch.object(snapshot, 'resolve_dependencies', side_effect=TypeError('PRIVATE')):
            with self.assertRaises(snapshot.SelectionError) as raised:
                snapshot.capture(self.root, self.selection)
        self.assertEqual(raised.exception.failures, [(name, 'Unsupported dependency declarations') for name in ('library', 'odd')])

    def test_selection_wide_problems_blame_no_repository(self):
        self.repo('library', {'package.json': '{"name": "palette"}'})
        with patch.object(snapshot, 'MAX_TOTAL', 1), self.assertRaises(snapshot.WholeSelectionError):
            snapshot.capture(self.root, self.selection)
        self.spec['repositories'] *= 2
        self.selection.write_text(json.dumps(self.spec))
        self.assertEqual(self.run_cli('--package', 'palette', code=2),
                         'ecosystem-snapshot: Duplicate repository selection\n')

    def test_missing_git_blames_no_repository_and_a_timeout_names_one(self):
        self.repo('library', {'package.json': '{"name": "palette"}'})
        with patch.object(snapshot.subprocess, 'run', side_effect=FileNotFoundError('PRIVATE')):
            with self.assertRaisesRegex(snapshot.WholeSelectionError, '^Git is not available$'):
                snapshot.capture(self.root, self.selection)
        with patch.object(snapshot.subprocess, 'run', side_effect=subprocess.TimeoutExpired('PRIVATE', 20)):
            with self.assertRaises(snapshot.SelectionError) as raised:
                snapshot.capture(self.root, self.selection)
        self.assertEqual(raised.exception.failures, [('library', 'Git read timed out')])

    def test_workspace_exclusion_prevents_attribution(self):
        self.workspace('exclude=["crates/view"]\n')
        self.repo('paint', {'Cargo.toml': '[package]\nname="palette"'})
        data = snapshot.capture(self.root, self.selection)
        row = next(r for r in data['dependencies'] if r['name'] == 'colours')
        self.assertIsNone(row['source'])
        self.assertEqual(row['resolution'], 'unresolved')

    def test_npm_lock_never_implies_a_local_checkout(self):
        app = {'name': 'app', 'dependencies': {'palette': '^1'}}
        lock = {'lockfileVersion': 3, 'packages': {'': app, 'node_modules/palette': {
            'version': '1.0.0', 'resolved': 'https://registry.invalid/lib.tgz', 'integrity': 'sha512-fixture'}}}
        self.repo('web', {'package.json': json.dumps(app), 'package-lock.json': json.dumps(lock)})
        self.repo('paint', {'package.json': '{"name":"palette"}'})
        output = self.run_cli('--package', 'palette')
        self.assertEqual(output['results'][0]['lockedVersion'], '1.0.0')
        self.assertEqual(output['results'][0]['nameMatchesOnly'][0]['repo'], 'paint')
        self.assertIsNone(output['results'][0]['source'])
        self.assertEqual(self.run_cli('--package', 'palette', '--producer', 'paint')['matches'], 0)

    def test_cycle_and_ecosystem_filter(self):
        self.repo('a', {'package.json': '{"name":"a","dependencies":{"b":"file:../b"}}'})
        self.repo('b', {'package.json': '{"name":"b","dependencies":{"a":"file:../a"}}'})
        self.repo('other', {'Cargo.toml': '[package]\nname="other"\n[dependencies]\nb="0.1"'})
        result = self.run_cli('--package', 'b', '--ecosystem', 'npm')
        self.assertEqual([item['depth'] for item in result['results']], [1, 2])
        self.assertEqual(self.run_cli('--package', 'b', '--ecosystem', 'cargo')['matches'], 1)

    def test_import_hints_only_from_selected_commits_and_known_check_names(self):
        self.repo('sdk', {
            'package.json': json.dumps({'dependencies': {'pal': 'npm:palette@^1.0.0'},
                                        'scripts': {'test': 'PRIVATE', 'typecheck': 'PRIVATE'}}),
            'src/index.ts': """// import { fake } from 'pal'
import {
  colour as alias, type Tint
} from "pal/tools"
export { other } from 'pal'
const unrelated = require('pal-extra')
""",
            'src/ignored.ts': "import { otherPrivate } from 'pal'"})
        self.spec['repositories'][0]['sources'] = {'package.json': ['src/index.ts']}
        self.selection.write_text(json.dumps(self.spec))
        (self.root / 'sdk/src/index.ts').write_text("import { dirty } from 'pal'")
        result = self.run_cli('--package', 'palette')
        self.assertEqual(result['workingInputsDiffer'], 1)
        row, = result['results']
        self.assertEqual(row['suggestedChecks'], ['npm test', 'npm run typecheck'])
        self.assertNotIn('PRIVATE', repr(result))
        self.assertEqual(row['imports']['filesChecked'], 1)
        refs = row['imports']['references']
        self.assertEqual([(ref['line'], ref['symbols']) for ref in refs], [(2, ['colour', 'Tint']), (5, ['other'])])
        text = self.run_cli('--package', 'palette', '--format', 'text')
        self.assertIn('"src/index.ts":2 colour, Tint', text)
        self.assertIn('npm test', text)

    def test_selected_rust_reference_bounds_and_renamed_crate(self):
        self.repo('sdk', {'Cargo.toml': '[package]\nname="sdk"\n[dependencies]\nmy-lib={package="palette",version="1"}',
                          'src/lib.rs': 'use my_lib::{colour, Tint as T};\n' * 10})
        self.spec['repositories'][0]['sources'] = {'Cargo.toml': ['src/lib.rs']}
        self.selection.write_text(json.dumps(self.spec))
        row, = self.run_cli('--package', 'palette')['results']
        self.assertEqual(row['suggestedChecks'], ['cargo test'])
        self.assertEqual(row['requestedVersion'], '1')
        self.assertEqual(row['imports']['references'][0]['symbols'], ['colour', 'Tint'])
        self.assertTrue(row['imports']['moreReferences'])
        self.assertEqual(len(row['imports']['references']), 8)

    def test_source_selection_requires_explicit_files_within_manifest(self):
        self.repo('sdk', {'package.json': '{}', 'lib/package.json': '{}', 'lib/a.ts': 'export {}'})
        for files in [{'package.json': ['lib/a.ts']}, {'lib/package.json': ['../other.ts']},
                      {'package.json': ['.env']}, {'unselected/package.json': ['a.ts']},
                      {'lib/package.json': ['lib/a.ts'] * 2}]:
            self.spec['repositories'][0]['sources'] = files
            self.selection.write_text(json.dumps(self.spec))
            with self.subTest(files=files), self.assertRaises(ValueError):
                snapshot.read_spec(self.selection)
