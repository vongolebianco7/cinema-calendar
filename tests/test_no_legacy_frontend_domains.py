from pathlib import Path

forbidden = [
    'cinelva.app',
    'cinelva.app',
    'cinelva.app',
]
files = list(Path('.').glob('*.html')) + list(Path('js').rglob('*.js'))
hits = []
for path in files:
    text = path.read_text(encoding='utf-8')
    for domain in forbidden:
        if domain in text:
            hits.append(f'{path}: {domain}')
if hits:
    raise SystemExit('legacy frontend domains remain:\n' + '\n'.join(hits))
print('no legacy frontend domains in user-facing HTML/JS')
