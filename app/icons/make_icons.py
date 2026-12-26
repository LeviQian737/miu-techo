"""Miu 手帳's app icons: Miu at the hot spring, the window's own scenery filling the whole icon, drawn from the
approved pixel pattern.

Writes next to this file:
  icon-1024.png                 the macOS-style icon (rounded square on transparent), for looking at
  icon-512.png, icon-192.png    the same, for the web app manifest ("any")
  maskable-512.png, maskable-192.png   full-bleed versions that a launcher may crop to its own shape ("maskable")
Run:  python3 app/icons/make_icons.py
"""
import pathlib, runpy
from PIL import Image, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).parent
DESIGN = HERE.parent.parent / 'design' / 'comnyang'
# the pattern script rewrites its export and preview when it runs: leave both files as they were
keep = {p: p.read_bytes() for p in (DESIGN / 'miu-comnyang-pattern.json', DESIGN / 'miu-comnyang-preview.png')}
P = runpy.run_path(str(DESIGN / 'make_miu_pattern.py'))
for p, b in keep.items(): p.write_bytes(b)
MIU = P['img']                                   # (x, y) -> colour: the sitting Miu, eyes and whiskers included

PAPER, INK, RIM = (239, 240, 234), (43, 43, 51), (220, 197, 158)
K = 4                                            # drawn at 4x, then scaled down

def hexc(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def lerp(a, b, t): return tuple(round(x + (y - x) * t) for x, y in zip(a, b))
def bez(p0, p1, p2, p3, n=24):
    return [tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3))
            for t in (i / n for i in range(n + 1))]

def scene(D):
    """The window's scenery, D px across (the scene is 220 units wide): sky, peaks, cedars, the bath, the floor boards."""
    u = D / 220
    im = Image.new('RGB', (D, D), hexc('#F3F3EC')); dr = ImageDraw.Draw(im, 'RGBA')
    U = lambda pts: [(x * u, y * u) for x, y in pts]
    for y in range(round(132 * u)):                                     # sky
        dr.line([(0, y), (D, y)], fill=lerp(hexc('#D3E0DF'), hexc('#F3F3EC'), y / (132 * u)))
    dr.polygon(U([(-6, 98), (34, 58), (52, 72), (92, 36), (128, 70), (150, 60), (196, 92), (226, 84), (226, 128), (-6, 128)]), fill=hexc('#C3D1D2'))
    for y in range(round(64 * u), round(100 * u)):                      # mist over the far ridge
        dr.line([(0, y), (D, y)], fill=(243, 243, 236, round(242 * (y - 64 * u) / (36 * u))))
    hills = [(-6, 110)] + bez((-6, 110), (22, 88), (46, 86), (72, 96)) + bez((72, 96), (100, 106), (120, 82), (152, 86)) \
          + bez((152, 86), (182, 90), (200, 100), (226, 92)) + [(226, 132), (-6, 132)]
    dr.polygon(U(hills), fill=hexc('#9FB6AF'))
    for y in range(round(94 * u), round(116 * u)):
        dr.line([(0, y), (D, y)], fill=(243, 243, 236, round(180 * (y - 94 * u) / (22 * u))))
    ridge = [(-6, 126)] + bez((-6, 126), (40, 112), (90, 118), (120, 114)) + bez((120, 114), (160, 110), (190, 116), (226, 110)) + [(226, 130), (-6, 130)]
    dr.polygon(U(ridge), fill=hexc('#6A8978'))
    hs = [15, 21, 13, 18, 24, 16, 20, 12, 19, 23, 14, 17, 22, 15, 20, 13, 18, 21, 16]; turned = {3: '#C9794B', 8: '#D7A85F', 14: '#B9603F'}
    x, i = -4, 0
    while x < 224:                                                      # the cedar ridge, three trees turned
        h, w = hs[i % len(hs)], 9 + (i * 5) % 4; base = 122 - (4 if 60 < x < 200 else 0)
        dr.polygon(U([(x, base), (x + w / 2, base - h), (x + w, base)]), fill=hexc(turned.get(i, '#5E7E6E' if i % 3 else '#6F8E7C')))
        x += w - 1.5; i += 1
    for y in range(round(124 * u), round(174 * u)):                     # the bath
        dr.line([(0, y), (D, y)], fill=lerp(hexc('#C6E0DB'), hexc('#A2CCC5'), (y - 124 * u) / (50 * u)))
    for cx, cy, rx, ry, f in [(14, 127, 17, 7.5, '#7C868B'), (42, 125, 12, 6, '#A3ABA9'), (66, 128, 9, 4.5, '#8D9699'),
                              (148, 126, 12, 5.5, '#8D9699'), (176, 128, 19, 8, '#737D83'), (206, 125, 13, 6.5, '#A3ABA9')]:
        dr.ellipse([(cx - rx) * u, (cy - ry) * u, (cx + rx) * u, (cy + ry) * u], fill=hexc(f))
    dr.rectangle([0, 173 * u, D, D], fill=hexc('#DCC59E')); dr.rectangle([0, 173 * u, D, 175.5 * u], fill=hexc('#BEA277'))
    for bx in (38, 94, 150, 206): dr.line([(bx * u, 176 * u), (bx * u, D)], fill=hexc('#C9AF83'), width=max(1, round(u)))
    return im

