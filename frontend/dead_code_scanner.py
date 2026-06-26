#!/usr/bin/env python3
"""
Dead Code Scanner for src/services/ and src/shared/
Pure Python - finds ALL exports, checks for imports/usages across entire src/.
"""
import os
import re
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent / "src"

# Known false positive short/common names
FALSE_POSITIVE_NAMES = {
    'name', 'value', 'key', 'type', 'id', 'url', 'src', 'href', 'text', 'size',
    'max', 'min', 'set', 'get', 'error', 'data', 'info', 'status', 'config', 'mode',
    'start', 'stop', 'open', 'close', 'show', 'hide', 'load', 'save',
    'add', 'remove', 'update', 'delete', 'create', 'read', 'write',
    'true', 'false', 'all', 'any', 'default', 'current', 'previous',
    'left', 'right', 'top', 'bottom', 'height', 'width', 'length',
    'title', 'label', 'icon', 'color', 'style', 'class', 'theme',
    'props', 'state', 'action', 'event', 'handler', 'callback', 'context',
    'children', 'content', 'header', 'footer', 'body', 'container',
    'small', 'medium', 'large', 'primary', 'secondary', 'danger', 'warning',
    'success', 'light', 'dark', 'link', 'form',
}

def collect_files(directory):
    """Collect all .ts and .tsx files recursively (excluding .d.ts)."""
    files = []
    for root, dirs, filenames in os.walk(directory):
        for fn in filenames:
            if fn.endswith(('.ts', '.tsx')) and not fn.endswith('.d.ts'):
                files.append(Path(root) / fn)
    return sorted(files)

def extract_exports(content):
    """Extract all export names and their types from file content."""
    exports = []
    seen = set()
    
    patterns = [
        (r'^export\s+(?:async\s+)?function\s+(\w+)', 'function', re.MULTILINE),
        (r'^export\s+(?:const|let|var)\s+(\w+)', 'const', re.MULTILINE),
        (r'^export\s+(?:abstract\s+)?class\s+(\w+)', 'class', re.MULTILINE),
        (r'^export\s+interface\s+(\w+)', 'interface', re.MULTILINE),
        (r'^export\s+type\s+(\w+)', 'type', re.MULTILINE),
        (r'^export\s+enum\s+(\w+)', 'enum', re.MULTILINE),
        (r'^export\s+default\s+(?:function|class)\s+(\w+)', 'default', re.MULTILINE),
    ]
    
    for pattern, etype, flags in patterns:
        for m in re.finditer(pattern, content, flags):
            key = (m.group(1), etype)
            if key not in seen:
                seen.add(key)
                line_num = content[:m.start()].count('\n') + 1
                exports.append({'name': m.group(1), 'type': etype, 'line': line_num})
    
    # Named block exports: export { foo, bar }
    block_pattern = r'^export\s*\{\s*([^}]+)\s*\}'
    for m in re.finditer(block_pattern, content, re.MULTILINE):
        items = re.findall(r'(\w+)', m.group(1))
        line_num = content[:m.start()].count('\n') + 1
        for name in items:
            key = (name, 'rexport')
            if key not in seen:
                seen.add(key)
                exports.append({'name': name, 'type': 'rexport', 'line': line_num})
    
    # Also catch export default function/class on next line
    def_pattern = r'export\s+default\s+(?:function|class)\s+(\w+)'
    for m in re.finditer(def_pattern, content, re.MULTILINE):
        key = (m.group(1), 'default')
        if key not in seen:
            seen.add(key)
            line_num = content[:m.start()].count('\n') + 1
            exports.append({'name': m.group(1), 'type': 'default', 'line': line_num})
    
    return exports

def is_export_used(export_name, content):
    """Check if an export name appears as an import/usage in file content."""
    esc = re.escape(export_name)
    patterns = [
        re.compile(r'import\s*\{[^}]*\b' + esc + r'\b[^}]*\}\s*from'),
        re.compile(r'import\s+' + esc + r'\s+from'),
        re.compile(r'import\s+type\s*\{[^}]*\b' + esc + r'\b[^}]*\}\s*from'),
        re.compile(r'<' + esc + r'[\s/>]'),
        re.compile(r'export\s*\{[^}]*\b' + esc + r'\b[^}]*\}\s*from'),
        re.compile(r'import\(.*' + esc),
    ]
    for pat in patterns:
        if pat.search(content):
            return True
    return False

