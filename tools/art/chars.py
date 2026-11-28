# 角色 SVG 產生器（溫暖手繪）。由 generate.py 呼叫，輸出遊戲用的 SVG 圖檔。
# 角色畫在 200×300 的「美術單位」裡：腳底中心在 (100, 289)，共三頭身。
OUT = '#5E483B'   # 描邊：暖棕
INK = '#3F3029'

def defs():
    return '''<defs>
<filter id="hand" x="-5%" y="-5%" width="110%" height="110%">
<feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="n"/>
<feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G" result="d"/>
<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="g"/>
<feColorMatrix in="g" type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0 0.2  0 0 0 -1.1 0.62" result="gm"/>
<feComposite in="gm" in2="d" operator="in" result="gi"/>
<feBlend in="gi" in2="d" mode="multiply"/>
</filter>
<filter id="paper" x="0" y="0" width="100%" height="100%">
<feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="3" seed="11"/>
<feColorMatrix type="matrix" values="0 0 0 0 0.42  0 0 0 0 0.33  0 0 0 0 0.26  0 0 0 -0.9 0.5"/>
</filter>
</defs>'''

HAIR = {
 'short': 'M50,70 C44,32 70,10 101,11 C133,12 156,34 150,72 C146,56 136,45 121,41 C104,51 80,53 64,46 C56,53 52,61 50,70Z',
 'side':  'M50,72 C43,32 70,9 102,10 C134,11 157,35 150,74 C147,58 140,48 130,42 C112,40 88,44 70,56 C60,60 54,66 50,72Z',
 'bob':   'M48,72 C40,30 70,8 101,9 C133,10 160,32 152,74 C155,92 151,104 143,110 C146,88 141,62 127,45 C108,54 83,54 67,47 C58,62 55,88 59,110 C50,104 45,90 48,72Z',
 'long':  'M48,72 C40,30 70,8 101,9 C133,10 160,32 152,74 C157,104 154,128 146,140 C140,128 144,90 127,45 C108,54 83,54 67,47 C56,66 60,128 54,140 C46,128 43,100 48,72Z',
 'curly': 'M47,70 C38,52 50,34 60,30 C62,16 80,8 92,13 C102,4 122,6 128,17 C144,16 156,32 152,46 C160,56 156,70 150,74 C147,58 138,48 124,44 C106,52 82,53 66,47 C57,53 52,62 47,70Z',
 'thin':  'M51,66 C47,36 72,14 101,14 C131,14 153,36 149,66 C143,50 132,40 118,37 C104,41 82,42 66,40 C58,46 53,56 51,66Z',
}

EYES = {
 'smile': f'<ellipse cx="83" cy="72" rx="4.2" ry="5.6" fill="{INK}"/><ellipse cx="117" cy="72" rx="4.2" ry="5.6" fill="{INK}"/><circle cx="84.6" cy="70" r="1.5" fill="#fff"/><circle cx="118.6" cy="70" r="1.5" fill="#fff"/>',
 'calm':  f'<ellipse cx="83" cy="73" rx="4" ry="4.6" fill="{INK}"/><ellipse cx="117" cy="73" rx="4" ry="4.6" fill="{INK}"/><circle cx="84.4" cy="71.4" r="1.3" fill="#fff"/><circle cx="118.4" cy="71.4" r="1.3" fill="#fff"/>',
 # 笑到瞇起來
 'gentle': f'<path d="M77,73 Q83,67 89,73" fill="none" stroke="{INK}" stroke-width="2.8" stroke-linecap="round"/><path d="M111,73 Q117,67 123,73" fill="none" stroke="{INK}" stroke-width="2.8" stroke-linecap="round"/>',
 'tired': f'<path d="M77,71 L89,72" stroke="{INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M78,72 Q83,79 88,72.5Z" fill="{INK}"/><path d="M111,72 L123,71" stroke="{INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M112,72.5 Q117,79 122,72Z" fill="{INK}"/><path d="M77,80 Q83,83 89,80" fill="none" stroke="{OUT}" stroke-width="1.6" opacity=".45" stroke-linecap="round"/><path d="M111,80 Q117,83 123,80" fill="none" stroke="{OUT}" stroke-width="1.6" opacity=".45" stroke-linecap="round"/>',
 # 眨眼的瞬間
 'blink': f'<path d="M77,73 Q83,76 89,73" fill="none" stroke="{INK}" stroke-width="2.8" stroke-linecap="round"/><path d="M111,73 Q117,76 123,73" fill="none" stroke="{INK}" stroke-width="2.8" stroke-linecap="round"/>',
}
BROWS = {
 'smile': 'M76,60 Q83,56 90,59 M110,59 Q117,56 124,60',
 'calm': 'M76,61 Q83,58 90,60 M110,60 Q117,58 124,61',
 'gentle': 'M76,60 Q83,56 90,58 M110,58 Q117,56 124,60',
 'tired': 'M76,62 Q82,58 90,58 M110,58 Q118,58 124,62',
 'blink': 'M76,61 Q83,58 90,60 M110,60 Q117,58 124,61',
}
MOUTH = {
 'smile': f'<path d="M92,88 Q100,96 108,88" fill="none" stroke="{INK}" stroke-width="2.6" stroke-linecap="round"/>',
 'calm': f'<path d="M94,90 Q100,93 106,90" fill="none" stroke="{INK}" stroke-width="2.6" stroke-linecap="round"/>',
 'gentle': f'<path d="M93,89 Q100,95 107,89" fill="none" stroke="{INK}" stroke-width="2.6" stroke-linecap="round"/>',
 'tired': f'<path d="M95,91 Q100,90 105,91" fill="none" stroke="{INK}" stroke-width="2.6" stroke-linecap="round"/>',
 # 說話時張開的嘴
 'open': f'<path d="M94,88 Q100,86 106,88 Q105,97 100,97 Q95,97 94,88Z" fill="#8C4A3E" stroke="{INK}" stroke-width="2.2" stroke-linejoin="round"/>',
}

