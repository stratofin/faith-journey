"""黑影、地面、障礙物、道具與小特效的點陣圖。
黑影只有抽象的形狀（尖刺的團、旋轉的雲、下垂的大團、小毛球），不像人、沒有手腳。"""
from __future__ import annotations
import math
from canvas import Canvas, noise

# ───────── 黑影（每種 3 格，微微變形） ─────────

def fear(k: int) -> Canvas:
    c = Canvas(16, 16)
    c.ellipse(8, 9, 5, 4.6, 'sh')
    spikes = [(2, 5), (5, 2), (9, 1), (13, 3), (14, 8), (2, 10)]
    for i, (x, y) in enumerate(spikes):
        j = (i + k) % 3 - 1
        c.line(8, 8, x + j * 0.5, y + (j if i % 2 else 0), 'sh')
    c.ellipse(8, 9, 3.5, 3, 'sh_m')
    c.set(6, 8, 'eye'); c.set(10, 8, 'eye')
    c.set(6, 9, 'eye'); c.set(10, 9, 'eye')
    c.outline('sh')
    return c


def rumor(k: int) -> Canvas:
    c = Canvas(24, 24)
    for i in range(3):
        a = k * 0.7 + i * 2.1
        c.ellipse(12 + math.cos(a) * 4, 12 + math.sin(a) * 3, 5.5, 4.5, 'sh')
    c.ellipse(12, 12, 6, 5, 'sh_m')
    c.ellipse(12, 11, 3, 2.2, 'sh_l')
    # 繞著轉的小點
    for i in range(3):
        a = k * 2.1 + i * 2.09
        c.set(12 + math.cos(a) * 10, 12 + math.sin(a) * 8, 'sh_l')
    c.rect(9, 13, 6, 1, 'sh')
    c.set(9, 11, 'eye'); c.set(14, 11, 'eye')
    c.outline('sh')
    return c


def apathy(k: int) -> Canvas:
    c = Canvas(40, 40)
    sag = [0, 1, 0][k]
    c.ellipse(20, 23 + sag, 15, 12, 'sh')
    c.ellipse(20, 30, 17, 6 - sag, 'sh')
    c.ellipse(20, 22 + sag, 11, 8, 'sh_m')
    # 半閉的眼睛
    for ex in (14, 24):
        c.rect(ex, 21 + sag, 4, 1, 'eye')
        c.rect(ex, 20 + sag, 4, 1, 'sh')
    c.ellipse(20, 17 + sag, 6, 2, 'sh_l')
    c.outline('sh')
    return c


def grasp(k: int) -> Canvas:
    c = Canvas(16, 16)
    c.ellipse(8, 8, 4.5, 4.5, 'sh')
    for i in range(5):
        a = i * 1.257 + k * 0.4
        c.line(8, 8, 8 + math.cos(a) * 7, 8 + math.sin(a) * 7, 'sh_m')
    c.ellipse(8, 8, 3, 3, 'sh_m')
    c.set(7, 7, 'eye'); c.set(9, 7, 'eye')
    c.outline('sh')
    return c


def dispel(k: int) -> Canvas:
    """黑影散去：變成往外飛的光點"""
    c = Canvas(24, 24)
    r = 3 + k * 3
    for i in range(8):
        a = i * 0.785 + k * 0.2
        x, y = 12 + math.cos(a) * r, 12 + math.sin(a) * r
        c.set(x, y, 'cream')
        if k < 2:
            c.set(x + 1, y, 'apricot')
    if k == 0:
        c.ellipse(12, 12, 3, 3, 'sh_l')
    return c

# ───────── 地面（32×32，可以接起來） ─────────

