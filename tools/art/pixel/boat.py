"""第二章的船：照一世紀加利利海的漁船（1986 年在 Ginosar 出土的「加利利船」）畫的。
- 長約 8.2 公尺、寬約 2.3 公尺：香柏木船板釘在橡木肋骨上，船頭尖、船尾圓。
- 船尾有一小塊甲板（放漁網的地方），耶穌就在船尾枕著枕頭睡覺（馬可福音 4:38）。
- 四個人划槳（左右各兩支，前後錯開），船尾右側一支舵槳；船中央一根桅桿、一面方帆。
- 暴風中帆捲起來綁在橫桁上；風浪平靜之後才張開。

單位是點陣格（遊戲裡一格 = 2 個世界單位）。甲板（可以走的範圍）必須和
packages/shared/src/arena/stages2.ts 的 DECK（2400 × 560 世界單位）一致。
"""
from __future__ import annotations
import math
from canvas import Canvas, noise

DECK_W, DECK_H = 1200, 280          # 甲板（可以走的範圍），格
LEFT, TOP = 150, 130                 # 甲板左上角在圖裡的位置（遊戲用這兩個數字擺放）
RIGHT, BOTTOM = 120, 150
W, H = LEFT + DECK_W + RIGHT, TOP + DECK_H + BOTTOM
CY = TOP + DECK_H / 2                # 船的中線
BOW_LEN, STERN_LEN = 140, 80         # 船頭往前尖出去、船尾往後圓出去的長度
GUNWALE = 8                          # 船舷的厚度
SIDE = 16                            # 看得到的船身外側（往下多畫一條）
STERN_DECK = 1095                    # 船尾甲板從這裡開始（甲板座標）


def half(x: float) -> float:
    """船身外緣到中線的距離（x 是甲板座標：0 = 甲板左緣）"""
    base = DECK_H / 2 + GUNWALE + 10
    if x < -BOW_LEN or x > DECK_W + STERN_LEN:
        return 0
    if x < 0:  # 船頭：細長、尖
        t = (x + BOW_LEN) / BOW_LEN
        return base * (t ** 0.65)
    if x > DECK_W:  # 船尾：圓
        t = (x - DECK_W) / STERN_LEN
        return base * math.sqrt(max(0.0, 1 - t * t))
    return base + 30 * math.sin(math.pi * x / DECK_W) ** 0.8  # 中間鼓起來，船身是長長的弧線


