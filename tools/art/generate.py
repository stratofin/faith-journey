#!/usr/bin/env python3
"""產生遊戲用的手繪風 SVG 圖檔，輸出到 apps/client/public/art/。

用法：python3 tools/art/generate.py
修改角色或道具後重新執行即可，不需要安裝任何套件。

尺寸約定：
- 圖稿以「美術單位」繪製，角色身高 289 單位。遊戲中 1 世界單位 = 1 / ART_SCALE 美術單位。
- 每張圖以 RASTER 倍率輸出（瀏覽器載入時點陣化），在高解析度手機與投影畫面上都夠清楚。
"""
import os
from chars import EYES, MOUTH, OUT, S, cast, defs, eyes_layer, mouth_layer

HERE = os.path.dirname(os.path.abspath(__file__))
DEST = os.path.join(HERE, '..', '..', 'apps', 'client', 'public', 'art')
RASTER = 1.5

def write(name, vb, content, raster=RASTER):
    x, y, w, h = vb
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w * raster:g}" height="{h * raster:g}" '
           f'viewBox="{x} {y} {w} {h}">{defs()}{content}</svg>')
    with open(os.path.join(DEST, name + '.svg'), 'w', encoding='utf-8') as f:
        f.write(svg)

# ── 角色：畫布比 200×300 四周多留 20，容納髮髻、手杖與手繪抖動 ──
CHAR_VB = (-20, -20, 240, 330)
ROLES = ['villager', 'teacher', 'pastor', 'evangelist', 'apostle']
PLAYERS = ['p1', 'p2', 'p3'] + ROLES
NPCS = ['welcome', 'host', 'elder', 'traveler', 'weary']

# 遊戲中的角色是分層的：身體不畫五官，另外疊「眼睛」「嘴」兩層，才能眨眼、說話、換表情。
# 玩家再把雙腿與雙臂拆開，才能走路、跳躍、擺手。
full = cast('full', with_face=False)
for k in NPCS:
    write(k, CHAR_VB, full[k])
upper = cast('upper', with_face=False, with_arms=False)
carry = cast('upper', 'carry', with_face=False)
for k in PLAYERS:
    write(f'{k}-upper', CHAR_VB, upper[k])
    write(f'{k}-carry', CHAR_VB, carry[k])
for part in ['legL', 'legR', 'armL', 'armR']:
    c = cast(part)
    for k in PLAYERS:
        write(f'{k}-{part}', CHAR_VB, c[k])
# 選角色畫面用的全身像（有五官的完整一張圖）
portrait = cast('full')
for k in ROLES:
    write(f'role-{k}', CHAR_VB, portrait[k])
for kind in EYES:
    write(f'eyes-{kind}', CHAR_VB, eyes_layer(kind))
for kind in MOUTH:
    write(f'mouth-{kind}', CHAR_VB, mouth_layer(kind))

# ── 道具：每張圖的底邊中央對齊地面 ──
def g(inner):
    return f'<g filter="url(#hand)">{inner}</g>'

# 聚集點的樹：樹下掛著提燈。人在這裡聚集，所以畫的是樹，不是建築
write('tree', (0, 0, 460, 500), g(
    f'<path d="M212,496 L218,250 L244,250 L250,496Z" fill="#8A6A55" {S}/>'
    f'<path d="M222,330 q8,-30 0,-60" fill="none" stroke="{OUT}" stroke-width="2.4" opacity=".5"/>'
    f'<circle cx="232" cy="150" r="138" fill="#8FB58A" {S}/>'
    f'<circle cx="110" cy="236" r="88" fill="#9CC096" {S}/>'
    f'<circle cx="352" cy="230" r="96" fill="#9CC096" {S}/>'
    f'<path d="M150,110 q40,-50 110,-36" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".25"/>'
    f'<path d="M330,320 v54" stroke="{OUT}" stroke-width="3"/>'
    f'<circle cx="330" cy="404" r="44" fill="#F5D58A" opacity=".3"/>'
    f'<path d="M312,374 h36 l8,50 h-52Z" fill="#F5D58A" {S}/><path d="M308,374 h44" {S}/>'))

write('cushion', (0, 0, 120, 40), g(
    f'<path d="M14,36 q-8,-22 10,-26 h72 q18,4 10,26Z" fill="#EFA89B" {S}/>'
    f'<path d="M30,18 h60" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".35"/>'))

write('board', (0, 0, 220, 300), g(
    f'<path d="M100,296 L104,150 L118,150 L122,296Z" fill="#8A6A55" {S}/>'
    f'<path d="M14,22 h192 q8,0 8,8 v122 q0,8 -8,8 h-192 q-8,0 -8,-8 v-122 q0,-8 8,-8Z" fill="#E8D2A8" {S}/>'
    f'<path d="M36,44 h96 v84 h-96Z" fill="#FFFBF2" {S}/><path d="M48,66 h70 M48,84 h70 M48,102 h44" stroke="{OUT}" stroke-width="2.6" stroke-linecap="round" opacity=".6"/>'
    f'<circle cx="84" cy="46" r="6" fill="#EFA89B" {S}/>'
    f'<path d="M148,60 h40 v50 h-40Z" fill="#CFE8F2" {S}/><circle cx="168" cy="62" r="6" fill="#F5D58A" {S}/>'))