def grass(v: int) -> Canvas:
    c = Canvas(32, 32)
    c.rect(0, 0, 32, 32, 'grass')
    for y in range(32):
        for x in range(32):
            n = noise(x, y, v)
            if n > 0.93:
                c.set(x, y, 'grass_d')
            elif n < 0.05:
                c.set(x, y, 'grass_l')
    # 草叢與小花
    for i in range(3 + v):
        x = int(noise(i, v, 7) * 28) + 2
        y = int(noise(v, i, 9) * 26) + 3
        c.set(x, y, 'grass_d'); c.set(x + 1, y - 1, 'grass_d'); c.set(x + 2, y, 'grass_d')
    if v in (1, 3):
        x = int(noise(v, 3, 11) * 26) + 3
        y = int(noise(3, v, 13) * 26) + 3
        flower = 'cream' if v == 1 else 'apricot'
        c.set(x, y, flower); c.set(x + 1, y, flower); c.set(x, y + 1, flower); c.set(x + 1, y + 1, 'coral' if v == 3 else flower)
    return c


def flat(base: str, dots: list[tuple[str, float]], seed: int) -> Canvas:
    c = Canvas(32, 32)
    c.rect(0, 0, 32, 32, base)
    for y in range(32):
        for x in range(32):
            n = noise(x, y, seed)
            acc = 0.0
            for col, p in dots:
                acc += p
                if n < acc:
                    c.set(x, y, col)
                    break
    return c


def pave() -> Canvas:
    c = Canvas(32, 32)
    c.rect(0, 0, 32, 32, 'pave')
    for y in (0, 16):
        c.rect(0, y, 32, 1, 'sand_d')
    for x, y in ((0, 0), (16, 0), (8, 16), (24, 16)):
        c.rect(x, y, 1, 16, 'sand_d')
    for y in range(32):
        for x in range(32):
            if noise(x, y, 31) < 0.04 and c.get(x, y) == 'pave':
                c.set(x, y, 'stone_l')
    return c


def water(k: int) -> Canvas:
    c = Canvas(32, 32)
    c.rect(0, 0, 32, 32, 'water')
    for i in range(5):
        x = (i * 13 + k * 5) % 30
        y = (i * 7 + 3) % 30
        c.rect(x, y, 4, 1, 'water_l')
    return c


def mud() -> Canvas:
    c = Canvas(32, 32)
    c.rect(0, 0, 32, 32, 'brown')
    for y in range(32):
        for x in range(32):
            n = noise(x, y, 41)
            if n < 0.12:
                c.set(x, y, 'brown_d')
            elif n > 0.95:
                c.set(x, y, 'wood')
    return c

# ───────── 障礙物 ─────────

def rock() -> Canvas:
    c = Canvas(44, 32)
    c.ellipse(22, 19, 20, 12, 'stone')
    c.ellipse(16, 14, 10, 7, 'stone_l')
    c.ellipse(26, 24, 15, 5, 'stone_d', only_on=True)
    c.set(29, 13, 'stone_l'); c.set(30, 13, 'stone_l')
    c.outline()
    return c


def tree() -> Canvas:
    c = Canvas(64, 80)
    c.rect(28, 50, 8, 26, 'brown')
    c.rect(33, 50, 3, 26, 'brown_d')
    c.rect(24, 74, 16, 3, 'brown_d')
    for cx, cy, r in ((32, 30, 24), (18, 40, 14), (46, 40, 14), (32, 16, 16)):
        c.ellipse(cx, cy, r, r * 0.9, 'sage_d')
    for cx, cy, r in ((28, 26, 18), (20, 38, 10), (42, 36, 10), (30, 14, 11)):
        c.ellipse(cx, cy, r, r * 0.85, 'sage')
    for cx, cy, r in ((24, 20, 6), (36, 26, 4), (18, 34, 4)):
        c.ellipse(cx, cy, r, r * 0.8, 'sage_l')
    c.outline()
    return c


def palm() -> Canvas:
    c = Canvas(64, 80)
    for y in range(26, 76):
        x = 31 + int(math.sin(y / 14) * 3)
        c.rect(x, y, 4, 1, 'wood' if y % 4 else 'brown')
    for a in (-2.6, -2.0, -1.2, -0.5, 0.1):
        for t in range(1, 24):
            x = 32 + math.cos(a) * t
            y = 24 + math.sin(a) * t + (t * t) / 40
            c.ellipse(x, y, 2.2, 1.6, 'sage_d' if t > 14 else 'sage')
    c.outline()
    return c


def cypress() -> Canvas:
    c = Canvas(24, 72)
    c.rect(10, 62, 4, 9, 'brown')
    c.ellipse(12, 36, 9, 30, 'olive_d')
    c.ellipse(10, 32, 6, 24, 'olive')
    c.outline()
    return c