def miu(im, pu, cx, bottom):
    """Miu sitting, pu px per sprite pixel, outlined in white and ink as in the app; centred on cx, paws at bottom."""
    dr = ImageDraw.Draw(im)
    ring1 = {(x + a, y + b) for (x, y) in MIU for a in (-1, 0, 1) for b in (-1, 0, 1)}
    ring2 = {(x + a, y + b) for (x, y) in ring1 for a in (-1, 0, 1) for b in (-1, 0, 1)}
    xs, ys = [x for x, _ in ring2], [y for _, y in ring2]
    mid = ((min(xs) + max(xs) + 1) / 2 + 14) / 2                     # halfway between her outline's middle and her face's, so the tail doesn't push her aside
    left = round(cx - mid * pu); top = round(bottom - (max(ys) + 1) * pu)
    left -= left % 4; top -= top % 4                                   # on the 4x grid, so her pixels stay sharp when scaled down
    cell = lambda x, y, c: dr.rectangle([left + x * pu, top + y * pu, left + (x + 1) * pu - 1, top + (y + 1) * pu - 1], fill=c)
    for q in ring2: cell(*q, INK)
    for q in ring1: cell(*q, (255, 255, 255))
    for q, c in MIU.items(): cell(*q, hexc(c))

def icon(maskable):
    S = 1024 * K
    if maskable:                                                       # full bleed; Miu inside the middle 80% a launcher keeps
        o, body, pu = 0, S, 12 * K
    else:                                                              # the macOS grid: an 824 rounded square in 1024
        o, body, pu = 100 * K, 824 * K, 13 * K
    art = scene(body)
    miu(art, pu, body / 2, round(body * (0.86 if maskable else 0.93)))
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    if maskable:
        out.paste(art, (0, 0))
    else:                                                              # with a soft shadow under it, as macOS icons have
        r = 185 * K
        sh = Image.new('L', (S, S), 0); ImageDraw.Draw(sh).rounded_rectangle([o, o + 12 * K, o + body, o + body + 12 * K], r, fill=70)
        out.paste((0, 0, 0, 255), (0, 0), sh.filter(ImageFilter.GaussianBlur(18 * K)))
        m = Image.new('L', (body, body), 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, body - 1, body - 1], r, fill=255)
        out.paste(art, (o, o), m)
    return out.resize((1024, 1024), Image.LANCZOS)

anyi, mask = icon(False), icon(True)
anyi.save(HERE / 'icon-1024.png')
for n in (512, 192): anyi.resize((n, n), Image.LANCZOS).save(HERE / f'icon-{n}.png')
for n in (512, 192): mask.resize((n, n), Image.LANCZOS).save(HERE / f'maskable-{n}.png')
print('wrote icons in', HERE)
