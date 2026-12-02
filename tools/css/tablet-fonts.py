"""產生 apps/client/src/tablet.css：平板（iPad 等）上，小於 14px 的文字一律放大 2px。
改了 styles.css 的字級之後重跑：python3 tools/css/tablet-fonts.py
"""
import re, pathlib

SRC = pathlib.Path('apps/client/src/styles.css')
OUT = pathlib.Path('apps/client/src/tablet.css')
BUMP = 2
LIMIT = 14
# 說明圖裡的 SVG 文字有固定的版面，不跟著放大
SKIP = ('.g-', '.speed-curve')

css = re.sub(r'/\*.*?\*/', '', SRC.read_text(), flags=re.S)
stack, buf, rules = [], '', []
for ch in css:
    if ch == '{':
        stack.append(buf.strip()); buf = ''
    elif ch == '}':
        if stack:
            sel = stack.pop()
            if not sel.startswith('@'):
                m = re.findall(r'font-size:\s*([^;}]+)', buf)
                if m:
                    rules.append(([x for x in stack if x.startswith('@')], sel, m[-1].strip()))
        buf = ''
    else:
        buf += ch

def tablet(sel: str) -> str:
    parts = []
    for p in sel.split(','):
        p = ' '.join(p.split())
        if p.startswith('html['):
            parts.append("html[data-device='tablet']" + p[4:])
        elif p.startswith('html '):
            parts.append("html[data-device='tablet'] " + p[5:])
        else:
            parts.append("html[data-device='tablet'] " + p)
    return ',\n'.join(parts)

out = ['/* 自動產生（tools/css/tablet-fonts.py）：平板上小字放大 2px，請勿手動修改 */']
def px(value: str):
    """字級換成 px（px、pt 與兩者的 calc 加法）；算不出來就回傳 None"""
    v = value.replace('!important', '').strip()
    if v.startswith('calc(') and v.endswith(')'):
        v = v[5:-1]
    total = 0.0
    for sign, num, unit in re.findall(r'([+-]?)\s*([\d.]+)(px|pt)', v):
        n = float(num) * (4 / 3 if unit == 'pt' else 1)
        total += -n if sign == '-' else n
    rest = re.sub(r'[+-]?\s*[\d.]+(px|pt)', '', v).strip(' +')
    return None if rest or total == 0 else total

# 每一條有字級的規則都在平板上重寫一次（多一個屬性選擇器，彼此的先後順序不變）：
# 小於 14px 的放大 2px，其他照舊，避免新規則蓋掉原本比較大的字。
for media, sel, value in rules:
    if any(s in sel for s in SKIP):
        continue
    if any('max-width: 599px' in m for m in media):
        continue  # 手機專用的規則，平板用不到
    size = px(value)
    if size is not None and size < LIMIT:
        value = f'{size + BUMP:g}px' if value.endswith('px') and 'calc' not in value else f'calc({value} + {BUMP}px)'
    body = f'{tablet(sel)} {{\n  font-size: {value};\n}}'
    for m in reversed(media):
        body = f'{m} {{\n{body}\n}}'
    out.append(body)
OUT.write_text('\n'.join(out) + '\n')
print('rules', len(out) - 1)
