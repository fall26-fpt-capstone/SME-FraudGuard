"""Generate R4 source inventories without connecting to or changing a database."""
from pathlib import Path
import hashlib
import json
import re
import subprocess

ROOT = Path(__file__).resolve().parents[4]
OUT = Path(__file__).resolve().parent
JAVA = ROOT / 'backend/src/main/java/com/fraudguard'

def relative(path):
    return path.relative_to(ROOT).as_posix()

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def generate():
    modules = []
    classes = []
    endpoints = []
    for module in sorted(p for p in JAVA.iterdir() if p.is_dir()):
        modules.append({'name': module.name, 'directories': sorted(p.name for p in module.iterdir() if p.is_dir())})
    for path in sorted(JAVA.rglob('*.java')):
        text = path.read_text(encoding='utf-8')
        declarations = re.findall(r'public\s+(?:(?:abstract|final)\s+)?(?:class|interface|enum|record)\s+(\w+)', text)
        if not declarations:
            continue
        table = re.search(r'@Table\s*\(\s*name\s*=\s*"([^"]+)"', text)
        methods = re.findall(r'public\s+(?:static\s+)?[\w<>?,.\[\] ]+\s+(\w+)\s*\(', text)
        classes.append({'name': declarations[0], 'path': relative(path), 'table': table.group(1) if table else None, 'methods': sorted(set(methods)), 'sha256': digest(path)})
        if path.name.endswith('Controller.java'):
            base = re.search(r'@RequestMapping\s*\(\s*"([^"]+)"', text)
            for match in re.finditer(r'@(Get|Post|Put|Patch|Delete)Mapping\b(?:\s*\((.*?)\))?', text, re.S):
                suffixes = re.findall(r'"([^"]*)"', match.group(2) or '')
                suffixes = [s for s in suffixes if s.startswith('/')] or ['']
                for suffix in suffixes:
                    endpoints.append({'method': match.group(1).upper(), 'path': (base.group(1) if base else '') + suffix, 'controller': declarations[0], 'source': relative(path)})
    migrations = []
    ddl = ['-- Generated 2026-12-09 by generate_inventory.py. Source migration chain, not a live pg_dump.', '-- Reference material only: use Flyway to apply versioned migrations; do not run this concatenation manually.']
    for path in sorted((ROOT/'backend/src/main/resources/db/migration').glob('V*__*.sql'), key=lambda p: int(p.name.split('__')[0][1:])):
        text = path.read_text(encoding='utf-8')
        tables = re.findall(r'CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w"]+)', text, re.I)
        indexes = re.findall(r'CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w"]+)', text, re.I)
        migrations.append({'file': relative(path), 'sha256': digest(path), 'createsTables': tables, 'createsIndexes': indexes})
        ddl.extend(['\n-- SOURCE: '+relative(path)+' SHA-256 '+digest(path), text])
    trees = {}
    for codebase in ['backend/src/main/java/com/fraudguard', 'frontend/LCS/src', 'frontend/LCS_landingpage/src', 'ai-service', 'infra']:
        directory = ROOT/codebase
        trees[codebase] = sorted(p.relative_to(directory).as_posix() for p in directory.iterdir() if p.name not in ['.local', '.venv', '__pycache__', '.env', '.env.local'] and (p.is_dir() or p.suffix in ['.py', '.json', '.txt', '.yaml', '.ps1']))
    lock_versions = {}
    for app in ['frontend/LCS', 'frontend/LCS_landingpage']:
        lock = json.loads((ROOT/app/'package-lock.json').read_text(encoding='utf-8'))
        lock_versions[app] = {name: lock.get('packages', {}).get('node_modules/'+name, {}).get('version') for name in ['next', 'react', 'typescript']}
    commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    data = {'generatedDate': '2026-12-09', 'tool': 'Python pathlib/re/hashlib; source inspection only', 'commit': commit, 'scope': 'Working-tree source with individual file hashes; not a deployed-schema or release certification', 'modules': modules, 'classes': classes, 'endpoints': endpoints, 'migrations': migrations, 'codebaseEntries': trees, 'lockVersions': lock_versions}
    assert migrations and len({m['file'] for m in migrations}) == len(migrations)
    assert len({c['path'] for c in classes}) == len(classes)
    OUT.mkdir(exist_ok=True)
    (OUT/'source-inventory.json').write_text(json.dumps(data, indent=2)+'\n', encoding='utf-8')
    (OUT/'migration-chain.sql').write_text('\n'.join(ddl)+'\n', encoding='utf-8')
    lines = ['Generated 2026-12-09 by generate_inventory.py; working-tree source, not a deployment claim.']
    for codebase, entries in trees.items():
        lines.extend(['', codebase]+['  '+entry for entry in entries])
    lines.extend(['', 'Backend module subdirectories:']+['  '+m['name']+': '+', '.join(m['directories']) for m in modules])
    (OUT/'package-structure.txt').write_text('\n'.join(lines)+'\n', encoding='utf-8')
    print(f"Generated {len(modules)} modules, {len(classes)} public source types, {len(endpoints)} route declarations and {len(migrations)} migrations.")

if __name__ == '__main__':
    generate()
