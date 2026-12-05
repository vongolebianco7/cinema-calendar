from pathlib import Path

html = Path("discover.html").read_text(encoding="utf-8")

# People are searched from the header; the page keeps only the person result view.
required = ['id="personSort"', 'function runPersonExplore', 'id="personProfile"',
            '#grid.grid{grid-template-columns:repeat(3,minmax(0,1fr))!important']
retired = ['id="openPersonExplorer"', 'id="personExploreIntro"', '監督から探す', 'キャストから探す']
problems = [m for m in required if m not in html] + [m for m in retired if m in html]
if problems:
    raise SystemExit("people explorer contract broken: " + ", ".join(problems))
print("discover people explorer checks passed")