def eyes_layer(kind):
    """眼睛與眉毛"""
    return f'<g filter="url(#hand)">{EYES[kind]}<path d="{BROWS[kind]}" fill="none" stroke="{INK}" stroke-width="2.4" stroke-linecap="round"/></g>'

def mouth_layer(kind, blush='#E98F7E'):
    """嘴、腮紅與鼻子"""
    return (f'<g filter="url(#hand)"><ellipse cx="72" cy="85" rx="8.5" ry="5" fill="{blush}" opacity=".42"/><ellipse cx="128" cy="85" rx="8.5" ry="5" fill="{blush}" opacity=".42"/>'
            f'<path d="M100,78 q2.2,3 -0.4,5" fill="none" stroke="{OUT}" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>{MOUTH[kind]}</g>')

def face(expr, blush='#E98F7E'):
    """完整的一張臉（設定稿用；遊戲中改用分層的 eyes_layer / mouth_layer）"""
    return (f'<ellipse cx="72" cy="85" rx="8.5" ry="5" fill="{blush}" opacity=".42"/><ellipse cx="128" cy="85" rx="8.5" ry="5" fill="{blush}" opacity=".42"/>'
            f'{EYES[expr]}<path d="{BROWS[expr]}" fill="none" stroke="{INK}" stroke-width="2.4" stroke-linecap="round"/>'
            f'<path d="M100,78 q2.2,3 -0.4,5" fill="none" stroke="{OUT}" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>{MOUTH[expr]}')

