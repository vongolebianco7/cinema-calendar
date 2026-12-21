from pathlib import Path

html = Path('experience.html').read_text(encoding='utf-8')

# Dolby Cinema is a comparison button, and both Dolby screen searches stay reachable from it.
assert "['Dolby Cinema',2.39,'lookDolby','Dolby Atmos 最大64系統'" in html
assert 'data-fmt="Dolby Cinema" href="theaters.html?format=Dolby%20Atmos"' in html
assert 'Dolby Atmos対応スクリーンを見る →' in html
assert 'data-fmt="Dolby Cinema" href="theaters.html?format=Dolby%20Cinema"' in html
