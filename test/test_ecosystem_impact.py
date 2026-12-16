"""Selected consumer chains, including Cargo workspace inheritance."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import ecosystem_snapshot as snapshot


class ImpactTests(unittest.TestCase):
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
            return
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
        self.assertEqual(self.run_cli('--package', 'palette', '--producer', 'paint')['matches'], 0)

    def test_cycle_and_ecosystem_filter(self):
        self.repo('a', {'package.json': '{"name":"a","dependencies":{"b":"file:../b"}}'})
        self.repo('b', {'package.json': '{"name":"b","dependencies":{"a":"file:../a"}}'})
        self.repo('other', {'Cargo.toml': '[package]\nname="other"\n[dependencies]\nb="0.1"'})
        result = self.run_cli('--package', 'b', '--ecosystem', 'npm')
        self.assertEqual([item['depth'] for item in result['results']], [1, 2])
        self.assertEqual(self.run_cli('--package', 'b', '--ecosystem', 'cargo')['matches'], 1)