write('well', (0, 0, 240, 290), g(
    f'<path d="M40,286 L44,96 M196,286 L200,96" stroke="#8A6A55" stroke-width="12" stroke-linecap="round"/>'
    f'<path d="M40,286 L44,96 M196,286 L200,96" fill="none" stroke="{OUT}" stroke-width="2" opacity=".0"/>'
    f'<path d="M14,100 L120,20 L226,100 Q120,84 14,100Z" fill="#EFA89B" {S}/>'
    f'<path d="M120,96 v70" stroke="{OUT}" stroke-width="3"/><path d="M104,166 h32 l-4,30 h-24Z" fill="#C99A6B" {S}/>'
    f'<path d="M26,196 h188 q8,0 8,8 v80 h-204 v-80 q0,-8 8,-8Z" fill="#E6DCCB" {S}/>'
    f'<path d="M18,236 h204 M70,198 v38 M150,198 v38 M110,236 v48 M190,236 v48 M40,236 v48" stroke="{OUT}" stroke-width="2.4" opacity=".45"/>'))

write('basket', (0, 0, 130, 110), g(
    f'<circle cx="46" cy="42" r="24" fill="#E8B878" {S}/><circle cx="84" cy="40" r="24" fill="#EBC08A" {S}/>'
    f'<path d="M36,36 q10,-10 20,0 M74,34 q10,-10 20,0" fill="none" stroke="{OUT}" stroke-width="2.4" opacity=".6" stroke-linecap="round"/>'
    f'<path d="M12,52 h106 l-10,48 q-2,8 -10,8 h-66 q-8,0 -10,-8Z" fill="#D9A45E" {S}/>'
    f'<path d="M18,70 h94 M22,88 h86 M44,54 l4,52 M66,54 v54 M88,54 l-4,52" stroke="{OUT}" stroke-width="2.2" opacity=".45"/>'))

write('signpost', (0, 0, 230, 300), g(
    f'<path d="M100,296 L104,60 L118,60 L122,296Z" fill="#8A6A55" {S}/>'
    f'<path d="M30,50 h130 l44,36 l-44,36 h-130 q-8,0 -8,-8 v-56 q0,-8 8,-8Z" fill="#F5D58A" {S}/>'
    f'<path d="M60,86 h84 M126,70 l20,16 l-20,16" fill="none" stroke="{OUT}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'))

# 石階：整張圖剛好等於碰撞範圍（世界 110×60 → 美術單位約 290×158）
write('stone', (0, 0, 290, 158), g(
    f'<path d="M22,4 h246 q18,0 18,18 v132 h-282 v-132 q0,-18 18,-18Z" fill="#E6DCCB" {S}/>'
    f'<path d="M4,62 h282 M4,112 h282 M96,6 v56 M200,6 v56 M52,62 v50 M150,62 v50 M240,62 v50 M96,112 v42 M200,112 v42" stroke="{OUT}" stroke-width="2.4" opacity=".4"/>'
    f'<path d="M10,6 q40,-10 90,2 q-30,14 -90,-2Z" fill="#A8C8A0" {S}/><path d="M190,4 q40,-8 80,2 q-30,12 -80,-2Z" fill="#A8C8A0" {S}/>'))

# ───────── 場景 ─────────
# 山丘與地面是可以左右接續的長條圖。接縫處的輪廓都落在看不到的位置（山腳、或完全水平的地面線）。
SOFT = f'stroke="{OUT}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"'

def tufts(points, color='#6F9A6B', h=18):
    return ''.join(f'<path d="M{x},{y} q-3,-{h} -8,-{h+4} M{x+6},{y} q0,-{h+6} 2,-{h+10} M{x+12},{y} q4,-{h-2} 10,-{h}" fill="none" stroke="{color}" stroke-width="3" stroke-linecap="round"/>' for x, y in points)

def bush(x, y, r, color):
    return (f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}" {SOFT}/><circle cx="{x + r * 1.1}" cy="{y + r * 0.25}" r="{r * 0.75}" fill="{color}" {SOFT}/>'
            f'<circle cx="{x - r * 1.0}" cy="{y + r * 0.3}" r="{r * 0.7}" fill="{color}" {SOFT}/>')

def pine(x, y, h, color):
    return (f'<path d="M{x - 4},{y} v-{h * 0.3} h8 v{h * 0.3}Z" fill="#8A6A55" {SOFT}/>'
            f'<path d="M{x},{y - h} L{x + h * 0.32},{y - h * 0.25} L{x - h * 0.32},{y - h * 0.25}Z" fill="{color}" {SOFT}/>')

# 遠山（薰衣草色）：2000×320，三座高低不同的山，山腳落在圖的底邊
W, H = 2000, 320
write('hills-far', (0, 0, W, H), g(
    f'<path d="M-40,{H} C120,{H} 180,96 420,90 C640,86 700,230 860,236 C1010,240 1060,40 1300,34 C1530,30 1590,206 1730,212 C1860,216 1930,{H} 2040,{H}Z" fill="#C7B5DE" {SOFT}/>'
    f'<path d="M250,170 Q400,120 560,176 M1130,128 Q1300,70 1470,134" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".28"/>'
    f'<path d="M330,230 q60,-26 130,0 M1180,210 q90,-34 190,0 M1620,268 q50,-18 100,0" fill="none" stroke="{OUT}" stroke-width="2.6" stroke-linecap="round" opacity=".28"/>'
    + pine(520, 150, 70, '#A592C4') + pine(566, 164, 52, '#A592C4') + pine(1180, 92, 76, '#A592C4') + pine(1420, 96, 60, '#A592C4') + pine(1466, 112, 46, '#A592C4')), raster=0.6)

