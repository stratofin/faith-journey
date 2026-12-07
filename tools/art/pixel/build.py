"""產生全部點陣圖：python3 tools/art/pixel/build.py
輸出 apps/client/public/pixel/*.png，以及前端讀的清單 apps/client/src/arena/pixel/manifest.ts。
不要手改輸出的檔案。"""
from __future__ import annotations
import json
import os
import sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from canvas import Canvas, strip  # noqa: E402
import chars  # noqa: E402
import world as W  # noqa: E402
import boat as B  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'apps', 'client', 'public', 'pixel')
MANIFEST = os.path.join(ROOT, 'apps', 'client', 'src', 'arena', 'pixel', 'manifest.ts')
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.dirname(MANIFEST), exist_ok=True)

entries: dict[str, dict] = {}


def save(key: str, frames: list[Canvas]):
    img = strip(frames)
    img.save(os.path.join(OUT, f'{key}.png'))
    entries[key] = {'w': frames[0].w, 'h': frames[0].h, 'frames': len(frames)}


# 角色
for name in chars.LOOKS:
    save(f'char-{name}', chars.frames(name))
save('cross', [chars.cross()])
save('pig', [W.pig(k) for k in range(4)])
save('tile-deck', [W.deck()])
save('boat-hull', [B.hull()])
save('boat-mast', [B.mast(False), B.mast(True)])
save('stairs', [W.stairs()])
save('stick-a', [chars.stick(False)])
save('stick-b', [chars.stick(True)])
# 黑影
save('shadow-fear', [W.fear(k) for k in range(3)])
save('shadow-rumor', [W.rumor(k) for k in range(3)])
save('shadow-apathy', [W.apathy(k) for k in range(3)])
save('shadow-grasp', [W.grasp(k) for k in range(3)])
save('shadow-anxiety', [W.anxiety(k) for k in range(3)])
save('shadow-rumination', [W.rumination(k) for k in range(3)])
save('shadow-loneliness', [W.loneliness(k) for k in range(3)])
save('shadow-billow', [W.billow(k) for k in range(3)])
save('dispel', [W.dispel(k) for k in range(4)])
# 地面
save('tile-grass', [W.grass(v) for v in range(4)])
save('tile-sand', [W.flat('sand', [('sand_d', 0.06), ('cream_d', 0.03)], 21)])
save('tile-pave', [W.pave()])
save('tile-water', [W.water(k) for k in range(2)])
save('tile-mud', [W.mud()])
# 障礙物
for key, fn in (('rock', W.rock), ('tree', W.tree), ('palm', W.palm), ('cypress', W.cypress), ('house', W.house), ('fence-h', W.fence_h),
                ('fence-v', W.fence_v), ('wall', W.wall), ('tower', W.tower), ('stall', W.stall), ('fountain', W.fountain), ('bridge', W.bridge),
                ('temple', W.temple), ('hill', W.hill)):
    save(key, [fn()])
# 陷阱與道具
save('thorns', [W.thorns(False), W.thorns(True)])
save('bread', [W.bread()])
save('bible', [W.bible()])
save('cushion', [W.cushion()])
save('campfire', [W.campfire(0), W.campfire(1)])
save('beacon', [W.beacon(False), W.beacon(True)])
save('lamp', [W.lamp_small()])
save('pebble', [W.pebble()])
for s in range(3):
    save(f'mote-{s}', [W.mote(s, k) for k in range(2)])
save('dark-shot', [W.dark_shot()])
save('bolt', [W.bolt()])
save('orb', [W.orb()])

# 選角色畫面的角色圖：待機的第一格，裁掉兩側留白，放大 4 倍（不靠瀏覽器縮放也清楚）
ROLE_IDS = ['villager', 'teacher', 'pastor', 'evangelist', 'apostle']
for rid in ROLE_IDS:
    frame = chars.frames(rid)[0].image().crop((4, 0, 28, 32))
    frame.resize((frame.width * 4, frame.height * 4), Image.NEAREST).save(os.path.join(OUT, f'role-{rid}.png'))

# 網頁的小圖示：天空、太陽、草地（原本的圖示畫成像素）
icon = Canvas(16, 16)
icon.rect(0, 0, 16, 16, 'sky')
icon.ellipse(8, 10, 4.5, 4.5, 'apricot')
icon.ellipse(8, 10, 4.5, 4.5, 'apricot')
icon.rect(0, 11, 16, 5, 'sage')
icon.rect(0, 11, 16, 1, 'sage_d')
for x, y in ((2, 13), (6, 14), (11, 13), (14, 15)):
    icon.set(x, y, 'grass_d')
for x in range(16):
    for y in range(16):
        if (x in (0, 15) and y in (0, 1, 14, 15)) or (y in (0, 15) and x in (0, 1, 14, 15)):
            icon.px[y][x] = None  # 圓角
icon.image().resize((64, 64), Image.NEAREST).save(os.path.join(ROOT, 'apps', 'client', 'public', 'favicon.png'))

# 總覽圖（檢查用，放大 3 倍）
sheet_w = 640
x = y = row_h = 0
placed = []
for key, e in entries.items():
    w = e['w'] * e['frames']
    if x + w > sheet_w:
        x, y, row_h = 0, y + row_h + 4, 0
    placed.append((key, x, y))
    x += w + 4
    row_h = max(row_h, e['h'])
sheet = Image.new('RGBA', (sheet_w, y + row_h + 4), (168, 200, 160, 255))
for key, px, py in placed:
    sheet.alpha_composite(Image.open(os.path.join(OUT, f'{key}.png')), (px, py))
sheet = sheet.resize((sheet.width * 3, sheet.height * 3), Image.NEAREST)
os.makedirs(os.path.join(ROOT, 'tools', 'art', 'pixel', 'preview'), exist_ok=True)
sheet.save(os.path.join(ROOT, 'tools', 'art', 'pixel', 'preview', 'overview.png'))

with open(MANIFEST, 'w', encoding='utf-8') as f:
    f.write('// 由 tools/art/pixel/build.py 產生，不要手改。\n')
    f.write('// 每一張點陣圖：一格的寬高（像素）與格數（橫排）。\n')
    f.write(f'export const PIXEL_ART = {json.dumps(entries, ensure_ascii=False, indent=2)} as const;\n')
    f.write('export type PixelKey = keyof typeof PIXEL_ART;\n')
print(f'{len(entries)} 張點陣圖 → {OUT}')
