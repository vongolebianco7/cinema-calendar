"""Moves every spacing, type, corner and breakpoint value in the pages, stylesheets and scripts onto docs/design-system.md.

    python3 scripts/apply_design_scale.py          rewrite the files
    python3 scripts/apply_design_scale.py --check  list values that are off the scale (exit 1 if any)

Only CSS declarations are read. calc() keeps its numbers, and drawings (svg text, canvas) are not touched.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPACE = [0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96]
TYPE = [11, 12, 13, 15, 16, 17, 20, 22, 28, 34, 40, 48, 64]
RADIUS = [0, 2, 4, 8, 12, 16, 24, 999]
WEIGHT = [400, 500, 600, 700]
SPACE_TIES = {1: 2, 3: 4, 6: 8, 10: 8, 14: 16, 18: 16, 22: 24, 28: 24, 36: 40, 44: 48, 56: 48, 72: 64, 88: 80}
TYPE_TIES = {14: 15, 18: 17, 18.5: 17, 21: 22, 24: 22, 25: 28, 26: 28, 31: 34, 37: 40, 44: 48, 56: 64}
RADIUS_TIES = {1: 2, 3: 4, 6: 8, 10: 12, 14: 12, 20: 24}
# This tool, vendored code and pages that only redirect.
SKIP = re.compile(r'vendor/|cinelva-theater\.js$')
NUM = re.compile(r'(?<![\w.#-])(-?)(\d*\.?\d+)px')
FUNCTION = re.compile(r'(calc|min|max|clamp|env|var|minmax)\(')
DECL = re.compile(r'(?<![\w-])(--space[\w-]*|padding(?:-\w+)*|margin(?:-\w+)*|gap|row-gap|column-gap|grid-gap|font-size|font-weight|font|border(?:-\w+)*-radius|border-radius)(\s*:\s*)([^;{}"\'`<>]+)')
MEDIA = re.compile(r'\((max|min)-width:\s*(\d+)px\)')


def nearest(value, scale, ties):
    if value in ties:
        return ties[value]
    return min(scale, key=lambda s: (abs(s - value), s))


def swap(text, scale, ties, limit):
    def one(match):
        sign, value = match.group(1), float(match.group(2))
        if value in scale or value > limit or (sign and value <= 1):
            return match.group(0)
        return f'{sign}{nearest(value, scale, ties)}px'
    return NUM.sub(one, text)


def declaration(match):
    name, colon, value = match.groups()
    if name.endswith('radius'):
        return name + colon + swap(value, RADIUS, RADIUS_TIES, 28 if '99px' not in value else 0) if '99px' not in value else name + colon + re.sub(r'\b99px', '999px', value)
    if name == 'font-size':
        # Under 9px only drawings use it: their units are not screen pixels.
        return name + colon + NUM.sub(lambda m: m.group(0) if float(m.group(2)) < 9 or float(m.group(2)) in TYPE or float(m.group(2)) > 72 else f'{nearest(float(m.group(2)), TYPE, TYPE_TIES)}px', value)
    if name == 'font-weight':
        return name + colon + re.sub(r'\b(\d{3})\b', lambda m: str(weight(int(m.group(1)))), value)
    if name == 'font':
        size = re.search(r'(\d*\.?\d+)px', value)
        if not size or float(size.group(1)) < 9 or float(size.group(1)) > 72:
            return match.group(0)
        value = value[:size.start()] + f'{nearest(float(size.group(1)), TYPE, TYPE_TIES) if float(size.group(1)) not in TYPE else size.group(1)}px' + value[size.end():]
        return name + colon + re.sub(r'^(\s*(?:italic\s+)?)(\d{3})\b', lambda m: m.group(1) + str(weight(int(m.group(2)))), value)
    if FUNCTION.search(value):
        return match.group(0)
    return name + colon + swap(value, SPACE, SPACE_TIES, 96)


def weight(value):
    return 400 if value < 450 else 500 if value < 560 else 600 if value < 680 else 700


def media(match):
    side, width = match.group(1), int(match.group(2))
    if width < 380:
        size = 374
    elif width < 768 or (side == 'min' and width < 768):
        size = 599
    elif width < 1000:
        size = 899
    else:
        size = 1199
    return f'({side}-width:{size if side == "max" else size + 1}px)'


def convert(text):
    return MEDIA.sub(media, DECL.sub(declaration, text))


def files():
    for pattern in ('*.html', 'my-cinelva/*.html', 'assets/*.css', 'js/*.js'):
        for path in sorted(ROOT.glob(pattern)):
            if not SKIP.search(str(path)):
                yield path


def main():
    check, off = '--check' in sys.argv, []
    for path in files():
        text = path.read_text(encoding='utf-8')
        done = convert(text)
        if done == text:
            continue
        if check:
            for a, b in zip(DECL.finditer(text), DECL.finditer(done)):
                if a.group(0) != b.group(0):
                    off.append(f'{path.relative_to(ROOT)}: {a.group(0).strip()} -> {b.group(3).strip()}')
            off += [f'{path.relative_to(ROOT)}: {m.group(0)} -> {media(m)}' for m in MEDIA.finditer(text) if media(m) != m.group(0).replace(': ', ':')]
        else:
            path.write_text(done, encoding='utf-8')
    if off:
        print('\n'.join(off[:60]))
        sys.exit(f'{len(off)} values are off the design scale (docs/design-system.md)')


if __name__ == '__main__':
    main()
