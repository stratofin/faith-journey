"""像素畫布：所有點陣圖都用這裡的工具畫，顏色只能用 palette.py 的色票。"""
from __future__ import annotations
import math
from PIL import Image
from palette import P, rgba

class Canvas:
    def __init__(self, w: int, h: int):
        self.w, self.h = w, h
        self.px: list[list[str | None]] = [[None] * w for _ in range(h)]

    def set(self, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[y][x] = c

    def get(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.px[y][x]
        return None

    def rect(self, x, y, w, h, c):
        for yy in range(int(y), int(y + h)):
            for xx in range(int(x), int(x + w)):
                self.set(xx, yy, c)

    def ellipse(self, cx, cy, rx, ry, c, only_on=False):
        """實心橢圓。cx, cy 可以是 .5，畫出對稱的偶數寬度"""
        for yy in range(int(cy - ry - 1), int(cy + ry + 2)):
            for xx in range(int(cx - rx - 1), int(cx + rx + 2)):
                dx = (xx + 0.5 - cx) / max(rx, 0.01)
                dy = (yy + 0.5 - cy) / max(ry, 0.01)
                if dx * dx + dy * dy <= 1.0:
                    if only_on and self.get(xx, yy) is None:
                        continue
                    self.set(xx, yy, c)

    def line(self, x0, y0, x1, y1, c):
        n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
        for i in range(n + 1):
            t = i / max(n, 1)
            self.set(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, c)

    def outline(self, c=None, diagonal=False):
        """在所有不透明像素的外圍描一圈（暖棕色，不用純黑）"""
        c = c or 'outline'
        add = []
        for y in range(self.h):
            for x in range(self.w):
                if self.px[y][x] is not None:
                    continue
                nb = [(1, 0), (-1, 0), (0, 1), (0, -1)]
                if diagonal:
                    nb += [(1, 1), (-1, 1), (1, -1), (-1, -1)]
                if any((self.get(x + dx, y + dy) not in (None, c)) for dx, dy in nb):
                    add.append((x, y))
        for x, y in add:
            self.px[y][x] = c

    def shade_bottom(self, src, dst, rows=1):
        """把某個顏色區塊最下面幾列換成暗一階的顏色（簡單的立體感）"""
        for x in range(self.w):
            ys = [y for y in range(self.h) if self.px[y][x] == src]
            for y in ys:
                if self.get(x, y + rows) != src:
                    self.px[y][x] = dst

    def replace(self, a, b):
        for y in range(self.h):
            for x in range(self.w):
                if self.px[y][x] == a:
                    self.px[y][x] = b

    def paste(self, other: 'Canvas', ox, oy):
        for y in range(other.h):
            for x in range(other.w):
                c = other.px[y][x]
                if c is not None:
                    self.set(ox + x, oy + y, c)

    def flipped(self) -> 'Canvas':
        out = Canvas(self.w, self.h)
        for y in range(self.h):
            out.px[y] = list(reversed(self.px[y]))
        return out

    def rotated90(self) -> 'Canvas':
        """往右轉 90 度（倒下的姿勢用）"""
        out = Canvas(self.h, self.w)
        for y in range(self.h):
            for x in range(self.w):
                out.px[x][self.h - 1 - y] = self.px[y][x]
        return out

    def image(self) -> Image.Image:
        img = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        data = img.load()
        for y in range(self.h):
            for x in range(self.w):
                c = self.px[y][x]
                if c is not None:
                    data[x, y] = rgba(c)
        return img


def strip(frames: list[Canvas]) -> Image.Image:
    """把好幾格排成一條（Phaser 的 spritesheet）"""
    w, h = frames[0].w, frames[0].h
    img = Image.new('RGBA', (w * len(frames), h), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        img.paste(f.image(), (i * w, 0))
    return img


def noise(x, y, seed=0):
    """可重現的雜訊（0～1）"""
    n = (x * 374761393 + y * 668265263 + seed * 2147483647) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 0xFFFF
