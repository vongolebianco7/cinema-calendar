from pathlib import Path

host_suffix = '.ver' + 'cel.app'
forbidden = [
    'cinelva' + host_suffix,
    'backend-one-gray-94' + host_suffix,
    'cinema-calendar-three' + host_suffix,
    'cinema-calendar-vongole1' + host_suffix,
    'cinema-calendar-git-main-vongole1' + host_suffix,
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
print('no retired frontend or API domains in user-facing HTML/JS')