# 近丘（草綠）：1600×200，上面有灌木與草
W, H = 1600, 200
write('hills-near', (0, 0, W, H), g(
    f'<path d="M-40,{H} C80,{H} 150,70 380,64 C590,60 650,150 790,152 C930,154 990,36 1210,34 C1400,34 1480,{H} 1640,{H}Z" fill="#A8C8A0" {SOFT}/>'
    f'<path d="M240,120 Q380,84 520,124 M1060,96 Q1210,56 1360,104" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".3"/>'
    + bush(330, 78, 26, '#8FB58A') + bush(1150, 46, 30, '#8FB58A') + bush(1290, 60, 20, '#9CC096')
    + tufts([(210, 150), (600, 138), (700, 170), (980, 120), (1420, 150)], '#7FA37A', 14)), raster=0.75)

# 地面：1600×400，草地邊緣在 y=24。邊緣線頭尾等高，左右接續時不會有落差
W, H, TOP = 1600, 400, 24
edge = f'M0,{TOP} q100,-5 200,0 t200,0 t200,0 t200,0 t200,0 t200,0 t200,0 t200,0'
write('ground', (0, 0, W, H), (
    f'<path d="{edge} V{H} H0Z" fill="#A8C8A0"/>'
    f'<path d="M0,{TOP + 14} q100,-5 200,0 t200,0 t200,0 t200,0 t200,0 t200,0 t200,0 t200,0" fill="none" stroke="#FFF4DF" stroke-width="14" opacity=".5"/>'
    f'<path d="M0,{TOP + 62} H{W} V{H} H0Z" fill="#9BBD93"/>'
    # 踩出來的小路
    f'<path d="M0,96 q200,-8 400,0 t400,0 t400,0 t400,0 V152 q-200,8 -400,0 t-400,0 t-400,0 t-400,0Z" fill="#F3E3C3"/>'
    f'<path d="M0,96 q200,-8 400,0 t400,0 t400,0 t400,0 M0,152 q200,8 400,0 t400,0 t400,0 t400,0" fill="none" stroke="{OUT}" stroke-width="2.6" opacity=".35"/>'
    f'<path d="{edge}" fill="none" {SOFT}/>'
    + g(tufts([(90, TOP), (330, TOP - 2), (560, TOP), (870, TOP - 2), (1130, TOP), (1390, TOP - 2)], '#6F9A6B', 16)
        + tufts([(180, 250), (520, 300), (760, 230), (1040, 320), (1280, 260), (1500, 340), (60, 360)], '#7FA37A', 16)
        + ''.join(f'<circle cx="{x}" cy="{y}" r="7" fill="#FFF4DF" {SOFT}/><circle cx="{x}" cy="{y}" r="2.6" fill="#F5D58A"/>' for x, y in [(236, 236), (800, 216), (1090, 304), (1330, 246)])
        + ''.join(f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r * 0.6}" fill="#E6DCCB" {SOFT}/>' for x, y, r in [(300, 124, 9), (318, 132, 6), (930, 126, 8), (1250, 122, 9), (1268, 130, 6)])
        + ''.join(f'<path d="M{x},{y} h18" stroke="{OUT}" stroke-width="2.4" stroke-linecap="round" opacity=".3"/>' for x, y in [(120, 120), (480, 134), (700, 116), (1100, 138), (1440, 124)]))), raster=0.9)

# 太陽：晨光，帶一圈手繪的光芒
import math
rays = ''.join(f'<path d="M{130 + math.cos(a) * 62:.1f},{130 + math.sin(a) * 62:.1f} L{130 + math.cos(a) * (78 + (i % 2) * 10):.1f},{130 + math.sin(a) * (78 + (i % 2) * 10):.1f}" stroke="#E3B95C" stroke-width="5" stroke-linecap="round"/>' for i, a in enumerate(i * math.pi / 8 for i in range(16)))
write('sun', (0, 0, 260, 260), g(f'<circle cx="130" cy="130" r="112" fill="#F5D58A" opacity=".22"/>{rays}<circle cx="130" cy="130" r="50" fill="#F5D58A" {SOFT}/>'
    f'<path d="M100,112 q20,-22 50,-16" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".45"/>'))

write('cloud', (0, 0, 340, 140), g(
    f'<path d="M50,116 q-36,0 -36,-30 q0,-28 34,-28 q6,-34 48,-34 q34,0 46,24 q14,-12 36,-10 q36,4 38,36 q30,0 30,22 q0,20 -26,20Z" fill="#FFFBF2" {SOFT} stroke-opacity=".55"/>'
    f'<path d="M84,62 q20,-14 44,-4" fill="none" stroke="{OUT}" stroke-width="2.4" stroke-linecap="round" opacity=".25"/>'))

# 合作踏板（兩種狀態）與橋閘
def plate(top, glow):
    return g((f'<ellipse cx="118" cy="26" rx="126" ry="22" fill="#F5D58A" opacity=".45"/>' if glow else '')
        + f'<path d="M10,40 v-14 q0,-10 10,-10 h196 q10,0 10,10 v14Z" fill="#8A6A55" {SOFT}/>'
        + f'<path d="M14,22 q0,-10 10,-10 h188 q10,0 10,10 v4 h-208Z" fill="{top}" {SOFT}/>'
        + f'<path d="M70,14 v10 M118,14 v10 M166,14 v10" stroke="{OUT}" stroke-width="2.4" opacity=".4"/>')
write('plate', (0, 0, 236, 44), plate('#E8D2A8', False))
write('plate-on', (0, 0, 236, 44), plate('#F5D58A', True))

