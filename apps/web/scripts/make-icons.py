"""生成 PWA 图标（只用 Python 标准库，无需安装任何依赖）。

用法（在项目根目录）：python apps/web/scripts/make-icons.py
输出到 apps/web/public/：
  pwa-192.png / pwa-512.png      圆角图标（透明四角），用于桌面快捷方式
  maskable-512.png               满版背景，系统可裁成圆形/圆角，图案在安全区内
  apple-touch-icon.png (180)     满版背景，iOS 会自己加圆角
"""
import os
import struct
import zlib

BG = (0xFB, 0xE7, 0xEA)      # --pink
RING = (0xF2, 0xC9, 0xD0)    # --pink-line
INK = (0xA8, 0x50, 0x6A)     # --pink-ink
SS = 4                       # 超采样倍数，用于抗锯齿

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')


def in_round_rect(x, y, x0, y0, x1, y1, r):
    if x < x0 or x > x1 or y < y0 or y > y1:
        return False
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def letter_h(x, y, s, scale):
    """字母 H：两竖一横的圆角笔画。scale 是图案占画布的比例。"""
    w = s * scale
    ox = (s - w) / 2
    oy = (s - w) / 2
    stroke = w * 0.17
    r = stroke / 2
    left = in_round_rect(x, y, ox + w * 0.16, oy + w * 0.1, ox + w * 0.16 + stroke, oy + w * 0.9, r)
    right = in_round_rect(x, y, ox + w * 0.84 - stroke, oy + w * 0.1, ox + w * 0.84, oy + w * 0.9, r)
    bar = in_round_rect(x, y, ox + w * 0.16, oy + w * 0.5 - stroke / 2, ox + w * 0.84, oy + w * 0.5 + stroke / 2, r)
    return left or right or bar


def sample(x, y, s, full_bleed):
    """返回 (r,g,b,a)，坐标为高精度画布像素"""
    if letter_h(x, y, s, 0.46 if full_bleed else 0.5):
        return INK + (255,)
    if full_bleed:
        return BG + (255,)
    pad = s * 0.04
    rad = s * 0.22
    border = s * 0.025
    if in_round_rect(x, y, pad, pad, s - pad, s - pad, rad):
        if in_round_rect(x, y, pad + border, pad + border, s - pad - border, s - pad - border, rad - border):
            return BG + (255,)
        return RING + (255,)
    return (0, 0, 0, 0)


def render(size, full_bleed):
    big = size * SS
    rows = []
    for py in range(size):
        row = bytearray([0])  # PNG 每行的过滤类型
        for px in range(size):
            acc = [0, 0, 0, 0]
            for sy in range(SS):
                for sx in range(SS):
                    r, g, b, a = sample(px * SS + sx + 0.5, py * SS + sy + 0.5, big, full_bleed)
                    acc[0] += r * a
                    acc[1] += g * a
                    acc[2] += b * a
                    acc[3] += a
            n = SS * SS
            a = acc[3] / n
            if acc[3]:
                row += bytes([round(acc[0] / acc[3]), round(acc[1] / acc[3]), round(acc[2] / acc[3]), round(a)])
            else:
                row += bytes([0, 0, 0, 0])
        rows.append(bytes(row))
    return png(size, size, b''.join(rows))


def png(w, h, raw):
    def chunk(tag, data):
        c = struct.pack('>I', len(data)) + tag + data
        return c + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)
    ihdr = struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')


def main():
    jobs = [
        ('pwa-192.png', 192, False),
        ('pwa-512.png', 512, False),
        ('maskable-512.png', 512, True),
        ('apple-touch-icon.png', 180, True),
    ]
    for name, size, full in jobs:
        path = os.path.normpath(os.path.join(OUT, name))
        with open(path, 'wb') as f:
            f.write(render(size, full))
        print(f'{name}  {size}x{size}  {os.path.getsize(path)} bytes')


if __name__ == '__main__':
    main()
