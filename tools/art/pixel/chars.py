"""角色的點陣圖：32×32，只畫朝右，朝左由遊戲翻轉。
每個角色 7 格：待機 2 格、走路 4 格、倒下 1 格。
角色是原創的一個人（不是聖經人物）；耶穌與古利奈人西門只在特別關卡出現，不能操控。
畫面不畫傷口與血；耶穌頭上只有一圈細細的荊棘冠冕。"""
from __future__ import annotations
from canvas import Canvas

# 腳底在 y = 30
GROUND = 30

LOOKS = {
    # ── 可以選的五個角色 ──
    'villager': dict(hair='hair', style='hat', hat='apricot', hat_d='apricot_d', robe='sage', robe_d='sage_d', long=False, pants='brown', acc=[]),
    'teacher': dict(hair='hair_d', style='short', robe='lav', robe_d='lav_d', long=True, pants='brown_d', acc=['glasses', 'book']),
    'pastor': dict(hair='hair_g', style='short', robe='blue', robe_d='blue_d', long=True, pants='brown_d', acc=['staff', 'sash_cream']),
    'evangelist': dict(hair='hair', style='messy', robe='coral', robe_d='coral_d', long=False, pants='brown_d', acc=['scarf', 'lantern']),
    'apostle': dict(hair='hair_d', style='wrap', wrap='cream_d', robe='olive', robe_d='olive_d', long=True, pants='brown', acc=['satchel', 'walkstaff']),
    # ── 沒有選角色時（測試用的舊造型） ──
    'p1': dict(hair='hair', style='short', robe='coral', robe_d='coral_d', long=False, pants='brown', acc=[]),
    'p2': dict(hair='hair_d', style='short', robe='sky', robe_d='sky_d', long=False, pants='brown', acc=[]),
    'p3': dict(hair='hair', style='messy', robe='lav', robe_d='lav_d', long=False, pants='brown', acc=[]),
    # ── 基督徒 NPC 與路旁的人 ──
    'elder': dict(hair='hair_w', style='short', robe='brown', robe_d='brown_d', long=True, pants='brown_d', acc=['beard_w']),
    'traveler': dict(hair='hair', style='hood', hood='sand_d', robe='sky', robe_d='sky_d', long=False, pants='brown', acc=['satchel']),
    'host': dict(hair='hair_d', style='short', robe='olive', robe_d='olive_d', long=True, pants='brown', acc=['apron', 'beard']),
    'weary': dict(hair='hair_d', style='messy', robe='stone', robe_d='stone_d', long=False, pants='brown_d', acc=[]),
    'welcome': dict(hair='hair', style='scarf', scarf='coral', robe='cream_d', robe_d='sand_d', long=True, pants='brown', acc=['apron']),
    'mourner-a': dict(hair='hair_d', style='scarf', scarf='lav', robe='lav_d', robe_d='sh_l', long=True, pants='brown_d', acc=[]),
    'mourner-b': dict(hair='hair', style='scarf', scarf='stone', robe='blue_d', long=True, robe_d='blue_d', pants='brown_d', acc=[]),
    'onlooker-merchant': dict(hair='hair_d', style='wrap', wrap='apricot', robe='coral_d', robe_d='roof_d', long=True, pants='brown', acc=['beard']),
    'onlooker-mother': dict(hair='hair', style='scarf', scarf='sage', robe='sand_d', robe_d='brown', long=True, pants='brown', acc=[]),
    'onlooker-shepherd': dict(hair='hair_d', style='hood', hood='brown', robe='sand', robe_d='sand_d', long=False, pants='brown_d', acc=['walkstaff']),
    'onlooker-youth': dict(hair='hair', style='short', robe='coral', robe_d='coral_d', long=False, pants='brown', acc=[]),
    # 押著耶穌走的羅馬士兵（馬可福音 15:16-20、約翰福音 19:16）：只站在路邊的人群裡，不動手、不畫武器揮舞
    'soldier': dict(hair='hair_d', style='helmet', robe='roof', robe_d='roof_d', long=False, pants='brown_d', acc=['spear']),
    # 第四章：帶著五個大麥餅、兩條魚的孩子（約翰福音 6:9）
    'boy': dict(hair='hair', style='messy', robe='sand', robe_d='sand_d', long=False, pants='brown', acc=['basket']),
    # 第五章（耶穌說的比喻）：回家的兒子——衣服破舊；等他回家的父親
    'prodigal': dict(hair='hair_d', style='messy', robe='stone_d', robe_d='brown_d', long=False, pants='brown_d', acc=['patch']),
    'father': dict(hair='hair_w', style='wrap', wrap='cream_d', robe='blue', robe_d='blue_d', long=True, pants='brown', acc=['beard_w', 'sash_cream']),
    # 第三章：住在墳塋裡的人（馬可福音 5:2）——頭髮亂、衣服破；好了之後坐著、穿上衣服（5:15）
    'possessed': dict(hair='hair_d', style='messy', robe='stone_d', robe_d='sh_l', long=False, pants='brown_d', acc=['patch', 'chain']),
    'healed': dict(hair='hair_d', style='short', robe='cream', robe_d='cream_d', long=True, pants='brown', acc=['beard']),
    'simon': dict(hair='hair_d', style='short', robe='sand', robe_d='sand_d', long=False, pants='brown', acc=['beard']),
    'jesus': dict(hair='hair', style='long', robe='cream', robe_d='cream_d', long=True, pants='brown', acc=['beard', 'sash_sky', 'crown']),
}