write('gate', (0, 0, 130, 540), g(
    f'<path d="M20,536 L24,30 q0,-18 18,-18 h46 q18,0 18,18 L110,536Z" fill="#B98A62" {SOFT}/>'
    f'<path d="M24,120 h82 M22,250 h86 M22,380 h88" stroke="{OUT}" stroke-width="3" opacity=".5"/>'
    f'<path d="M44,40 v60 M70,150 v70 M52,280 v70 M82,410 v80" stroke="{OUT}" stroke-width="2.4" opacity=".3" stroke-linecap="round"/>'
    f'<path d="M12,170 h106 v30 h-106Z M12,330 h106 v30 h-106Z" fill="#6E5A4C" {SOFT}/>'
    f'<circle cx="65" cy="66" r="14" fill="#EFA89B" {SOFT}/>'))

# ───────── 生存關卡（俯視 45 度）─────────
# 黑影：恐懼、謠言、冷漠化成的影子。不畫成人形，也沒有血腥；被光照到就散去。
DARK, DARK2, RIM = '#4A4563', '#3A3650', '#77709A'
SH = f'stroke="{DARK2}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"'
EYE = '#FFF4DF'

# 恐懼：小而尖，睜大的眼睛
write('shadow-fear', (0, 0, 160, 180), g(
    f'<path d="M80,12 C92,40 120,44 126,78 C140,70 150,84 146,104 C144,140 118,168 80,168 C42,168 16,140 14,104 C10,84 20,70 34,78 C40,44 68,40 80,12Z" fill="{DARK}" {SH}/>'
    f'<path d="M40,96 C36,124 54,150 80,152" fill="none" stroke="{RIM}" stroke-width="4" stroke-linecap="round" opacity=".6"/>'
    f'<ellipse cx="60" cy="102" rx="13" ry="16" fill="{EYE}"/><ellipse cx="100" cy="102" rx="13" ry="16" fill="{EYE}"/>'
    f'<circle cx="62" cy="106" r="5" fill="{DARK2}"/><circle cx="98" cy="106" r="5" fill="{DARK2}"/>'
    f'<path d="M68,136 q12,-8 24,0" fill="none" stroke="{EYE}" stroke-width="3" stroke-linecap="round"/>'))

# 謠言：一張合不起來的嘴，旁邊飄著碎語
write('shadow-rumor', (0, 0, 200, 190), g(
    f'<path d="M100,24 C150,22 178,58 174,100 C172,144 140,170 100,170 C60,170 28,144 26,100 C22,58 50,26 100,24Z" fill="{DARK}" {SH}/>'
    f'<path d="M44,100 C44,132 66,152 96,154" fill="none" stroke="{RIM}" stroke-width="4" stroke-linecap="round" opacity=".6"/>'
    f'<path d="M62,80 l22,8 M138,80 l-22,8" stroke="{EYE}" stroke-width="5" stroke-linecap="round"/>'
    f'<path d="M58,112 q14,-10 22,2 q10,-12 20,0 q10,-12 20,0 q10,-12 22,-2 q-8,34 -42,34 q-34,0 -42,-34Z" fill="{DARK2}" stroke="{EYE}" stroke-width="3" stroke-linejoin="round"/>'
    f'<path d="M170,40 q14,-10 12,-26 M184,62 q14,-4 16,-20 M24,44 q-12,-8 -12,-22" fill="none" stroke="{DARK}" stroke-width="5" stroke-linecap="round" opacity=".7"/>'))

# 冷漠：又大又沉，半閉的眼
write('shadow-apathy', (0, 0, 300, 250), g(
    f'<path d="M150,30 C220,28 268,70 272,130 C282,170 270,226 150,228 C30,226 18,170 28,130 C32,70 80,32 150,30Z" fill="{DARK}" {SH}/>'
    f'<path d="M52,140 C50,180 80,206 130,210" fill="none" stroke="{RIM}" stroke-width="5" stroke-linecap="round" opacity=".55"/>'
    f'<path d="M92,118 h46 M162,118 h46" stroke="{EYE}" stroke-width="6" stroke-linecap="round"/>'
    f'<path d="M96,120 q22,16 40,0Z M166,120 q22,16 40,0Z" fill="{EYE}"/>'
    f'<path d="M124,168 h52" stroke="{EYE}" stroke-width="4" stroke-linecap="round" opacity=".8"/>'
    f'<path d="M60,226 q10,16 26,10 M200,228 q14,14 30,6" fill="none" stroke="{DARK}" stroke-width="8" stroke-linecap="round" opacity=".6"/>'))

# 草地：俯視的地面磚。裝飾都離邊緣一段距離，四個方向都能接續
import random
random.seed(5)
deco = ''
for _ in range(26):
    x, y = random.randint(60, 964), random.randint(60, 964)
    deco += tufts([(x, y)], random.choice(['#7FA37A', '#6F9A6B']), 14)
for _ in range(7):
    x, y = random.randint(80, 944), random.randint(80, 944)
    deco += f'<circle cx="{x}" cy="{y}" r="8" fill="#FFF4DF" {SOFT}/><circle cx="{x}" cy="{y}" r="3" fill="#F5D58A"/>'
for _ in range(5):
    x, y, rx = random.randint(120, 900), random.randint(120, 900), random.randint(60, 110)
    deco = f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{rx * 0.6:.0f}" fill="#9BBD93" opacity=".7"/>' + deco
write('grass', (0, 0, 1024, 1024), f'<rect width="1024" height="1024" fill="#A8C8A0"/>' + g(deco), raster=0.5)

