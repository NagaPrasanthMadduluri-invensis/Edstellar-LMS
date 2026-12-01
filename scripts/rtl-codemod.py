"""(specs/i18n.md) Physical -> logical Tailwind classes, and mirrored direction icons, for RTL.
Usage: python3 rtl-codemod.py [--dry] <files...>"""
import re, sys
dry = '--dry' in sys.argv
files = [f for f in sys.argv[1:] if not f.startswith('--')]
B = r'(?<![\w\-/\[])'          # token start: not preceded by word char, '-', '/', '['
V = r'(?=[\w\[\(.])'            # a value follows
SIMPLE = [
    (r'(-?)ml-' + V, r'\1ms-'), (r'(-?)mr-' + V, r'\1me-'),
    (r'pl-' + V, 'ps-'), (r'pr-' + V, 'pe-'),
    (r'text-left(?![\w-])', 'text-start'), (r'text-right(?![\w-])', 'text-end'),
    (r'float-left(?![\w-])', 'float-start'), (r'float-right(?![\w-])', 'float-end'),
    (r'border-l(?=(-|\s|"|\'|`|$))', 'border-s'), (r'border-r(?=(-|\s|"|\'|`|$))', 'border-e'),
    (r'rounded-tl(?=(-|\s|"|\'|`|$))', 'rounded-ss'), (r'rounded-tr(?=(-|\s|"|\'|`|$))', 'rounded-se'),
    (r'rounded-bl(?=(-|\s|"|\'|`|$))', 'rounded-es'), (r'rounded-br(?=(-|\s|"|\'|`|$))', 'rounded-ee'),
    (r'rounded-l(?=(-|\s|"|\'|`|$))', 'rounded-s'), (r'rounded-r(?=(-|\s|"|\'|`|$))', 'rounded-e'),
]
# left-*/right-* except centring (left-1/2, left-[50%]) which needs the translate too.
POS = re.compile(B + r'(-?)(left|right)-(?!1/2\b)(?!\[50%\])(?=[\w\[\(.])')
def pos(m):
    return m.group(1) + ('start-' if m.group(2) == 'left' else 'end-')
# Only touch string literals and template literals (class lists live there).
STR = re.compile(r'"(?:[^"\\\n]|\\.)*"|\'(?:[^\'\\\n]|\\.)*\'|`(?:[^`\\]|\\.)*`')
SIDED = re.compile(r'=(left|right)\]')
def fix_token(tok):
    # A token whose variant names a side is positioned for that side on purpose.
    if SIDED.search(tok): return tok
    for pat, rep in SIMPLE:
        tok = re.sub(B + pat, rep, tok)
    return POS.sub(pos, tok)
def fix_str(m):
    return re.sub(r'[^\s"\'`]+', lambda t: fix_token(t.group(0)), m.group(0))
ICONS = r'(ChevronRight|ChevronLeft|ArrowRight|ArrowLeft|ChevronsRight|ChevronsLeft|MoveRight|MoveLeft|CornerDownRight)'
def fix_icon(m):
    tag = m.group(0)
    if 'rtl:' in tag: return tag
    cm = re.search(r'className="([^"]*)"', tag)
    if cm: return tag.replace(cm.group(0), f'className="{cm.group(1)} rtl:-scale-x-100"')
    if 'className={' in tag: return tag  # dynamic: left for review
    return tag.replace('<' + m.group(1), '<' + m.group(1) + ' className="rtl:-scale-x-100"', 1)
ICON_TAG = re.compile(r'<' + ICONS + r'\b[^>]*?/?>')
total = 0
for f in files:
    src = open(f, encoding='utf-8').read()
    out = STR.sub(fix_str, src)
    out = ICON_TAG.sub(fix_icon, out)
    if out != src:
        n = sum(1 for a, b in zip(src.splitlines(), out.splitlines()) if a != b)
        total += n
        print(f'{n:4d}  {f}')
        if not dry: open(f, 'w', encoding='utf-8').write(out)
print('lines changed:', total)