# 走路四格：(前腳位移, 後腳位移, 身體上下, 手臂擺動)
WALK = [(1, -1, 0, 1), (0, 0, -1, 0), (-1, 1, 0, -1), (0, 0, -1, 0)]


def body(look: dict, front: int, back: int, bob: int, swing: int) -> Canvas:
    c = Canvas(32, 32)
    L = look
    up = bob  # 身體上半部往上（負數）
    # 腿
    for lx, d in ((13, back), (17, front)):
        x = lx + d
        lift = -1 if d != 0 and lx == 17 and d > 0 else 0
        c.rect(x, 25 + up + lift, 2, 4 - lift, L['pants'])
        c.rect(x, 29 + lift, 2 + (1 if lx == 17 else 0), 1, 'brown_d')
    # 身體（長袍比較長、下襬比較寬）
    robe, robe_d = L['robe'], L['robe_d']
    c.rect(12, 15 + up, 8, 10 if not L['long'] else 12, robe)
    if L['long']:
        c.rect(11, 22 + up, 10, 5, robe)
    c.rect(19, 15 + up, 1, 12 if L['long'] else 10, robe_d)  # 右邊暗一點
    if L['long']:
        c.rect(20, 22 + up, 1, 5, robe_d)
        c.rect(11, 26 + up, 10, 1, robe_d)
    else:
        c.rect(12, 24 + up, 8, 1, robe_d)
    # 圍裙、腰帶
    if 'apron' in L['acc']:
        c.rect(14, 19 + up, 5, 7, 'cream')
    if 'sash_sky' in L['acc']:
        c.rect(12, 20 + up, 8, 1, 'sky')
        c.rect(14, 21 + up, 1, 3, 'sky')
    if 'sash_cream' in L['acc']:
        c.rect(12, 19 + up, 8, 1, 'cream')
    if 'satchel' in L['acc']:
        c.line(13, 15 + up, 18, 20 + up, 'brown_d')
        c.rect(11, 20 + up, 3, 3, 'wood')
    # 頭
    c.ellipse(16, 10 + up, 4.6, 4.6, 'skin')
    c.rect(19, 12 + up, 1, 1, 'skin_d')
    # 頭髮與頭上的東西
    style = L['style']
    hair = L['hair']
    if style in ('short', 'messy', 'long', 'hat'):
        c.ellipse(16, 8 + up, 4.8, 3.2, hair)
        c.rect(11, 8 + up, 2, 4, hair)  # 後腦勺
        if style == 'messy':
            for x, y in ((13, 4), (16, 4), (19, 5), (11, 6)):
                c.set(x, y + up, hair)
        if style == 'long':
            c.rect(11, 8 + up, 3, 8, hair)
            c.rect(12, 14 + up, 2, 3, hair)
    if style == 'hat':
        c.rect(9, 7 + up, 14, 1, L['hat'])
        c.rect(12, 4 + up, 8, 3, L['hat'])
        c.rect(12, 6 + up, 8, 1, L['hat_d'])
        c.rect(9, 8 + up, 14, 1, L['hat_d'])
    if style == 'wrap':
        c.ellipse(16, 7.5 + up, 5, 3.4, L['wrap'])
        c.rect(11, 8 + up, 2, 5, L['wrap'])
        c.rect(12, 9 + up, 9, 1, 'cream')
    if style == 'scarf':
        c.ellipse(16, 8 + up, 5, 3.6, L['scarf'])
        c.rect(11, 8 + up, 3, 9, L['scarf'])
        c.rect(19, 9 + up, 1, 5, L['scarf'])
    if style == 'helmet':
        c.ellipse(16, 7.5 + up, 5, 3.6, 'stone_d')
        c.rect(11, 8 + up, 2, 4, 'stone_d')
        c.rect(12, 9 + up, 9, 1, 'gold')
        c.rect(14, 2 + up, 5, 2, 'roof')  # 頭盔上的羽飾
    if style == 'hood':
        c.ellipse(16, 8.5 + up, 5.2, 4, L['hood'])
        c.rect(11, 8 + up, 3, 8, L['hood'])
        c.ellipse(17, 10.5 + up, 3.3, 3.3, 'skin')
    if 'crown' in L['acc']:
        # 細細的荊棘冠冕（只有一圈，沒有傷口）
        for x in range(12, 21):
            if x % 2 == 0:
                c.set(x, 6 + up, 'brown_d')
            else:
                c.set(x, 5 + up, 'brown_d')
    # 臉：兩個眼睛、腮紅
    c.set(15, 10 + up, 'ink')
    c.set(18, 10 + up, 'ink')
    c.set(19, 11 + up, 'coral')
    if 'glasses' in L['acc']:
        c.rect(14, 9 + up, 6, 1, 'ink')
        c.set(15, 10 + up, 'sky')
        c.set(18, 10 + up, 'sky')
        c.set(15, 11 + up, 'ink')
        c.set(18, 11 + up, 'ink')
    if 'beard' in L['acc'] or 'beard_w' in L['acc']:
        col = 'hair_w' if 'beard_w' in L['acc'] else hair
        c.rect(15, 13 + up, 5, 2, col)
        c.rect(16, 15 + up, 3, 1, col)
    if 'scarf' in L['acc']:
        c.rect(12, 14 + up, 8, 2, 'apricot')
        c.rect(12, 16 + up, 2, 3, 'apricot')
    # 手臂（前面那一隻）
    ax = 15 + swing
    c.rect(ax, 16 + up, 2, 6, robe_d)
    c.rect(ax, 22 + up, 2, 1, 'skin')
    # 手上拿的東西
    if 'book' in L['acc']:
        c.rect(ax + 1, 20 + up, 4, 3, 'cream')
        c.rect(ax + 1, 20 + up, 1, 3, 'roof')
    if 'staff' in L['acc']:
        c.rect(ax + 2, 9 + up, 1, 20, 'wood')
        c.rect(ax + 2, 8 + up, 3, 1, 'wood')
        c.set(ax + 4, 9 + up, 'wood')
    if 'spear' in L['acc']:
        c.rect(ax + 2, 6 + up, 1, 24, 'wood')
        c.rect(ax + 1, 4 + up, 3, 2, 'stone_d')
        c.set(ax + 2, 3 + up, 'stone_d')
    if 'basket' in L['acc']:
        # 小籃子：裡面有餅和魚
        c.rect(ax, 21 + up, 5, 3, 'wood')
        c.rect(ax + 1, 20 + up, 2, 1, 'apricot')
        c.set(ax + 3, 20 + up, 'sky')
    if 'chain' in L['acc']:
        # 被扯斷的鐵鍊（馬可福音 5:4）
        c.rect(12, 24 + up, 1, 1, 'stone_d')
        c.rect(13, 25 + up, 1, 1, 'stone')
        c.rect(14, 26 + up, 1, 1, 'stone_d')
    if 'patch' in L['acc']:
        # 破舊的衣服：補丁
        c.rect(13, 18 + up, 2, 2, 'sand_d')
        c.rect(17, 22 + up, 2, 2, 'sand')
    if 'walkstaff' in L['acc']:
        c.rect(ax + 2, 12 + up, 1, 18, 'wood')
    if 'lantern' in L['acc']:
        c.rect(ax + 1, 23 + up, 3, 3, 'gold')
        c.set(ax + 2, 22 + up, 'brown_d')
        c.set(ax + 2, 24 + up, 'cream')
    c.outline()
    return c