# 石頭（斜俯視：看得到頂面與正面）
write('rock', (0, 0, 280, 230), g(
    f'<ellipse cx="140" cy="200" rx="128" ry="24" fill="#4A3B32" opacity=".16"/>'
    f'<path d="M30,150 C24,90 60,40 130,34 C200,30 252,80 254,150 C256,196 210,214 140,214 C70,214 34,198 30,150Z" fill="#D8CDBB" {SOFT}/>'
    f'<path d="M48,120 C60,70 100,50 140,50 C190,50 226,84 232,122 C200,100 160,96 130,104 C96,112 70,112 48,120Z" fill="#EDE5D6" {SOFT} stroke-opacity=".4"/>'
    f'<path d="M100,150 l20,30 M170,140 l-10,40 l24,14" fill="none" stroke="{OUT}" stroke-width="2.6" opacity=".35" stroke-linecap="round"/>'
    f'<path d="M40,170 q30,-16 60,0 q-30,14 -60,0Z" fill="#A8C8A0" {SOFT}/>'))

# 籬笆（橫向與直向）
write('fence-h', (0, 0, 640, 150), g(
    ''.join(f'<path d="M{x},146 L{x + 3},30 q11,-16 22,0 L{x + 28},146Z" fill="#B98A62" {SOFT}/>' for x in range(14, 600, 74))
    + f'<path d="M6,62 h628 v22 h-628Z M6,106 h628 v20 h-628Z" fill="#C99A6B" {SOFT}/>'))
write('fence-v', (0, 0, 110, 420), g(
    ''.join(f'<path d="M30,{y + 96} L33,{y + 10} q22,-14 44,0 L80,{y + 96}Z" fill="#B98A62" {SOFT}/><path d="M26,{y + 56} h58 v20 h-58Z" fill="#C99A6B" {SOFT}/>' for y in range(0, 400, 80))))

# 房屋
write('house', (0, 0, 560, 500), g(
    f'<ellipse cx="280" cy="476" rx="250" ry="20" fill="#4A3B32" opacity=".16"/>'
    f'<path d="M70,240 h420 v236 h-420Z" fill="#F3E6D0" {SOFT}/>'
    f'<path d="M390,240 h100 v236 h-100Z" fill="#E3D3B8" opacity=".8"/>'
    f'<path d="M26,256 L150,60 h260 L534,256Z" fill="#EFA89B" {SOFT}/>'
    f'<path d="M150,60 h260 L470,160 H90Z" fill="#F6C4BA" opacity=".7"/>'
    f'<path d="M110,130 h340 M70,190 h420" stroke="{OUT}" stroke-width="2.6" opacity=".3"/>'
    f'<path d="M230,476 v-130 q0,-34 50,-34 q50,0 50,34 v130Z" fill="#B98A62" {SOFT}/><circle cx="312" cy="410" r="6" fill="#F5D58A" {SOFT}/>'
    f'<path d="M112,310 h76 v76 h-76Z M372,310 h76 v76 h-76Z" fill="#CFE8F2" {SOFT}/><path d="M150,310 v76 M112,348 h76 M410,310 v76 M372,348 h76" stroke="{OUT}" stroke-width="2.6"/>'
    f'<path d="M400,96 v-56 h44 v100" fill="#D8CDBB" {SOFT}/>'))

# 荊棘（縮著／冒出來）
def thorns(up):
    spikes = ''
    random.seed(9)
    for _ in range(16 if up else 10):
        x, y = random.randint(40, 300), random.randint(70, 210)
        h = random.randint(46, 70) if up else random.randint(10, 18)
        spikes += f'<path d="M{x - 10},{y} L{x},{y - h} L{x + 10},{y}Z" fill="{"#6E5A4C" if up else "#8A7868"}" {SOFT}/>'
        if up: spikes += f'<path d="M{x - 3},{y - h + 12} L{x},{y - h} L{x + 3},{y - h + 12}Z" fill="#EFA89B"/>'
    return g(f'<ellipse cx="170" cy="150" rx="158" ry="92" fill="#7A6A5E" opacity=".28"/>'
             f'<path d="M40,150 q40,-50 90,-10 q40,-50 90,0 q40,-30 70,10" fill="none" stroke="#6E5A4C" stroke-width="6" stroke-linecap="round" opacity=".7"/>' + spikes)
write('thorns-off', (0, 0, 340, 250), thorns(False))
write('thorns-on', (0, 0, 340, 250), thorns(True))

write('mud', (0, 0, 420, 320), g(
    f'<path d="M40,170 C30,90 110,40 210,44 C320,46 392,100 384,180 C378,250 300,286 200,284 C100,282 46,240 40,170Z" fill="#B79E84" {SOFT} stroke-opacity=".5"/>'
    f'<path d="M100,150 q40,-30 90,-10 M210,210 q50,-20 90,6 M130,220 q20,-10 40,0" fill="none" stroke="#8F7860" stroke-width="5" stroke-linecap="round" opacity=".6"/>'
    f'<ellipse cx="290" cy="130" rx="26" ry="12" fill="#CDB89E" opacity=".8"/>'))