def hull() -> Canvas:
    c = Canvas(W, H)
    # 1. 看得到的船身外側：船底那一側往下多一條，香柏木的深色船板
    for x0 in range(-BOW_LEN, DECK_W + STERN_LEN + 1):
        h = half(x0)
        if h <= 0:
            continue
        x = LEFT + x0
        bottom = CY + h
        depth = SIDE * min(1.0, h / 40)
        for k in range(int(depth)):
            y = bottom + k
            col = 'hair' if k % 5 != 4 else 'hair_d'       # 一條一條橫的船板
            if noise(x // 9, k // 5, 3) > 0.93:
                col = 'brown_d'
            c.set(x, y, col)
    # 2. 船身：船舷一圈（深色）、裡面是船艙的地板
    for x0 in range(-BOW_LEN, DECK_W + STERN_LEN + 1):
        h = half(x0)
        if h <= 0:
            continue
        x = LEFT + x0
        for yy in range(int(CY - h), int(CY + h) + 1):
            d = h - abs(yy - CY)                             # 離船舷多遠
            if d < GUNWALE:
                col = 'brown_d' if d < 3 else 'hair'
                if d >= 3 and d < 4:
                    col = 'brown'                            # 船舷上緣的亮線
            else:
                # 地板：順著船身的長木板（香柏木），木板接縫錯開
                row = int((yy - CY + 400) // 9)
                col = 'brown'
                if (yy - CY + 400) % 9 == 0:
                    col = 'brown_d'
                elif (x0 + row * 53) % 140 == 0:
                    col = 'brown_d'
                elif noise(x0 // 2, row * 3 + (yy % 3), 7) > 0.985:
                    col = 'wood'                             # 木紋的亮點
                # 靠近船舷的地方暗一點（船艙是凹下去的）
                if d < GUNWALE + 6 and col == 'brown':
                    col = 'brown_d'
            c.set(x, yy, col)
    # 3. 肋骨（橡木）：每隔一段一條橫過船艙的深色木條，兩頭接到船舷
    for x0 in range(30, STERN_DECK - 20, 66):
        h = half(x0) - GUNWALE
        for yy in range(int(CY - h), int(CY + h) + 1):
            for k in range(4):
                if c.get(LEFT + x0 + k, yy) in ('wood', 'brown', 'brown_d'):
                    c.set(LEFT + x0 + k, yy, 'hair_d' if k == 3 else 'hair')
    # 4. 船尾甲板：墊高的一塊，木板橫著鋪，前緣一道陰影
    for x0 in range(STERN_DECK, DECK_W + STERN_LEN):
        h = half(x0) - GUNWALE
        if h <= 0:
            continue
        for yy in range(int(CY - h), int(CY + h) + 1):
            col = 'wood' if (x0 - STERN_DECK) % 10 else 'brown'
            if (x0 - STERN_DECK) % 10 and noise(x0 // 10, yy // 23, 11) > 0.8 and yy % 23 == 0:
                col = 'brown'
            c.set(LEFT + x0, yy, col)
    for x0 in range(STERN_DECK - 4, STERN_DECK):
        h = half(x0) - GUNWALE
        for yy in range(int(CY - h), int(CY + h) + 1):
            c.set(LEFT + x0, yy, 'hair_d' if x0 < STERN_DECK - 2 else 'brown_d')
    # 船頭的小甲板（三角形，放錨與繩子）
    for x0 in range(-BOW_LEN + 30, 26):
        h = half(x0) - GUNWALE
        for yy in range(int(CY - h), int(CY + h) + 1):
            if c.get(LEFT + x0, yy) in ('wood', 'brown', 'brown_d', 'hair', 'hair_d'):
                c.set(LEFT + x0, yy, 'wood' if (x0 + 400) % 10 else 'brown')
    for yy in range(int(CY - half(26)) + GUNWALE, int(CY + half(26)) - GUNWALE + 1):
        for k in range(3):
            c.set(LEFT + 26 + k, yy, 'hair_d' if k < 2 else 'brown_d')

    # 5. 船上的東西（都放在靠船舷的地方，不擋中間走路的視線）
    net(c, LEFT + 70, int(CY - half(70)) + GUNWALE + 4)         # 一堆漁網（船頭上側）
    net(c, LEFT + 980, int(CY + half(980)) - GUNWALE - 30, flip=True)
    basket(c, LEFT + 260, int(CY - half(260)) + GUNWALE + 6)     # 裝魚的籃子
    basket(c, LEFT + 800, int(CY + half(800)) - GUNWALE - 22)
    rope(c, LEFT + 45, int(CY + half(45)) - GUNWALE - 20)         # 一捲繩子
    rope(c, LEFT + 1180, int(CY - half(1180)) + GUNWALE + 8)
    anchor_stone(c, LEFT - 55, int(CY) - 6)                       # 船頭：石錨
    # 桅桿座（船中央）
    mx = LEFT + MAST_X
    c.rect(mx - 6, CY - 6, 12, 12, 'hair_d')
    c.rect(mx - 4, CY - 4, 8, 8, 'brown_d')

    # 6. 槳：左右各兩支，前後錯開；船尾右側（下）一支舵槳
    for x0, side in ((330, -1), (650, -1), (470, 1), (790, 1)):
        oar(c, LEFT + x0, CY + side * (half(x0) - 2), side)
    steering_oar(c, LEFT + DECK_W + 20, CY + half(DECK_W + 20) - 6)
    # 船頭柱、船尾柱
    c.rect(LEFT - BOW_LEN - 4, CY - 3, 8, 6, 'hair_d')
    c.rect(LEFT + DECK_W + STERN_LEN - 3, CY - 4, 6, 8, 'hair_d')
    c.outline()
    return c


MAST_X = 640  # 桅桿在甲板上的位置（格），船中央稍微偏前


def net(c: Canvas, x: int, y: int, flip=False):
    """一堆漁網：灰綠色的網眼，邊上掛著幾個浮子"""
    for yy in range(26):
        for xx in range(58):
            dx, dy = (xx - 29) / 29, (yy - 13) / 13
            if dx * dx + dy * dy > 1:
                continue
            col = 'olive' if (xx + yy) % 4 and (xx - yy) % 4 else 'olive_d'
            c.set(x + xx, y + yy, col)
    for k in range(5):
        c.rect(x + 6 + k * 11, y + (24 if not flip else 0), 3, 3, 'cream')


def basket(c: Canvas, x: int, y: int):
    """編織的籃子（裝魚）"""
    c.ellipse(x + 9, y + 9, 9, 8, 'apricot_d')
    for yy in range(y + 2, y + 17, 3):
        c.rect(x + 2, yy, 15, 1, 'brown')
    c.ellipse(x + 9, y + 7, 6, 4, 'brown_d')
    c.rect(x + 6, y + 6, 2, 1, 'stone')        # 籃子裡的魚
    c.rect(x + 10, y + 7, 3, 1, 'stone_l')


def rope(c: Canvas, x: int, y: int):
    """一捲繩子"""
    for r in (8, 6, 4):
        for a in range(0, 360, 8):
            c.set(x + 8 + r * math.cos(math.radians(a)), y + 8 + r * 0.7 * math.sin(math.radians(a)), 'sand_d' if r != 6 else 'sand')


def anchor_stone(c: Canvas, x: int, y: int):
    c.ellipse(x + 6, y + 6, 6, 5, 'stone_d')
    c.ellipse(x + 5, y + 5, 3, 2, 'stone')
    c.line(x + 11, y + 6, x + 22, y + 4, 'sand_d')


def oar(c: Canvas, x: float, y: float, side: int):
    """槳：從船舷的槳栓斜斜伸到水裡（往船尾的方向），末端是槳葉"""
    L = 86
    ex, ey = x + 34, y + side * L
    for k in range(-1, 2):
        c.line(x + k, y, ex + k, ey, 'wood')
    c.line(x - 2, y, ex - 2, ey, 'brown')
    # 槳葉
    for t in range(18):
        yy = ey + side * (t - 4)
        c.rect(ex - 4, yy, 9, 1, 'wood' if t % 6 else 'brown')
    c.rect(x - 2, y - 2, 5, 5, 'hair_d')        # 槳栓


def steering_oar(c: Canvas, x: float, y: float):
    """舵槳：比較粗、比較長，斜斜伸到船尾後下方"""
    ex, ey = x + 64, y + 84
    for k in range(-2, 2):
        c.line(x + k, y, ex + k, ey, 'wood')
    c.line(x - 3, y, ex - 3, ey, 'brown')
    for t in range(26):
        c.rect(ex - 6 + t // 6, ey - 4 + t, 12, 1, 'wood' if t % 7 else 'brown')
    c.rect(x - 4, y - 4, 8, 8, 'hair_d')


def mast(open_sail: bool) -> Canvas:
    """桅桿與方帆。open_sail=False：暴風中帆捲起來綁在橫桁上；True：風浪平靜之後張開"""
    w, h = 168, 250
    c = Canvas(w, h)
    cx = w // 2
    top = 8
    yard = 26
    # 桅桿
    c.rect(cx - 3, top, 6, h - top, 'hair')
    c.rect(cx - 3, top, 2, h - top, 'brown')
    c.rect(cx - 4, top - 4, 8, 5, 'hair_d')            # 桅頂
    if open_sail:
        # 方帆：亞麻布，縫線一條一條；下緣被風吹得鼓起來
        for x in range(10, w - 10):
            belly = 14 * math.sin(math.pi * (x - 10) / (w - 20))
            for y in range(yard + 3, int(yard + 112 + belly)):
                col = 'cream'
                if (x - 10) % 17 == 0:
                    col = 'cream_d'
                if (y - yard) % 28 == 0:
                    col = 'sand_d'                         # 收帆的繩
                if x < 16 or y > yard + 106 + belly:
                    col = 'cream_d'
                c.set(x, y, col)
    # 橫桁
    c.rect(4, yard, w - 8, 4, 'hair')
    c.rect(4, yard, w - 8, 1, 'brown')
    if not open_sail:
        # 捲起來的帆：一條圓滾滾的布捲，用繩子綁著
        for x in range(8, w - 8):
            c.rect(x, yard + 4, 1, 9, 'cream' if x % 16 not in (0, 1) else 'sand_d')
        c.rect(8, yard + 12, w - 16, 1, 'cream_d')
    c.outline()
    return c