def house() -> Canvas:
    c = Canvas(104, 92)
    # 牆
    c.rect(8, 40, 88, 48, 'cream_d')
    c.rect(8, 84, 88, 4, 'sand_d')
    for y in range(44, 84, 8):
        for x in range(8 + (y // 8 % 2) * 6, 96, 12):
            c.set(x, y, 'sand_d')
    # 屋頂
    for i in range(34):
        c.rect(2 + i, 40 - i, 100 - 2 * i, 1, 'roof' if (i // 4) % 2 == 0 else 'roof_d')
    c.rect(0, 40, 104, 3, 'roof_d')
    # 門窗、提燈、晾著的布
    c.rect(44, 60, 16, 28, 'wood')
    c.rect(44, 60, 16, 2, 'brown_d')
    c.set(56, 74, 'gold')
    for wx in (18, 70):
        c.rect(wx, 54, 14, 12, 'sky_d')
        c.rect(wx + 6, 54, 2, 12, 'wood')
        c.rect(wx, 59, 14, 2, 'wood')
    c.rect(64, 50, 2, 6, 'brown_d')
    c.rect(63, 56, 4, 4, 'gold')
    c.line(88, 44, 100, 50, 'brown_d')
    c.rect(92, 46, 4, 6, 'coral')
    c.outline()
    return c


def fence_h() -> Canvas:
    c = Canvas(16, 16)
    c.rect(1, 2, 3, 13, 'wood')
    c.rect(0, 5, 16, 2, 'wood')
    c.rect(0, 10, 16, 2, 'brown')
    c.outline()
    return c


def fence_v() -> Canvas:
    c = Canvas(12, 16)
    c.rect(4, 0, 3, 16, 'wood')
    c.rect(6, 0, 1, 16, 'brown')
    c.outline()
    return c


def wall() -> Canvas:
    c = Canvas(32, 40)
    c.rect(0, 8, 32, 32, 'stone')
    c.rect(0, 2, 32, 6, 'stone_l')
    for x in range(0, 32, 8):
        c.rect(x, 0, 5, 3, 'stone_l')
    for y in range(12, 40, 7):
        c.rect(0, y, 32, 1, 'stone_d')
        for x in range((y // 7 % 2) * 6, 32, 12):
            c.rect(x, y, 1, 7, 'stone_d')
    c.outline()
    return c


def tower() -> Canvas:
    c = Canvas(56, 96)
    c.rect(6, 20, 44, 72, 'stone')
    c.rect(2, 12, 52, 10, 'stone_l')
    for x in range(2, 54, 10):
        c.rect(x, 4, 6, 8, 'stone_l')
    for y in range(28, 92, 8):
        c.rect(6, y, 44, 1, 'stone_d')
    c.rect(20, 60, 16, 32, 'sh_m')
    c.ellipse(28, 60, 8, 6, 'sh_m')
    c.rect(24, 34, 8, 12, 'sh_m')
    c.outline()
    return c


def stall() -> Canvas:
    c = Canvas(56, 48)
    c.rect(6, 22, 3, 24, 'wood')
    c.rect(47, 22, 3, 24, 'wood')
    for x in range(2, 54, 6):
        c.rect(x, 12, 6, 10, 'coral' if (x // 6) % 2 else 'cream')
    c.rect(2, 22, 52, 2, 'coral_d')
    c.rect(6, 32, 44, 12, 'wood')
    for x, col in ((12, 'apricot'), (20, 'coral'), (28, 'sage'), (36, 'apricot'), (42, 'lav')):
        c.ellipse(x, 31, 3, 2.5, col)
    c.outline()
    return c


def fountain() -> Canvas:
    c = Canvas(56, 48)
    c.ellipse(28, 34, 26, 12, 'stone')
    c.ellipse(28, 33, 21, 8, 'water')
    c.rect(25, 14, 6, 20, 'stone')
    c.ellipse(28, 14, 8, 3, 'stone_l')
    for x, y in ((24, 10), (32, 10), (20, 16), (36, 16)):
        c.set(x, y, 'water_l')
    c.outline()
    return c


def bridge() -> Canvas:
    c = Canvas(80, 48)
    c.rect(0, 12, 80, 26, 'stone')
    for x in range(0, 80, 10):
        c.rect(x, 12, 1, 26, 'stone_d')
    c.rect(0, 8, 80, 4, 'stone_l')
    c.rect(0, 38, 80, 4, 'stone_l')
    c.outline()
    return c


def temple() -> Canvas:
    c = Canvas(160, 104)
    c.rect(10, 40, 140, 60, 'stone_l')
    c.rect(0, 96, 160, 6, 'stone')
    for x in range(18, 150, 18):
        c.rect(x, 46, 6, 50, 'cream')
        c.rect(x + 5, 46, 1, 50, 'stone')
    for i in range(32):
        c.rect(6 + i * 2, 40 - i, 148 - i * 4, 1, 'stone')
    c.rect(0, 38, 160, 4, 'stone_d')
    c.outline()
    return c


def hill() -> Canvas:
    c = Canvas(192, 96)
    c.ellipse(96, 96, 94, 70, 'sand_d')
    c.ellipse(90, 92, 80, 58, 'sand')
    c.ellipse(96, 30, 22, 8, 'apricot')
    c.ellipse(96, 30, 12, 4, 'cream')
    c.outline()
    return c

# ───────── 陷阱與道具 ─────────

def thorns(on: bool) -> Canvas:
    c = Canvas(56, 48)
    c.ellipse(28, 34, 26, 12, 'brown_d' if on else 'brown')
    for i in range(14):
        x = 6 + (i * 37) % 44
        y = 26 + (i * 13) % 16
        h = 10 if on else 3
        c.line(x, y, x - 2, y - h, 'olive_d')
        c.line(x, y, x + 3, y - h + 2, 'olive_d')
        if on:
            c.set(x - 2, y - h, 'cream')
    c.outline()
    return c


def bread() -> Canvas:
    c = Canvas(16, 12)
    c.ellipse(8, 7, 7, 4.5, 'apricot_d')
    c.ellipse(7, 6, 5, 3, 'apricot')
    c.line(4, 6, 6, 4, 'cream'); c.line(8, 6, 10, 4, 'cream')
    c.outline()
    return c


def bible() -> Canvas:
    c = Canvas(16, 14)
    c.rect(2, 2, 12, 10, 'roof_d')
    c.rect(3, 3, 10, 8, 'roof')
    c.rect(2, 11, 12, 1, 'cream')
    c.rect(7, 4, 2, 6, 'gold')
    c.rect(5, 6, 6, 2, 'gold')
    c.outline()
    return c


def cushion() -> Canvas:
    c = Canvas(20, 12)
    c.ellipse(10, 6, 9, 4.5, 'coral')
    c.ellipse(9, 5, 6, 2.5, 'cream')
    c.outline()
    return c


def beacon(on: bool) -> Canvas:
    c = Canvas(24, 48)
    c.rect(10, 16, 4, 28, 'wood')
    c.rect(6, 44, 12, 3, 'brown_d')
    c.rect(6, 6, 12, 11, 'brown_d')
    c.rect(8, 8, 8, 7, 'gold' if on else 'stone')
    if on:
        c.rect(10, 9, 4, 4, 'cream')
    c.rect(9, 3, 6, 3, 'brown_d')
    c.outline()
    return c


def lamp_small() -> Canvas:
    c = Canvas(12, 24)
    c.rect(5, 8, 2, 14, 'wood')
    c.rect(3, 22, 6, 2, 'brown_d')
    c.rect(3, 2, 6, 6, 'brown_d')
    c.rect(4, 3, 4, 4, 'gold')
    c.outline()
    return c


def pebble() -> Canvas:
    c = Canvas(8, 8)
    c.ellipse(4, 4, 3, 2.6, 'stone_d')
    c.set(3, 3, 'stone_l')
    c.outline()
    return c


def mote(size: int, k: int) -> Canvas:
    """光點：散去的黑影留下的小光；值越多越大"""
    s = {0: 6, 1: 10, 2: 14}[size]
    c = Canvas(s, s)
    r = s / 2 - 0.5 - (0.5 if k else 0)
    c.ellipse(s / 2, s / 2, r, r, 'gold')
    c.ellipse(s / 2, s / 2, max(1, r - 1.5), max(1, r - 1.5), 'apricot')
    c.set(s // 2 - 1, s // 2 - 1, 'cream')
    if size > 0:
        c.set(s // 2, s // 2 - 1, 'cream')
    return c


def dark_shot() -> Canvas:
    c = Canvas(12, 12)
    c.ellipse(6, 6, 5, 5, 'sh_m')
    c.ellipse(6, 6, 3, 3, 'sh')
    return c


def bolt() -> Canvas:
    c = Canvas(14, 6)
    c.rect(1, 2, 10, 2, 'apricot')
    c.rect(6, 1, 6, 4, 'cream')
    c.set(12, 2, 'cream'); c.set(12, 3, 'cream')
    return c


def orb() -> Canvas:
    c = Canvas(12, 12)
    c.ellipse(6, 6, 5, 5, 'apricot')
    c.ellipse(6, 6, 3, 3, 'cream')
    return c


def campfire(k: int) -> Canvas:
    """營火：出發與回來的地方。兩格火光交替"""
    c = Canvas(32, 32)
    # 圍著的石頭
    for x, y in ((6, 25), (11, 27), (17, 28), (23, 27), (27, 24), (9, 22), (25, 21)):
        c.ellipse(x, y, 2.6, 2, 'stone')
    # 木柴
    c.line(8, 26, 24, 20, 'brown')
    c.line(8, 20, 24, 26, 'brown_d')
    # 火
    h = 12 if k == 0 else 14
    c.ellipse(16, 22 - h / 2, 6, h / 2, 'coral')
    c.ellipse(16, 23 - h / 3, 4, h / 3, 'gold')
    c.ellipse(16, 24 - h / 5, 2, h / 5, 'cream')
    c.set(13 + k * 5, 22 - h - 1, 'gold')
    c.outline()
    return c


# ───────── 前期的三種黑影（抽象的形狀，不像人） ─────────

def anxiety(k: int) -> Canvas:
    """焦慮：小小一團亂線，眼睛睜很大，旁邊一滴汗"""
    c = Canvas(16, 16)
    jit = [(0, 0), (1, -1), (-1, 1)][k]
    c.ellipse(8 + jit[0] * 0.5, 9 + jit[1] * 0.5, 4.6, 4.2, 'sh')
    for i in range(7):
        a = i * 0.9 + k * 0.6
        c.line(8, 9, 8 + math.cos(a) * (6 + (i % 2)), 9 + math.sin(a) * (6 - (i % 2)), 'sh_m')
    c.ellipse(8, 9, 3, 2.6, 'sh_m')
    for ex in (6, 10):
        c.rect(ex, 7, 1, 2, 'eye')
    c.set(13, 4 + (k % 2), 'sky')
    c.set(13, 5 + (k % 2), 'sky')
    c.outline('sh')
    return c


def rumination(k: int) -> Canvas:
    """內耗：一圈一圈繞著自己轉的漩渦，眼睛看著自己"""
    c = Canvas(24, 24)
    c.ellipse(12, 12, 8, 7.5, 'sh')
    for t in range(0, 60):
        a = t * 0.32 + k * 0.9
        r = 1.5 + t * 0.11
        c.set(12 + math.cos(a) * r, 12 + math.sin(a) * r * 0.95, 'sh_l' if t % 3 else 'sh_m')
    c.set(10, 11, 'eye')
    c.set(13, 11, 'eye')
    c.set(11, 12, 'sh')
    c.outline('sh')
    return c


def loneliness(k: int) -> Canvas:
    """孤獨：一團縮著的、淡淡的影子，低著頭"""
    c = Canvas(32, 32)
    sag = [0, 1, 0][k]
    c.ellipse(16, 20 + sag, 11, 9, 'sh')
    c.ellipse(16, 26, 13, 4, 'sh')
    c.ellipse(14, 18 + sag, 7, 5, 'sh_m')
    c.ellipse(13, 15 + sag, 3, 1.5, 'sh_l')
    # 低垂的眼睛
    c.rect(11, 21 + sag, 2, 1, 'eye')
    c.rect(16, 21 + sag, 2, 1, 'eye')
    c.outline('sh')
    return c


# ───────── 第三章：山坡上的豬（馬可福音 5:11） ─────────

def pig(k: int) -> Canvas:
    """豬：側面、朝右。0、1 低頭吃東西，2、3 跑（腳前後交替）"""
    c = Canvas(24, 18)
    run = k >= 2
    head_y = 10 if not run else 8
    # 身體
    c.ellipse(11, 10, 7.5, 4.8, 'coral')
    c.ellipse(10, 9, 5.5, 2.4, 'sh_l' if False else 'cream')
    c.ellipse(11, 12, 7, 2.2, 'roof')
    # 頭與鼻子
    c.ellipse(18, head_y + (1 if k == 1 else 0), 3.6, 3.2, 'coral')
    c.rect(21, head_y + (1 if k == 1 else 0), 2, 2, 'roof')
    c.set(18, head_y - 1 + (1 if k == 1 else 0), 'ink')
    c.set(17, head_y - 3, 'roof')  # 耳朵
    # 尾巴
    c.set(3, 8, 'roof')
    c.set(2, 7, 'roof')
    # 腳
    legs = [(6, 0), (9, 0), (13, 0), (16, 0)] if not run else ([(5, 1), (9, -1), (13, 1), (17, -1)] if k == 2 else [(7, -1), (8, 1), (14, -1), (15, 1)])
    for x, d in legs:
        c.rect(x + d, 14, 2, 3, 'roof')
    c.outline()
    return c


# ───────── 第二章：船 ─────────

def deck() -> Canvas:
    """甲板：一條一條的木板"""
    c = Canvas(32, 32)
    c.rect(0, 0, 32, 32, 'wood')
    for y in range(0, 32, 8):
        c.rect(0, y, 32, 1, 'brown')
        off = 0 if (y // 8) % 2 == 0 else 16
        c.rect((off + 10) % 32, y + 1, 1, 7, 'brown')
        c.rect((off + 26) % 32, y + 1, 1, 7, 'brown')
        c.set((off + 4) % 32, y + 4, 'brown_d')
    return c


def billow(k: int) -> Canvas:
    """風浪（第二章）：一團捲起來的暗色浪頭，上面一道白色浪花，兩隻眼睛"""
    c = Canvas(32, 32)
    rise = [0, -1, 0][k]
    c.ellipse(16, 22 + rise, 13, 8, 'sh')
    c.ellipse(20, 15 + rise, 8, 7, 'sh')
    c.ellipse(24, 11 + rise, 4, 3, 'sh_m')
    # 浪花
    for x, y in ((18, 8), (21, 7), (24, 7), (27, 9), (15, 11)):
        c.set(x, y + rise, 'cream')
    c.rect(20, 8 + rise, 6, 1, 'cream')
    c.rect(12, 21 + rise, 2, 1, 'eye')
    c.rect(18, 21 + rise, 2, 1, 'eye')
    c.outline('sh')
    return c


def stairs() -> Canvas:
    """無限巴別：往上一層的石階（往畫面上方一階一階變窄），最上面透出光"""
    c = Canvas(56, 56)
    # 光（從上面透下來）
    c.ellipse(28, 9, 13, 6, 'apricot')
    c.ellipse(28, 9, 8, 3, 'cream')
    steps = 6
    for i in range(steps):
        w = 50 - i * 6
        y = 50 - i * 7
        x = 28 - w // 2
        c.rect(x, y - 6, w, 6, 'stone_l' if i % 2 == 0 else 'stone')
        c.rect(x, y - 1, w, 1, 'stone_d')                 # 每一階的影子
        c.rect(x, y - 6, w, 1, 'cream_d')                 # 每一階的亮邊
    # 兩側的石欄
    for i in range(steps):
        w = 50 - i * 6
        y = 50 - i * 7
        c.rect(28 - w // 2 - 2, y - 7, 2, 8, 'stone_d')
        c.rect(28 + w // 2, y - 7, 2, 8, 'stone_d')
    c.outline()
    return c