# 村子中央的燈臺（未點亮／點亮）
def beacon(lit):
    glow = f'<circle cx="130" cy="110" r="118" fill="#F5D58A" opacity=".35"/><circle cx="130" cy="110" r="74" fill="#F5D58A" opacity=".4"/>' if lit else ''
    return g(glow
        + f'<ellipse cx="130" cy="420" rx="104" ry="20" fill="#4A3B32" opacity=".16"/>'
        + f'<path d="M50,424 h160 v-30 q0,-12 -12,-12 h-136 q-12,0 -12,12Z" fill="#D8CDBB" {SOFT}/><path d="M76,382 h108 v-26 h-108Z" fill="#E6DCCB" {SOFT}/>'
        + f'<path d="M116,356 L120,170 h20 L144,356Z" fill="#8A6A55" {SOFT}/>'
        + f'<path d="M84,170 h92 l-12,-110 h-68Z" fill="{"#F5D58A" if lit else "#CFC6B6"}" {SOFT}/>'
        + f'<path d="M72,60 h116 l-24,-34 h-68Z" fill="#6E5A4C" {SOFT}/><path d="M76,170 h108 v14 h-108Z" fill="#6E5A4C" {SOFT}/>'
        + f'<path d="M130,60 v110 M106,62 l-8,108 M154,62 l8,108" stroke="{OUT}" stroke-width="2.6" opacity=".45"/>'
        + (f'<path d="M130,90 q16,24 0,50 q-16,-26 0,-50Z" fill="#FFF4DF" stroke="#E3B95C" stroke-width="3"/>' if lit else ''))
write('beacon', (0, 0, 260, 440), beacon(False))
write('beacon-on', (0, 0, 260, 440), beacon(True))

# 麵包：補充體力
write('bread', (0, 0, 120, 100), g(
    f'<ellipse cx="60" cy="84" rx="50" ry="10" fill="#4A3B32" opacity=".16"/>'
    f'<path d="M14,60 C10,30 36,14 60,14 C84,14 110,30 106,60 C104,80 86,86 60,86 C34,86 16,80 14,60Z" fill="#E8B878" {SOFT}/>'
    f'<path d="M40,30 q8,14 4,30 M60,24 q8,16 4,36 M80,30 q8,14 4,30" fill="none" stroke="{OUT}" stroke-width="3" stroke-linecap="round" opacity=".45"/>'
    f'<path d="M28,36 q26,-16 60,-6" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".35"/>'))


# ───────── 特別關卡：往各各他的路 ─────────
from chars import SKIN
WALKERS = {'jesus': ('#F3E9D8', SKIN['b'][0]), 'simon': ('#C9A46B', SKIN['c'][0])}
w_upper = cast('upper', with_face=False, with_arms=False)
w_armL = cast('armL')
w_armR = cast('armR')
for part in ['legL', 'legR']:
    c = cast(part)
    for k in WALKERS:
        write(f'{k}-{part}', CHAR_VB, c[k])
for k, (top, skin) in WALKERS.items():
    # 一隻手舉到肩上，扶著十字架（十字架是另一張圖，疊在肩上）
    raised = g(f'<path d="M132,138 L168,166 L146,118" fill="none" stroke="{OUT}" stroke-width="23" stroke-linecap="round" stroke-linejoin="round"/>'
               f'<path d="M132,138 L168,166 L146,118" fill="none" stroke="{top}" stroke-width="16.5" stroke-linecap="round" stroke-linejoin="round"/>'
               f'<circle cx="146" cy="116" r="9" fill="{skin}" {S}/>')
    write(f'{k}-upper', CHAR_VB, w_armL[k] + w_upper[k] + raised)
    # 雙手垂下（耶穌：西門接過十字架之後；西門：還在路旁時）
    write(f'{k}-free', CHAR_VB, w_armL[k] + w_armR[k] + w_upper[k])
for k in ['mourner-a', 'mourner-b', 'onlooker-merchant', 'onlooker-youth', 'onlooker-mother', 'onlooker-shepherd']:
    write(k, CHAR_VB, full[k])

# 十字架：粗糙的木頭
write('cross', (0, 0, 160, 450), g(
    f'<path d="M64,6 h32 l4,438 h-40Z" fill="#A87B55" {S}/><path d="M86,10 l3,430" stroke="#8A5A3C" stroke-width="5" opacity=".5"/>'
    f'<path d="M6,92 h148 l-2,34 h-144Z" fill="#B88B62" {S}/><path d="M14,112 h130" stroke="#8A5A3C" stroke-width="4" opacity=".45"/>'
    f'<path d="M72,40 q6,30 0,60 M74,180 q6,40 -2,80 M30,104 q20,-6 40,0" fill="none" stroke="#6E4A34" stroke-width="2.4" opacity=".5" stroke-linecap="round"/>'))

# 飛來的石頭
write('pebble', (0, 0, 60, 50), g(
    f'<path d="M8,30 C6,14 20,6 32,6 C46,6 56,16 54,30 C52,42 42,46 30,46 C18,46 10,40 8,30Z" fill="#B8AD9C" {SOFT}/>'
    f'<path d="M16,22 q12,-10 28,-4" fill="none" stroke="#fff" stroke-width="3" opacity=".4" stroke-linecap="round"/>'))

# 小黑黑：小小一團影子，伸著兩隻小手往前抓
write('shadow-grasp', (0, 0, 150, 150), g(
    f'<path d="M75,30 C104,30 120,54 120,82 C120,112 100,134 75,134 C50,134 30,112 30,82 C30,54 46,30 75,30Z" fill="{DARK}" {SH}/>'
    f'<path d="M34,78 q-22,-6 -26,-24 q10,8 18,4 q-2,-12 8,-16 M116,78 q22,-6 26,-24 q-10,8 -18,4 q2,-12 -8,-16" fill="{DARK}" {SH}/>'
    f'<ellipse cx="60" cy="80" rx="9" ry="11" fill="{EYE}"/><ellipse cx="90" cy="80" rx="9" ry="11" fill="{EYE}"/>'
    f'<circle cx="62" cy="83" r="4" fill="{DARK2}"/><circle cx="88" cy="83" r="4" fill="{DARK2}"/>'))