def is_file_imported(file_path, all_content_map):
    """Check if a file is imported by any other file in the repo."""
    rel = file_path.relative_to(ROOT)
    import_path = str(rel.as_posix()).replace('.ts', '').replace('.tsx', '')
    patterns = [
        f"'{import_path}'",
        f'"{import_path}"',
        f"'./{import_path}'",
        f'"./{import_path}"',
    ]
    resolved = str(file_path.resolve())
    for other_path, (content, _) in all_content_map.items():
        if other_path == resolved:
            continue
        for p in patterns:
            if p in content:
                return True
    return False

def main():
    target_dirs = [ROOT / 'services', ROOT / 'shared']
    target_files = []
    for d in target_dirs:
        if d.exists():
            target_files.extend(collect_files(d))
    
    all_src_files = collect_files(ROOT)
    
    # Read all source files into memory
    src_content = {}
    for f in all_src_files:
        try:
            src_content[str(f.resolve())] = (f.read_text('utf-8'), f.relative_to(ROOT))
        except Exception:
            pass
    
    print(f"Found {len(target_files)} target files, {len(src_content)} total src files\n")
    
    dead = []
    alive = []
    dead_files = []
    
    for idx, fp in enumerate(target_files):
        rp = str(fp.relative_to(ROOT).as_posix())
        if (idx + 1) % 20 == 0:
            print(f"Progress: {idx+1}/{len(target_files)}")
        
        try:
            content = fp.read_text('utf-8')
        except Exception:
            continue
        
        exports = extract_exports(content)
        
        if not exports:
            if not rp.endswith('.test.ts') and not rp.endswith('.test.tsx'):
                imported = is_file_imported(fp, src_content)
                if not imported:
                    dead_files.append({'file': rp, 'reason': 'No exports, never imported'})
            continue
        
        for ex in exports:
            name = ex['name']
            if name in FALSE_POSITIVE_NAMES:
                alive.append({'file': rp, 'name': name})
                continue
            
            used = False
            resolved_fp = str(fp.resolve())
            for other_path, (other_content, _) in src_content.items():
                if other_path == resolved_fp:
                    continue
                if is_export_used(name, other_content):
                    used = True
                    break
            
            entry = {'file': rp, 'name': name, 'type': ex['type'], 'line': ex['line'], 'reason': ''}
            if used:
                alive.append(entry)
            else:
                entry['reason'] = 'Never imported outside defining file'
                dead.append(entry)
    
    # Sort dead by category
    svc_dead = [d for d in dead if d['file'].startswith('services/')]
    shd_dead = [d for d in dead if d['file'].startswith('shared/')]
    
    print('=' * 70)
    print('DEAD CODE REPORT: src/services/ + src/shared/')
    print('=' * 70 + '\n')
    print(f"Files scanned: {len(target_files)}")
    print(f"Total exports: {len(dead) + len(alive)}")
    print(f"Alive: {len(alive)}")
    print(f"DEAD exports: {len(dead)}")
    print(f"DEAD files: {len(dead_files)}\n")
    
    if svc_dead:
        print("--- SERVICES DEAD EXPORTS ---")
        print("| File | Export | Type | Line |")
        print("|------|--------|------|------|")
        for d in svc_dead:
            print(f"| {d['file']} | {d['name']} | {d['type']} | {d['line']} |")
        print()
    
    if shd_dead:
        print("--- SHARED DEAD EXPORTS ---")
        print("| File | Export | Type | Line |")
        print("|------|--------|------|------|")
        for d in shd_dead:
            print(f"| {d['file']} | {d['name']} | {d['type']} | {d['line']} |")
        print()
    
    if dead_files:
        print("--- DEAD FILES ---")
        for d in dead_files:
            print(f"- {d['file']}: {d['reason']}")
        print()
    
    output = {
        'summary': {
            'filesScanned': len(target_files),
            'totalExports': len(dead) + len(alive),
            'aliveExports': len(alive),
            'deadExports': len(dead),
            'deadFiles': len(dead_files),
        },
        'deadExports': sorted(dead, key=lambda x: x['file']),
        'deadFiles': sorted(dead_files, key=lambda x: x['file']),
    }
    
    output_path = Path(__file__).resolve().parent / 'dead-code-report.json'
    with open(output_path, 'w') as f:
        json.dump(output, f, indent=2)
    print(f"\nJSON report saved to {output_path}")

if __name__ == '__main__':
    main()
