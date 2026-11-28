"""溫暖點陣的色票：由原本「晨光」色票延伸出來的 40 色。所有點陣圖只能用這些顏色。
描邊統一用暖棕（outline），不用純黑；黑影用深靛紫。"""

P = {
    'outline': '#5e483b',
    'ink': '#4a3b32',
    'cream': '#fff4df',
    'cream_d': '#f1e2c4',
    'skin': '#ecc7a3',
    'skin_d': '#d4a27e',
    'hair': '#7a5642',
    'hair_d': '#4f3a30',
    'hair_g': '#b8ad9c',
    'hair_w': '#ebe3d6',
    'sage': '#a8c8a0',
    'sage_d': '#7fa57a',
    'sage_l': '#c9ddbf',
    'grass': '#9fc292',
    'grass_d': '#88af7e',
    'grass_l': '#b7d4a8',
    'sky': '#a8d8ea',
    'sky_d': '#7fb6cf',
    'water': '#8fc7de',
    'water_l': '#cde9f2',
    'apricot': '#f5d58a',
    'apricot_d': '#e0b464',
    'gold': '#f2c25c',
    'coral': '#efa89b',
    'coral_d': '#d98676',
    'lav': '#c7b5de',
    'lav_d': '#9f8bbd',
    'brown': '#9b7656',
    'brown_d': '#7a5a42',
    'wood': '#b48a62',
    'stone': '#cbc1b0',
    'stone_d': '#a69b8c',
    'stone_l': '#e3dbcc',
    'sand': '#ead9b4',
    'sand_d': '#d9c49b',
    'pave': '#e9dcc2',
    'roof': '#c9806b',
    'roof_d': '#a8644f',
    'blue': '#7d9cc4',
    'blue_d': '#5f7ea8',
    'olive': '#99a46a',
    'olive_d': '#7b8650',
    # 黑影：深靛紫，不是純黑
    'sh': '#3d3656',
    'sh_m': '#4f4869',
    'sh_l': '#6c6489',
    'eye': '#fff4df',
}


def rgba(name: str):
    h = P[name].lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)