# 城牆（橫向一段，可以接續）：看得到頂面的垛口與正面的石塊
STONE, STONE_D, STONE_T = '#E6D3AE', '#CDB58C', '#F3E6CC'
bricks_h = ''.join(f'<path d="M{x},{y} h{w}" stroke="{OUT}" stroke-width="2" opacity=".25"/>' for x, y, w in [(0, 120, 400), (0, 150, 400)]) + ''.join(
    f'<path d="M{x},{y} v30" stroke="{OUT}" stroke-width="2" opacity=".25"/>' for x, y in [(40, 90), (120, 90), (200, 90), (280, 90), (360, 90), (80, 120), (160, 120), (240, 120), (320, 120), (40, 150), (200, 150), (300, 150)])
write('wall-h', (0, 0, 400, 190), g(
    f'<path d="M0,60 h400 v124 h-400Z" fill="{STONE}" {SOFT}/>' + bricks_h
    + f'<path d="M0,40 h400 v24 h-400Z" fill="{STONE_T}" {SOFT}/>'
    + ''.join(f'<path d="M{x},40 v-26 h40 v26Z" fill="{STONE_T}" {SOFT}/>' for x in range(10, 400, 80))))
write('wall-v', (0, 0, 140, 400), g(
    f'<path d="M30,0 h80 v400 h-80Z" fill="{STONE_T}" {SOFT}/><path d="M30,0 h18 v400 h-18Z" fill="{STONE}" opacity=".9"/>'
    + ''.join(f'<path d="M30,{y} h80" stroke="{OUT}" stroke-width="2" opacity=".22"/>' for y in range(40, 400, 50))
    + ''.join(f'<path d="M106,{y} h24 v30 h-24Z" fill="{STONE_D}" {SOFT}/>' for y in range(14, 400, 70))))
write('tower', (0, 0, 220, 380), g(
    f'<ellipse cx="110" cy="360" rx="100" ry="16" fill="#4A3B32" opacity=".16"/>'
    f'<path d="M24,120 h172 v240 h-172Z" fill="{STONE}" {SOFT}/><path d="M140,120 h56 v240 h-56Z" fill="{STONE_D}" opacity=".7"/>'
    f'<path d="M14,96 h192 v30 h-192Z" fill="{STONE_T}" {SOFT}/>'
    + ''.join(f'<path d="M{x},96 v-30 h30 v30Z" fill="{STONE_T}" {SOFT}/>' for x in (18, 68, 118, 168))
    + f'<path d="M92,200 q18,-22 36,0 v40 h-36Z" fill="#6E5A4C" {SOFT}/>'
    + f'<path d="M150,140 h34 v86 l-17,-12 l-17,12Z" fill="#C4574B" {SOFT}/><circle cx="167" cy="172" r="9" fill="none" stroke="#F5D58A" stroke-width="3"/>'))

# 市集的攤子：條紋的遮陽布、桌上的籃子
write('stall', (0, 0, 300, 260), g(
    f'<ellipse cx="150" cy="244" rx="136" ry="14" fill="#4A3B32" opacity=".16"/>'
    f'<path d="M40,120 v120 M260,120 v120" stroke="#8A6A55" stroke-width="10" stroke-linecap="round"/>'
    f'<path d="M30,170 h240 v40 h-240Z" fill="#C99A6B" {SOFT}/>'
    f'<ellipse cx="90" cy="168" rx="30" ry="14" fill="#E8B878" {SOFT}/><ellipse cx="160" cy="166" rx="26" ry="14" fill="#A8C8A0" {SOFT}/><ellipse cx="220" cy="168" rx="26" ry="13" fill="#EFA89B" {SOFT}/>'
    f'<path d="M14,124 L40,40 h220 l26,84Z" fill="#FFF4DF" {SOFT}/>'
    + ''.join(f'<path d="M{40 + 44 * i},40 h22 l{-6 + 4 * i},84 h-24Z" fill="#E4574B" opacity=".85"/>' for i in range(5))
    + f'<path d="M14,124 q22,14 44,0 q22,14 44,0 q22,14 44,0 q22,14 44,0 q22,14 44,0 q22,14 44,0 q22,14 30,0" fill="#FFF4DF" {SOFT}/>'))

write('fountain', (0, 0, 300, 220), g(
    f'<ellipse cx="150" cy="150" rx="140" ry="60" fill="{STONE}" {SOFT}/><ellipse cx="150" cy="140" rx="116" ry="44" fill="#A8D8EA" {SOFT}/>'
    f'<path d="M136,140 v-70 h28 v70Z" fill="{STONE_T}" {SOFT}/><ellipse cx="150" cy="70" rx="40" ry="14" fill="{STONE}" {SOFT}/>'
    f'<path d="M150,60 q-30,-40 -56,10 M150,60 q30,-40 56,10 M150,60 v-40" fill="none" stroke="#CFE8F2" stroke-width="6" stroke-linecap="round"/>'
    f'<path d="M80,140 q20,-8 40,0 M170,148 q20,-8 40,0" fill="none" stroke="#fff" stroke-width="3" opacity=".6" stroke-linecap="round"/>'))