def frames(name: str) -> list[Canvas]:
    L = LOOKS[name]
    out = [body(L, 0, 0, 0, 0), body(L, 0, 0, -1, 0)]
    for f, b, bob, sw in WALK:
        out.append(body(L, f, b, bob, sw))
    # 倒下：躺在地上
    lying = out[0].rotated90()
    down = Canvas(32, 32)
    ys = [y for y in range(32) for x in range(32) if lying.px[y][x] is not None]
    xs = [x for y in range(32) for x in range(32) if lying.px[y][x] is not None]
    dy = GROUND - max(ys)
    dx = 16 - (min(xs) + max(xs)) // 2
    down.paste(lying, dx, dy)
    out.append(down)
    return out


def cross() -> Canvas:
    """十字架（扛在肩上的那一根，畫成斜的）"""
    c = Canvas(32, 40)
    c.line(4, 36, 26, 4, 'wood')
    c.line(5, 36, 27, 4, 'wood')
    c.line(6, 36, 28, 5, 'brown')
    c.line(10, 14, 26, 22, 'wood')
    c.line(10, 15, 26, 23, 'brown')
    c.outline()
    return c


def stick(arms_up: bool) -> Canvas:
    """遠處的人群：小小的剪影"""
    c = Canvas(8, 16)
    c.ellipse(4, 3, 2, 2, 'stone_d')
    c.rect(3, 5, 3, 6, 'stone_d')
    c.rect(3, 11, 1, 4, 'stone_d')
    c.rect(5, 11, 1, 4, 'stone_d')
    if arms_up:
        c.set(2, 4, 'stone_d'); c.set(1, 3, 'stone_d'); c.set(6, 4, 'stone_d'); c.set(7, 3, 'stone_d')
    else:
        c.rect(2, 6, 1, 4, 'stone_d'); c.rect(6, 6, 1, 4, 'stone_d')
    return c