def character(cid, skin, skin_d, hair, hair_c, top, top_d, bottom, shoes, expr='smile', extra='', back='', bun=False, collar='v', hem=None, beard=None, hat='', part='full', pose='stand', with_face=True, with_arms=True):
    """part：full 整個人；upper 腿以外的部分；legL / legR / armL / armR 單一肢體（給動畫用）。
    pose：stand 或 carry（雙手在身前捧著東西）。with_face=False 時不畫五官（遊戲中另外疊表情圖層）；
    with_arms=False 時不畫垂下的手臂（遊戲中另外疊可擺動的手臂）。"""
    s = f'stroke="{OUT}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"'
    torso = 'M63,130 Q100,117 137,130 L147,214 Q100,227 53,214Z'
    g = [f'<g filter="url(#hand)">']
    g.append(back)
    # 後髮（長髮在身體後面）
    if hair in ('long',):
        g.append(f'<path d="M52,70 C44,110 46,134 54,146 L146,146 C154,134 156,110 148,70Z" fill="{hair_c}" {s}/>')
    # 腿與鞋
    leg_l = (f'<path d="M73,208 L71,274 Q71,279 77,279 L93,279 Q97,279 97,274 L99,208Z" fill="{bottom}" {s}/>'
             f'<path d="M64,280 Q64,268 80,268 L94,268 Q100,269 100,279 Q100,289 92,289 L72,289 Q64,289 64,280Z" fill="{shoes}" {s}/>')
    leg_r = (f'<path d="M101,208 L103,274 Q103,279 107,279 L123,279 Q129,279 129,274 L127,208Z" fill="{bottom}" {s}/>'
             f'<path d="M100,279 Q100,269 106,268 L120,268 Q136,268 136,280 Q136,289 128,289 L108,289 Q100,289 100,279Z" fill="{shoes}" {s}/>')
    if part == 'legL': return f'<g filter="url(#hand)">{leg_l}</g>'
    if part == 'legR': return f'<g filter="url(#hand)">{leg_r}</g>'
    if part == 'full': g.append(leg_l + leg_r)
    # 手臂（在身體後）
    arm_l = (f'<path d="M66,132 Q47,150 44,186 Q43,196 52,197 Q60,197 61,188 Q63,162 76,148Z" fill="{top}" {s}/>'
             f'<circle cx="52" cy="199" r="9" fill="{skin}" {s}/>')
    arm_r = (f'<path d="M134,132 Q153,150 156,186 Q157,196 148,197 Q140,197 139,188 Q137,162 124,148Z" fill="{top}" {s}/>'
             f'<circle cx="148" cy="199" r="9" fill="{skin}" {s}/>')
    if part == 'armL': return f'<g filter="url(#hand)">{arm_l}</g>'
    if part == 'armR': return f'<g filter="url(#hand)">{arm_r}</g>'
    if pose == 'stand' and with_arms:
        g.append(arm_l + arm_r)
    # 脖子
    g.append(f'<path d="M91,104 L91,126 Q100,132 109,126 L109,104Z" fill="{skin_d}" {s}/>')
    # 身體 + 暗面
    g.append(f'<clipPath id="t{cid}"><path d="{torso}"/></clipPath>')
    g.append(f'<path d="{torso}" fill="{top}" {s}/>')
    g.append(f'<g clip-path="url(#t{cid})"><path d="M118,116 Q112,170 124,232 L160,232 L160,116Z" fill="{top_d}" opacity=".55"/>')
    if hem: g.append(f'<path d="M50,198 Q100,212 150,198 L150,232 L50,232Z" fill="{hem}"/>')
    g.append('</g>')
    g.append(f'<path d="{torso}" fill="none" {s}/>')
    if collar == 'v':
        g.append(f'<path d="M86,124 L100,142 L114,124" fill="{skin_d}" {s}/>')
    elif collar == 'shirt':
        g.append(f'<path d="M84,123 L100,140 L90,146Z M116,123 L100,140 L110,146Z" fill="#FFFBF2" {s}/><path d="M100,142 L100,214" stroke="{OUT}" stroke-width="2" opacity=".5"/>')
    elif collar == 'round':
        g.append(f'<path d="M84,124 Q100,138 116,124" fill="none" {s}/>')
    g.append(extra)
    if pose == 'carry':
        # 雙手在身前捧著東西：手臂畫在身體前面
        g.append(f'<path d="M64,134 Q48,162 64,186 Q74,196 86,190 Q90,182 82,176 Q70,166 78,148Z" fill="{top}" {s}/>')
        g.append(f'<path d="M136,134 Q152,162 136,186 Q126,196 114,190 Q110,182 118,176 Q130,166 122,148Z" fill="{top}" {s}/>')
        g.append(f'<circle cx="86" cy="186" r="9" fill="{skin}" {s}/><circle cx="114" cy="186" r="9" fill="{skin}" {s}/>')
    # 耳朵、頭
    g.append(f'<circle cx="54" cy="72" r="7.5" fill="{skin}" {s}/><circle cx="146" cy="72" r="7.5" fill="{skin}" {s}/>')
    g.append(f'<path d="M53,66 C53,36 75,20 100,20 C125,20 147,36 147,66 C147,93 127,110 100,110 C73,110 53,93 53,66Z" fill="{skin}" {s}/>')
    g.append(f'<path d="M58,50 Q100,62 142,50 L140,40 L60,40Z" fill="{skin_d}" opacity=".5"/>')
    if with_face: g.append(face(expr))
    if beard: g.append(f'<path d="M70,92 Q100,122 130,92 Q126,112 100,114 Q74,112 70,92Z" fill="{beard}" {s}/>')
    if bun: g.append(f'<circle cx="104" cy="7" r="15" fill="{hair_c}" {s}/>')
    g.append(f'<path d="{HAIR[hair]}" fill="{hair_c}" {s}/>')
    g.append(f'<path d="M74,30 Q92,20 112,24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".28"/>')
    g.append(hat)  # 帽子、眼鏡等戴在頭上的東西（畫在頭髮上面）
    g.append('</g>')
    return ''.join(g)