write('palm', (0, 0, 300, 460), g(
    f'<ellipse cx="150" cy="446" rx="60" ry="12" fill="#4A3B32" opacity=".16"/>'
    f'<path d="M138,448 q-8,-160 10,-300 h16 q-12,140 0,300Z" fill="#B98A62" {SOFT}/>'
    + ''.join(f'<path d="M{148},{150} q{dx},{dy} {ex},{ey} q{-dx * 0.4:.0f},{-dy * 0.2:.0f} {-ex},{-ey}Z" fill="#7FA37A" {SOFT}/>' for dx, dy, ex, ey in [(-80, -60, -130, 20), (80, -60, 130, 20), (-40, -100, -70, -90), (40, -100, 70, -90), (-90, 0, -120, 80), (90, 0, 120, 80)])))

write('cypress', (0, 0, 120, 380), g(
    f'<ellipse cx="60" cy="368" rx="40" ry="10" fill="#4A3B32" opacity=".16"/><path d="M54,370 v-40 h12 v40Z" fill="#8A6A55" {SOFT}/>'
    f'<path d="M60,10 C90,80 104,200 96,300 C92,336 76,344 60,344 C44,344 28,336 24,300 C16,200 30,80 60,10Z" fill="#5F8A63" {SOFT}/>'
    f'<path d="M60,40 C70,120 74,220 70,320" fill="none" stroke="#4E7552" stroke-width="5" stroke-linecap="round" opacity=".6"/>'))

# 聖殿（城裡遠處的地標）
cols = ''.join(f'<path d="M{x},230 h26 v170 h-26Z" fill="#FFF8EA" {SOFT}/>' for x in range(250, 660, 60))
write('temple', (0, 0, 900, 520), g(
    f'<path d="M120,400 h660 v80 h-660Z" fill="{STONE}" {SOFT}/><path d="M200,440 h500 v40 h-500Z" fill="{STONE_T}" {SOFT}/>'
    f'<path d="M220,230 h460 v170 h-460Z" fill="#F3E6CC" {SOFT}/>' + cols
    + f'<path d="M190,236 L450,120 L710,236Z" fill="#F3E6CC" {SOFT}/><path d="M200,230 h500 v14 h-500Z" fill="#E3B95C" {SOFT}/>'
    + f'<path d="M420,330 h60 v70 h-60Z" fill="#6E5A4C" {SOFT}/><path d="M440,180 h20 M450,170 v20" stroke="#E3B95C" stroke-width="5"/>'
    + ''.join(f'<path d="M{x},480 v20 h40 v-20Z" fill="{STONE_D}" {SOFT}/>' for x in range(330, 600, 60))))

# 各各他：城外的小山（還沒有十字架）。山頂有柔和的光
write('hill', (0, 0, 900, 560), g(
    f'<circle cx="460" cy="160" r="150" fill="#FFF4DF" opacity=".55"/><circle cx="460" cy="160" r="90" fill="#F5D58A" opacity=".35"/>'
    f'<path d="M40,520 C120,360 240,250 400,220 C520,200 640,250 760,380 C820,440 860,500 880,520Z" fill="#D8CDBB" {SOFT}/>'
    f'<path d="M260,300 C340,250 440,236 540,250 C480,280 380,300 260,300Z" fill="#EDE5D6" opacity=".9"/>'
    f'<ellipse cx="330" cy="420" rx="60" ry="28" fill="#C9BBA4" {SOFT}/><ellipse cx="610" cy="430" rx="70" ry="30" fill="#C9BBA4" {SOFT}/><ellipse cx="470" cy="330" rx="40" ry="18" fill="#C9BBA4" {SOFT}/>'
    f'<path d="M120,500 q40,-20 80,0 M640,500 q40,-20 80,0" fill="none" stroke="#7FA37A" stroke-width="10" stroke-linecap="round"/>'))

# 石橋：路從左到右跨過溪水
write('bridge', (0, 0, 380, 300), g(
    f'<path d="M0,120 h380 v120 h-380Z" fill="{STONE}" {SOFT}/><path d="M0,100 h380 v34 h-380Z M0,226 h380 v30 h-380Z" fill="{STONE_D}" {SOFT}/>'
    f'<path d="M120,256 q70,-60 140,0Z" fill="#A8D8EA" {SOFT}/>'
    + ''.join(f'<path d="M{x},140 v80" stroke="{OUT}" stroke-width="2" opacity=".2"/>' for x in range(40, 380, 60))))

# 聖經：隨機掉在地上的道具。闔起來的書，封面一個十字，書頁的邊是金色的
write('bible', (0, 0, 150, 130), g(
    f'<ellipse cx="75" cy="118" rx="58" ry="9" fill="#4A3B32" opacity=".18"/>'
    f'<path d="M20,34 L110,22 Q118,21 120,28 L130,92 Q131,100 123,101 L33,113 Q25,114 24,106 L14,42 Q13,35 20,34Z" fill="#F5D58A" {S}/>'
    f'<path d="M18,30 L108,18 Q116,17 117,24 L127,86 Q128,94 120,95 L30,107 Q22,108 21,100 L11,38 Q10,31 18,30Z" fill="#7A3E36" {S}/>'
    f'<path d="M62,40 L68,86 M50,58 L80,54" stroke="#F5D58A" stroke-width="7" stroke-linecap="round"/>'
    f'<path d="M24,34 Q60,26 100,22" fill="none" stroke="#fff" stroke-width="3" opacity=".3" stroke-linecap="round"/>'))
print('已輸出', len(os.listdir(DEST)), '個圖檔到', os.path.normpath(DEST))