def place(svg, x, y, scale, flip=False):
    t = f'translate({x},{y}) scale({scale})' if not flip else f'translate({x + 200*scale},{y}) scale({-scale},{scale})'
    return f'<g transform="{t}">{svg}</g>'

S = f'stroke="{OUT}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"'
SKIN = {'a': ('#F8DCC4', '#EDC3A4'), 'b': ('#EDBE98', '#DBA47C'), 'c': ('#C48D68', '#AD7650')}

def cast(part='full', pose='stand', with_face=True, with_arms=True):
    """回傳所有角色的 SVG 片段。參數見 character()。"""
    def mk(*a, **k):
        return character(*a, part=part, pose=pose, with_face=with_face, with_arms=with_arms, **k)
    c = {}
    # ── 三位玩家（識別色：珊瑚、天藍、薰衣草）──
    c['p1'] = mk('p1', *SKIN['a'], 'bob', '#6B4A3A', '#EFA89B', '#D98372', '#5C6B73', '#F3E6D0', 'smile',
        extra=f'<path d="M78,124 Q100,150 122,124 Q124,140 100,150 Q76,140 78,124Z" fill="#FFF4DF" {S}/><path d="M92,150 L90,176 L104,174 L104,150Z" fill="#FFF4DF" {S}/>', collar='none')
    c['p2'] = mk('p2', *SKIN['b'], 'short', '#2F2622', '#A8D8EA', '#7FB6CF', '#4A3B32', '#C99A6B', 'calm',
        extra=f'<path d="M70,128 L132,206" stroke="#8A5A3C" stroke-width="7" stroke-linecap="round"/><path d="M118,196 h30 q5,0 5,5 v26 q0,5 -5,5 h-30 q-5,0 -5,-5 v-26 q0,-5 5,-5Z" fill="#C99A6B" {S}/><path d="M113,208 h40" stroke="{OUT}" stroke-width="2.4"/>', collar='round')
    c['p3'] = mk('p3', *SKIN['c'], 'curly', '#3A2A22', '#C7B5DE', '#A592C4', '#F3E6D0', '#6B5446', 'gentle',
        extra=f'<path d="M100,132 L100,216" stroke="{OUT}" stroke-width="2.6" opacity=".7"/><circle cx="106" cy="160" r="3" fill="{OUT}"/><circle cx="106" cy="184" r="3" fill="{OUT}"/><path d="M66,170 h22 v22 q-11,6 -22,0Z" fill="#B6A2D2" {S}/>', collar='v')
    # ── 五個角色（可以選的玩家角色；每一位都是原創人物）──
    # 村民：草帽、圍裙、挽起袖子的粗布衣
    c['villager'] = mk('rv', *SKIN['b'], 'short', '#5A3F30', '#B9CF9F', '#8FAE7C', '#8A6B4E', '#6B5446', 'smile',
        extra=f'<path d="M78,150 L122,150 L128,220 Q100,228 72,220Z" fill="#F3E6D0" {S}/><path d="M82,150 Q80,134 91,127 M118,150 Q120,134 109,127" fill="none" {S}/><path d="M88,178 h24 v18 q-12,6 -24,0Z" fill="#E6D3B3" {S}/>',
        hat=f'<path d="M30,48 Q100,62 170,48 Q160,36 138,32 Q132,6 100,5 Q68,6 62,32 Q40,36 30,48Z" fill="#EBC873" {S}/><path d="M62,32 Q100,42 138,32" fill="none" stroke="#C98B5E" stroke-width="5" stroke-linecap="round"/>',
        collar='round')
    # 教師：眼鏡、開襟毛衣、抱著一本書
    c['teacher'] = mk('rt', *SKIN['a'], 'side', '#3A2E2A', '#8FA3C9', '#6F86B5', '#4A5560', '#3F3029', 'calm',
        extra=f'<path d="M100,130 L100,216" stroke="{OUT}" stroke-width="2.6" opacity=".7"/><path d="M84,123 L100,140 L90,146Z M116,123 L100,140 L110,146Z" fill="#FFFBF2" {S}/><path d="M108,166 h30 q3,0 3,3 v34 q0,3 -3,3 h-30Z" fill="#C4574B" {S}/><path d="M108,166 v40" stroke="{OUT}" stroke-width="3"/><path d="M116,178 h16" stroke="#FFF4DF" stroke-width="2.4" stroke-linecap="round"/>',
        hat=f'<circle cx="83" cy="73" r="11" fill="#fff" fill-opacity=".25" {S}/><circle cx="117" cy="73" r="11" fill="#fff" fill-opacity=".25" {S}/><path d="M94,72 h12 M72,71 L56,68 M128,71 L144,68" fill="none" {S}/>',
        collar='none')
    # 牧師：素色襯衫與白色領片、披著一條披肩、拄著牧杖
    c['pastor'] = mk('rp', *SKIN['b'], 'thin', '#8C8078', '#F7F1E6', '#DDD2C0', '#5A5560', '#3F3029', 'gentle',
        extra=f'<path d="M84,123 Q100,136 116,123 L114,132 Q100,140 86,132Z" fill="#4A4350" {S}/><path d="M95,128 h10 v7 h-10Z" fill="#FFFFFF" stroke="{OUT}" stroke-width="2"/><path d="M74,128 L70,214 L84,216 L88,134Z M126,128 L130,214 L116,216 L112,134Z" fill="#9B86BD" {S}/><path d="M73,196 h12 M115,196 h12" stroke="#F5D58A" stroke-width="3"/><path d="M160,150 L166,290" stroke="#8A5A3C" stroke-width="6" stroke-linecap="round"/><path d="M160,150 Q158,118 174,116 Q190,116 186,134" fill="none" stroke="#8A5A3C" stroke-width="6" stroke-linecap="round"/>',
        collar='none')
    # 傳道：圍巾、斜背包、球鞋，隨時要出門的樣子
    c['evangelist'] = mk('re', *SKIN['c'], 'curly', '#2F2420', '#F2A765', '#DB8A45', '#4F6475', '#F3E6D0', 'smile',
        extra=f'<path d="M128,128 L72,206" stroke="#6B4A3A" stroke-width="7" stroke-linecap="round"/><path d="M54,194 h32 q5,0 5,5 v24 q0,5 -5,5 h-32 q-5,0 -5,-5 v-24 q0,-5 5,-5Z" fill="#8A5A3C" {S}/><path d="M49,206 h42" stroke="{OUT}" stroke-width="2.4"/><path d="M74,118 Q100,140 126,118 Q132,130 124,140 Q100,150 76,140 Q68,130 74,118Z" fill="#E4574B" {S}/><path d="M112,140 L122,178 L108,176 L104,144Z" fill="#E4574B" {S}/>',
        collar='none')
    # 使徒：風塵僕僕的斗篷、腰帶、涼鞋，腰間插著一卷書信
    c['apostle'] = mk('ra', *SKIN['c'], 'short', '#3A2A22', '#E8D9C0', '#CDB994', '#E8D9C0', '#8A5A3C', 'calm',
        back=f'<path d="M52,126 Q100,112 148,126 L160,236 Q100,250 40,236Z" fill="#B5654A" {S}/>',
        extra=f'<path d="M58,128 Q100,148 142,128 Q146,140 140,150 Q100,138 60,150 Q54,140 58,128Z" fill="#B5654A" {S}/><circle cx="100" cy="140" r="6" fill="#F5D58A" {S}/><path d="M54,184 Q100,196 146,184 L147,196 Q100,208 53,196Z" fill="#8A5A3C" {S}/><path d="M120,176 l22,-8 l4,10 l-22,8Z" fill="#FFF4DF" {S}/>',
        beard='#3A2A22', collar='none', hem='#CDB994')
    # ── 基督徒 NPC ──
    c['host'] = mk('n1', *SKIN['a'], 'side', '#8A5A3C', '#A8C8A0', '#7FA37A', '#6B5446', '#4A3B32', 'gentle', bun=True,
        extra=f'<path d="M76,150 L124,150 L130,222 Q100,230 70,222Z" fill="#FFF4DF" {S}/><path d="M80,150 Q78,132 90,126 M120,150 Q122,132 110,126" fill="none" {S}/><path d="M90,176 h20 v16 q-10,5 -20,0Z" fill="#F3E6D0" {S}/>', collar='round')
    c['welcome'] = mk('n0', *SKIN['b'], 'long', '#4A3228', '#F5D58A', '#E3B95C', '#6B5446', '#F3E6D0', 'smile',
        extra=f'<path d="M100,132 L100,216" stroke="{OUT}" stroke-width="2.6" opacity=".7"/><path d="M86,124 Q100,138 114,124" fill="none" {S}/><path d="M112,168 h20 v20 q-10,5 -20,0Z" fill="#EBC873" {S}/>', collar='none')
    c['elder'] = mk('n2', *SKIN['b'], 'thin', '#D9D2CC', '#C7B5DE', '#A592C4', '#7A6A5E', '#4A3B32', 'calm',
        extra=f'<path d="M58,128 Q100,150 142,128 Q150,150 146,176 Q100,160 54,176 Q50,150 58,128Z" fill="#E8D9C0" {S}/><path d="M92,142 Q100,152 108,142 L104,170 L96,170Z" fill="#E8D9C0" {S}/><path d="M158,196 L164,290" stroke="#8A5A3C" stroke-width="6" stroke-linecap="round"/><path d="M148,192 Q158,184 166,194" fill="none" stroke="#8A5A3C" stroke-width="6" stroke-linecap="round"/>', collar='none')
    c['traveler'] = mk('n3', *SKIN['c'], 'short', '#2A211D', '#F5D58A', '#E3B95C', '#5C6B73', '#6B5446', 'smile',
        back=f'<path d="M58,128 h84 q10,0 10,10 v62 q0,10 -10,10 h-84 q-10,0 -10,-10 v-62 q0,-10 10,-10Z" fill="#8FA89A" {S}/><path d="M56,112 h88 q8,0 8,8 v10 h-104 v-10 q0,-8 8,-8Z" fill="#C99A6B" {S}/>',
        extra=f'<path d="M74,128 L72,210 M126,128 L128,210" stroke="#6E8577" stroke-width="7" stroke-linecap="round"/><path d="M76,118 Q100,138 124,118 Q130,130 122,140 Q100,150 78,140 Q70,130 76,118Z" fill="#EFA89B" {S}/><path d="M112,140 L120,176 L106,174 L104,144Z" fill="#EFA89B" {S}/>', collar='none')
    c['weary'] = mk('n4', *SKIN['a'], 'side', '#2F2622', '#F7F1E6', '#DDD2C0', '#4A5560', '#3F3029', 'tired',
        extra=f'<path d="M88,128 Q100,170 100,184 Q100,170 112,128" fill="none" stroke="#7FB6CF" stroke-width="3"/><path d="M92,184 h16 v22 h-16Z" fill="#FFFBF2" {S}/><path d="M95,192 h10 M95,198 h7" stroke="{OUT}" stroke-width="1.8"/><path d="M148,170 L150,200" stroke="#3F3029" stroke-width="4"/><path d="M134,200 h30 q4,0 4,4 v30 q0,4 -4,4 h-30 q-4,0 -4,-4 v-30 q0,-4 4,-4Z" fill="#6B5446" {S}/>', collar='shirt', hem='#4A5560')
    # ── 特別關卡：往各各他的路 ──
    # 耶穌：素色長袍、肩上一條紅褐色的帶子、長髮與鬍子、頭上一圈細細的荊棘冠冕。
    # 他不是玩家能操控的角色；畫成溫和、疲憊而安靜的樣子，不畫傷口與血。
    thorn_crown = (f'<path d="M56,44 Q100,26 144,44" fill="none" stroke="#6E5A4C" stroke-width="5" stroke-linecap="round"/>'
                   f'<path d="M58,48 Q100,32 142,48" fill="none" stroke="#8A7868" stroke-width="3" stroke-linecap="round"/>'
                   + ''.join(f'<path d="M{x},{y} l{dx},-9" stroke="#6E5A4C" stroke-width="2.4" stroke-linecap="round"/>' for x, y, dx in [(66,42,-4),(80,36,-2),(96,33,1),(112,34,3),(126,37,4),(138,42,5)]))
    robe = f'<path d="M98,126 L132,214" stroke="#9E4A3C" stroke-width="10" stroke-linecap="round"/><path d="M98,126 L132,214" stroke="#B85C4A" stroke-width="5" stroke-linecap="round"/>'
    c['jesus'] = mk('jz', *SKIN['b'], 'long', '#4A3228', '#F3E9D8', '#DCCDB3', '#E9DCC6', '#8A5A3C', 'calm',
        extra=robe, beard='#4A3228', hat=thorn_crown, collar='round', hem='#E1D2B8')
    # 古利奈人西門：從鄉下來的人，頭巾、土色的外衣、斜背的布袋
    c['simon'] = mk('sm', *SKIN['c'], 'short', '#2A211D', '#C9A46B', '#AD8650', '#8A6B4E', '#6B5446', 'calm',
        extra=f'<path d="M70,128 L130,206" stroke="#7A5A3E" stroke-width="7" stroke-linecap="round"/>',
        hat=f'<path d="M50,58 Q48,22 100,16 Q152,22 150,58 Q126,44 100,44 Q74,44 50,58Z" fill="#E8D9C0" {S}/><path d="M50,58 Q100,40 150,58" fill="none" stroke="#B5654A" stroke-width="5"/>',
        beard='#2A211D', collar='none', hem='#AD8650')
    # 婦女們（路加福音 23:27）：頭紗蓋到肩上
    def veil(color):
        return (f'<path d="M44,74 Q40,14 100,10 Q160,14 156,74 Q160,120 150,150 L138,150 Q142,100 132,58 Q100,44 68,58 Q58,100 62,150 L50,150 Q40,120 44,74Z" fill="{color}" {S}/>')
    c['mourner-a'] = mk('ma', *SKIN['b'], 'long', '#3A2A22', '#B7A6CE', '#9A88B6', '#7A6A5E', '#6B5446', 'tired',
        hat=veil('#D9CCE6'), collar='none', hem='#9A88B6')
    c['mourner-b'] = mk('mb', *SKIN['a'], 'long', '#5A3F30', '#9DB7C9', '#7F9DB2', '#6B5446', '#4A3B32', 'tired',
        hat=veil('#EDE3D3'), collar='none', hem='#7F9DB2')
    # 路人
    c['onlooker-merchant'] = mk('om', *SKIN['b'], 'short', '#2F2622', '#E9C46A', '#D1A94A', '#6B5446', '#4A3B32', 'calm',
        extra=''.join(f'<path d="M{x},128 L{x - 4},214" stroke="#B5654A" stroke-width="5" opacity=".7"/>' for x in (78, 100, 122)),
        hat=f'<path d="M48,52 Q46,18 100,14 Q154,18 152,52 Q100,36 48,52Z" fill="#F3E6D0" {S}/><path d="M52,46 Q100,30 148,46" fill="none" stroke="#C4574B" stroke-width="5"/>',
        beard='#2F2622', collar='none')
    c['onlooker-youth'] = mk('oy', *SKIN['c'], 'curly', '#2A211D', '#A8C8A0', '#7FA37A', '#8A6B4E', '#6B5446', 'calm',
        extra=f'<path d="M56,186 Q100,198 144,186 L145,198 Q100,210 55,198Z" fill="#8A5A3C" {S}/>', collar='round')
    c['onlooker-mother'] = mk('ow', *SKIN['a'], 'bob', '#4A3228', '#EFA89B', '#D98372', '#6B5446', '#4A3B32', 'calm',
        extra=f'<path d="M76,150 L124,150 L130,222 Q100,230 70,222Z" fill="#F3E6D0" {S}/>',
        hat=f'<path d="M48,70 Q44,18 100,14 Q156,18 152,70 Q130,50 100,48 Q70,50 48,70Z" fill="#E6D3B3" {S}/>', collar='round')
    c['onlooker-shepherd'] = mk('os', *SKIN['c'], 'short', '#3A2A22', '#CDB994', '#B5A27C', '#7A6A5E', '#6B5446', 'calm',
        extra=f'<path d="M160,150 L166,290" stroke="#8A5A3C" stroke-width="6" stroke-linecap="round"/><path d="M160,150 Q158,118 174,116 Q190,116 186,134" fill="none" stroke="#8A5A3C" stroke-width="6" stroke-linecap="round"/>',
        hat=f'<path d="M48,58 Q46,18 100,14 Q154,18 152,58 Q126,42 100,42 Q74,42 48,58Z" fill="#8FA89A" {S}/><path d="M50,54 Q100,38 150,54" fill="none" stroke="#5E483B" stroke-width="4"/>',
        beard='#3A2A22', collar='none')
    return c
