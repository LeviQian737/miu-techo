"""More poses for pixel Miu, drawn on top of the approved pattern (make_miu_pattern.py).

Every pose keeps the approved head pixel for pixel (ears, forehead stripes, cheek dashes, blush, the ω mouth)
and redraws only the body, the limbs and the props. A pose is a list of named layers; a layer is a list of
[x, y, colour] in the sprite's own coordinates (the sitting cat spans x 0-32, y 2-35), later layers on top.

Writes, next to this file:
  miu-poses.json          the layers of every pose (what the app's sprite will be built from)
  miu-poses-preview.png   one sheet with all of them, for looking at
Run:  python3 design/comnyang/make_miu_poses.py
"""
import json, pathlib, runpy
from PIL import Image, ImageDraw, ImageFont

HERE = pathlib.Path(__file__).parent
_keep = (HERE / 'miu-comnyang-pattern.json').read_bytes()
P = runpy.run_path(str(HERE / 'make_miu_pattern.py'))
(HERE / 'miu-comnyang-pattern.json').write_bytes(_keep)   # that script stamps its export with the time: leave the file as it was
SHAPES, paint, inside = P['SHAPES'], P['paint'], P['inside']
GRAY, STRIPE, WHITE, PALE = P['GRAY'], P['STRIPE'], P['WHITE'], P['PALE']
RING_DARK, RING_LIGHT = P['RING_DARK'], P['RING_LIGHT']
DARK, PINK, SHADE, MIST = '#1E1E22', '#E88A9A', '#777B81', '#B4C4C7'
WOOD, WOOD2, HINOKI, HOOP = '#C99E6A', '#A87E4E', '#DCC59E', '#8A6B45'
WATER, RIPPLE = '#A9D6D1', '#DDF0EE'
YU, YU_LIGHT, YU_DARK, TEA = '#3F877F', '#6FB0A8', '#2F6A63', '#C3CF8E'
KOI, KOI_DARK = '#E8853A', '#C4621F'

# ---------- helpers ----------
def rect(x, y, w, h, c): return [[x + i, y + j, c] for j in range(h) for i in range(w)]
def px(pts, c): return [[x, y, c] for x, y in pts]
def shift(cells, dx, dy): return [[x + dx, y + dy, c] for x, y, c in cells]
def flip(cells): return [[27 - x, y, c] for x, y, c in cells]          # the cat is symmetric around x = 13.5
def sym(cells): return cells + flip(cells)
def rows(strs, x0, y0, pal): return [[x0 + i, y0 + j, pal[ch]] for j, r in enumerate(strs) for i, ch in enumerate(r) if ch in pal]
def poly(points, c):
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return [[x, y, c] for y in range(min(ys), max(ys)) for x in range(min(xs), max(xs)) if inside(points, x + .5, y + .5)]
def recolor(cells, where, c): return [[x, y, c if where(x, y) else col] for x, y, col in cells]
def limb(x0, y0, x1, y1, w=3, band=None, paw=2):
    """A leg from (x0, y0) to (x1, y1): w wide, an optional tabby band part-way along, a pale paw at the end."""
    n = max(abs(x1 - x0), abs(y1 - y0)); out = {}
    for i in range(n + 1):
        x, y = round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n)
        c = PALE if i > n - paw else STRIPE if band is not None and i == band else GRAY
        for a in range(w):
            for b in range(w): out[(x + a, y + b)] = c
    return [[x, y, c] for (x, y), c in out.items()]

def zone(z, dx=0, dy=0):
    return [[x + dx, y + dy, paint[z].get((x, y), GRAY)] for (x, y) in sorted(SHAPES[z]['cells'], key=lambda c: (c[1], c[0]))]
BODY = zone('body')
def body_rows(y0, y1): return [c for c in BODY if y0 <= c[1] <= y1]

WHISKERS = rect(0, 14, 5, 1, DARK) + rect(23, 14, 5, 1, DARK) + rect(0, 17, 6, 1, DARK) + rect(23, 17, 6, 1, DARK)
EYES = {
    'open':  rect(8, 11, 3, 3, DARK) + rect(17, 11, 3, 3, DARK),
    'happy': sym(px([(7, 13), (8, 12), (9, 11), (10, 12), (11, 13)], DARK)),          # ^ ^
    'calm':  sym(px([(7, 11), (8, 12), (9, 13), (10, 12), (11, 11)], DARK)),          # closed, content
    'down':  rect(9, 12, 3, 3, DARK) + rect(18, 12, 3, 3, DARK),                      # looking down and to the side
    # a sideways glance: the pupils slide to one side and a sliver of white shows behind them
    'side':  rect(9, 11, 3, 3, DARK) + rect(18, 11, 3, 3, DARK) + rect(7, 11, 2, 3, WHITE) + rect(16, 11, 2, 3, WHITE),
    'drift': rect(9, 11, 3, 3, DARK) + rect(18, 11, 3, 3, DARK),                      # on their way to the side: no white showing yet
    'blink': px([(8, 12), (9, 12), (10, 12), (17, 12), (18, 12), (19, 12)], DARK),
}
def head(dx=0, dy=0, eyes='open', extra=()):
    return shift(WHISKERS + zone('earL') + zone('earR') + zone('head') + EYES[eyes] + list(extra), dx, dy)

def tail_out(x0, x1, y, up=()):
    """A ringed tail lying straight from x0 to x1 (two rows at y), then the cells in `up` for the tip."""
    out = []
    for x in range(x0, x1 + 1):
        c = RING_LIGHT if ((x - x0) // 2) % 2 else RING_DARK
        out += [[x, y, c], [x, y + 1, c]]
    return out + px(up, RING_DARK)

CUP = rows(['rttttttr', 'cccccccc', 'ccwccccc', 'cccccccc', 'cccccccc', '.dddddd.'], 0, 0,
           {'r': YU_LIGHT, 't': TEA, 'c': YU, 'w': WHITE, 'd': YU_DARK})
STEAM = rows(['.W', 'W.', 'W.', '.W'], 0, 0, {'W': MIST})   # drawn without Miu's outline (layers named fx…)
FISH = rows(['.oooo..o', 'oooooooo', 'owwwoo.o'], 0, 0, {'o': KOI, 'w': WHITE})
BIG_FISH = rows(['...ooooo.....o', '.oooooooooo.oo', 'okooooooooooo.', '.wwwwwwooo..oo', '...www.......o'], 0, 0, {'o': KOI, 'w': '#F6E3D3', 'k': DARK})

# ---------- the poses ----------
POSES = {}
def pose(key, name, note):
    def reg(fn): POSES[key] = {'name': name, 'note': note, 'layers': fn()}; return fn
    return reg

def wisp(x, y, phase):
    """One curl of steam at its four ages: it appears low, rises two pixels a step swaying side to side, and thins out."""
    pat = [['.W', 'W.', 'W.', '.W'], ['W.', '.W', '.W', 'W.']][phase % 2]
    if phase == 0: pat = pat[2:]
    if phase == 3: pat = pat[:2]
    return rows(pat, x, y - 2 * phase + (2 if phase == 0 else 0), {'W': MIST})
def soak_layers(t=1, tub=True):
    """Miu in the tub at step t of an eight-step loop: steam rising, ripples shifting, a slow breath (she sinks a pixel and comes back).
    tub=False leaves the tub and its water out: the app's window has a bath of its own to sit her in."""
    dy = 3 + (1 if t % 8 >= 4 else 0)
    r = (t // 2) % 2                                             # the ripples slide a pixel and back
    towel = rect(10, 4, 8, 4, WHITE) + rect(11, 4, 1, 4, YU_LIGHT) + rect(13, 4, 1, 4, YU_LIGHT) + rect(10, 7, 8, 1, PALE)
    tub = []
    for y in range(26, 36):                                   # a round wooden tub: staves, two hoops, a paler rim
        inset = {33: 1, 34: 1, 35: 2}.get(y, 0)
        tub += rect(-4 + inset, y, 36 - 2 * inset, 1, HOOP if y in (29, 33) else WOOD)
    tub = recolor(tub, lambda x, y: y not in (29, 33) and x in (1, 7, 13, 19, 25), WOOD2)
    tub += rect(-4, 25, 36, 1, HINOKI) + rect(-4, 26, 36, 1, WOOD2)
    water = rect(-3, 22, 34, 3, WATER) + rect(-2 + r, 23, 3, 1, RIPPLE) + rect(26 - r, 22, 3, 1, RIPPLE) + rect(27 + r, 24, 2, 1, RIPPLE)
    steam = ['fxSteam', wisp(-6, 12, t % 4) + wisp(32, 9, (t + 2) % 4) + wisp(28, 1, (t + 1) % 4)]
    if not tub: return [['body', shift(body_rows(19, 27), 0, dy)], ['head', head(0, dy, 'calm')], ['towel', shift(towel, 0, dy - 3)], steam]
    return [
        ['tubBack', rect(-3, 21, 34, 1, HINOKI) + rect(-4, 22, 1, 3, HINOKI) + rect(31, 22, 1, 3, HINOKI)],
        ['water', water],
        ['body', shift(body_rows(19, 21), 0, dy)],
        ['head', head(0, dy, 'calm')],
        ['towel', shift(towel, 0, dy - 3)],
        ['tub', tub],
        ['paws', rect(5, 24, 4, 2, PALE) + rect(19, 24, 4, 2, PALE)],
        steam,
    ]
POSES['soak'] = {'name': '泡汤', 'note': '休息', 'layers': soak_layers()}

CUP_TIPPED = rows(['rrrrrrrr'], 0, 0, {'r': YU_LIGHT}) + CUP[8:]          # tipped towards her: the tea no longer shows
def tea_layers(cup_y=22, eyes='happy', steam=0, nod=0):
    """Miu holding her cup at cup_y (22 = resting on her chest, 15 = at her mouth). steam: 0 / 1 = the two shapes it takes, None = none."""
    sipping = cup_y <= 16
    wisps = [] if steam is None else px([[(12, 20), (13, 19), (15, 20), (16, 19)], [(13, 20), (12, 19), (16, 20), (15, 19)]][steam], WHITE)
    return [
        ['tail', zone('tail')], ['body', BODY], ['legs', zone('legFl') + zone('legFr')],
        ['head', head(0, nod, eyes)],
        ['cup', shift(CUP_TIPPED if sipping else CUP, 10, cup_y)],
        ['paws', rect(8, cup_y + 1, 2, 3, PALE) + rect(18, cup_y + 1, 2, 3, PALE)],
        ['steam', shift(wisps, 0, cup_y - 22)],
    ]
POSES['tea'] = {'name': '喝茶', 'note': '短休息', 'layers': tea_layers()}
# hold (the steam wavers) -> lift -> sip, head tipped back -> lower -> a pleased nod
TEA_CLIP = [(tea_layers(steam=0), 420), (tea_layers(steam=1), 420), (tea_layers(steam=0), 420), (tea_layers(steam=1), 420),
            (tea_layers(19, 'calm', None), 170), (tea_layers(15, 'calm', None, -1), 1000), (tea_layers(19, 'calm', None), 170),
            (tea_layers(steam=0, nod=1), 320)]

def groom_layers(step='lick'):
    """Washing: 'lick' = paw at her mouth, tongue on it · 'paw' = the same, tongue in · 'high' / 'low' = the wet paw wiping her face."""
    base = [['tail', zone('tail')], ['body', BODY], ['legs', zone('legFl') + zone('legFr')]]
    if step in ('lick', 'paw'):
        nod = 1 if step == 'lick' else 0
        arm = rect(9, 23, 10, 4, GRAY) + rect(14, 25, 6, 3, GRAY) + rect(12, 22, 6, 3, GRAY)   # (the first piece hides the slivers of bib the arm leaves) + rect(12, 23, 6, 1, STRIPE) + px([(11, 22), (11, 23), (11, 24), (13, 25), (13, 26), (13, 27)], SHADE)
        paw = rect(10, 18, 7, 4, PALE) + px([(12, 18), (14, 18)], SHADE) + px([(10, 18), (16, 18)], GRAY)
        tongue = px([(12, 18), (13, 18), (14, 18), (13, 19)], PINK) if step == 'lick' else []
        return base + [['head', head(0, nod, 'calm')], ['arm', arm], ['paw', paw], ['tongue', tongue]]
    top = 9 if step == 'high' else 13                              # the paw over her eye, then down on her cheek
    arm = rect(17, top + 4, 4, 27 - (top + 4), GRAY) + rect(17, top + 6, 4, 1, STRIPE) + rect(17, 22, 4, 1, STRIPE)
    arm += rect(16, top + 4, 1, 27 - (top + 4), SHADE)
    paw = rect(16, top, 6, 4, PALE) + px([(18, top), (20, top)], SHADE) + px([(16, top), (21, top)], GRAY)
    return base + [['head', head(1, 0, 'calm')], ['arm', arm], ['paw', paw]]
POSES['groom'] = {'name': '舔爪洗脸', 'note': '待机', 'layers': groom_layers()}
# three licks, two wipes down the face, a breath with the paw still up
GROOM_CLIP = [(groom_layers('lick'), 230), (groom_layers('paw'), 200)] * 3 + [(groom_layers('high'), 260), (groom_layers('low'), 260)] * 2 \
             + [(groom_layers('paw'), 500)]

def sit_layers(eyes='open'):
    return [['tail', zone('tail')], ['body', BODY], ['legs', zone('legFl') + zone('legFr')], ['head', head(0, 0, eyes)]]
POSES['sideeye'] = {'name': '侧眼偷看', 'note': '删记录 / 提前结束时', 'layers': sit_layers('side')}
# looking ahead -> the eyes slide over -> a long look -> back, as if nothing happened -> a blink -> one more quick peek
SIDE_CLIP = [(sit_layers('open'), 800), (sit_layers('drift'), 90), (sit_layers('side'), 1200), (sit_layers('drift'), 70), (sit_layers('open'), 260),
             (sit_layers('blink'), 110), (sit_layers('open'), 520), (sit_layers('drift'), 70), (sit_layers('side'), 480), (sit_layers('open'), 400)]

CUP_PAL = {'r': YU_LIGHT, 't': TEA, 'c': YU, 'w': WHITE, 'd': YU_DARK}
CUP_LEANING = rows(['...rttttr', '...cccccc', '..ccwccc.', '..cccccc.', '.cccccc..', '.dddddd..'], 0, 0, CUP_PAL)
CUP_FALLING = rows(['.ccccr', 'dccwct', 'dcccct', 'dcccct', 'dcccct', 'dcccct', 'dcccct', '.ccccr'], 0, 0, CUP_PAL)   # on its side, mouth first
def push_layers(eyes='open', cup=None, lean=False, reach=None, fall=None, fx=()):
    """Miu behind a table. cup: x of an upright cup on the table · lean: the cup tipping over the edge · reach: x her paw has got to
    (None = both paws resting) · fall: (x, y) of the cup in the air."""
    table = rect(-3, 24, 35, 1, WOOD) + rect(-3, 25, 35, 1, WOOD2) + rect(-1, 26, 2, 10, WOOD2) + rect(28, 26, 2, 10, WOOD2)
    if reach is None: arm = rect(17, 22, 4, 2, PALE)
    else: arm = rect(19, 20, reach - 19, 3, GRAY) + rect(21, 20, 1, 3, STRIPE) + rect(19, 23, reach - 19, 1, SHADE) + rect(reach, 20, 3, 4, PALE)
    thing = shift(CUP_LEANING, 26, 18) if lean else shift(CUP, cup, 18) if cup is not None else shift(CUP_FALLING, *fall) if fall else []
    return [['body', body_rows(19, 23)], ['head', head(0, 0, eyes)], ['table', table], ['pawRest', rect(7, 22, 4, 2, PALE)],
            ['cup', thing], ['arm', arm], ['fxFall', list(fx)]]
POSES['push'] = {'name': '把东西推下桌', 'note': '很久没开始任务', 'layers': push_layers(lean=True, reach=25)}
# a glance at the cup -> she looks at you -> a paw on it -> a nudge -> another, to the very edge, still looking at you
# -> it tips -> it falls, she watches it go -> gone; she is pleased
STREAKS = px([(32, 21), (32, 22), (35, 22), (35, 23)], MIST)
CRASH = px([(30, 35), (31, 33), (33, 32), (35, 33), (36, 35), (33, 35)], MIST) + px([(32, 34), (34, 34)], TEA)
PUSH_CLIP = [(push_layers('side', cup=21), 800), (push_layers('open', cup=21), 600), (push_layers('open', cup=21, reach=18), 300),
             (push_layers('open', cup=23, reach=20), 350), (push_layers('open', cup=25, reach=22), 900), (push_layers('open', lean=True, reach=25), 240),
             (push_layers('down', fall=(31, 25), reach=25, fx=STREAKS), 170), (push_layers('happy', reach=None, fx=CRASH), 300),
             (push_layers('happy', reach=None), 1100)]

# ---------- Miu from the side, facing left (drawn for running) ----------
# The same face read in profile: forehead stripes above one round eye, the cheek dash and the blush behind it,
# white fur around half of the ω mouth, this side's whiskers across the cheek. 20 wide, 16 tall, both ears pink inside,
# the near one leaning back.
SIDE_PAL = {'g': GRAY, 's': STRIPE, 'k': DARK, 'w': WHITE, 'b': P['BLUSH'], 'm': P['MOUTH'], 'p': P['PINK_EAR'], 'f': SHADE}
SIDE_EARS = [
    '...............g',
    '.....g........gg',
    '....ggg......gpg',
    '....gpgg....gppg',
    '...ggpgg...ggpgg',
    '...ggggggg.gggggg',
]
SIDE_HEAD = [
    '....gggggggggggg',
    '...ggsgsgsggggggg',
    '..gggsgsgsgggggggg',
    '.ggggsgsgsggggggggg',
    '.ggggggggggggggggggg',
    '.ggggggggggggggggggg',
    '.ggggggggggggggggggg',
    '.gggggkkkgggggggsggg',
    '.gggggkkkggggggssggg',
    'ggggggkkkggggggggggg',
    'gwwwwwgggggggggggggg',
    'gmwwwwwgbbgggggggggg',
    'gmwmwwwgggggggggggg',
    '.gmmwwgggggggggggg',
    '...ggggggggggggg',
    '......ggggggggg',
]
SIDE_EYES = {'open': rect(6, 7, 3, 3, DARK), 'down': rect(6, 8, 3, 3, DARK),                 # looking ahead / down at the water
             'happy': px([(5, 9), (6, 8), (7, 7), (8, 8), (9, 9)], DARK),                          # ^
             'calm': px([(5, 7), (6, 8), (7, 9), (8, 8), (9, 7)], DARK)}                           # closed, sleepy
def side_head(x, y, eye='open'):
    # this side's whiskers lie across the cheek behind the blush, as far from the mouth as in the front view;
    # the other side's are hidden behind the face
    whiskers = rect(11, 10, 6, 1, DARK) + rect(10, 13, 6, 1, DARK)
    face = rows(SIDE_HEAD, 0, 0, dict(SIDE_PAL, k=GRAY)) + SIDE_EYES[eye]
    return shift(rows(SIDE_EARS, 0, -6, SIDE_PAL) + face + whiskers, x, y)
def leg(x0, y0, x1, y1, w=3, band=3):
    """A slim leg from hip (x0, y0) to paw (x1, y1): w thick across its direction, a tabby band, a pale paw."""
    dx, dy = x1 - x0, y1 - y0; steep = abs(dy) >= abs(dx); n = max(abs(dx), abs(dy)); out = {}
    for i in range(n + 1):
        x, y = round(x0 + dx * i / n), round(y0 + dy * i / n)
        c = PALE if i >= n - 1 else STRIPE if i == band else GRAY
        for k in range(w): out[(x + k, y) if steep else (x, y + k)] = c
    if steep: out.update({(x1 + k, y1 + 1): PALE for k in range(-1 if dx < 0 else 0, w + (0 if dx < 0 else 1))})   # the paw points the way the leg leans
    else: out.update({(x1 + (-1 if dx < 0 else 1), y1 + k): PALE for k in range(w)})
    return [[x, y, c] for (x, y), c in out.items()]
def ringed(x0, y0, x1, y1):
    """A ringed tail from (x0, y0) to (x1, y1), two thick, dark at the tip."""
    n = abs(x1 - x0); out = []
    for i in range(n + 1):
        x, y = x0 + i, round(y0 + (y1 - y0) * i / n)
        c = RING_DARK if i >= n - 1 or (i // 2) % 2 == 0 else RING_LIGHT
        out += [[x, y, c], [x, y + 1, c]]
    return out

# A smaller side head (16 wide, 13 tall) for the poses where Miu is at her full length (running, stretching): the same
# features, closer together. Fishing keeps the larger one, where she sits and the head carries the picture.
SMALL_EARS = ['............g', '....g......gg', '...gpg....gpg', '...gpgg..ggpgg', '..gggggg.gggggg']
SMALL_HEAD = [
    '...ggggggggggg',
    '..ggsgsgsgggggg',
    '.gggsgsgsggggggg',
    '.ggggggggggggggg',
    '.ggggggggggggggg',
    '.gggggggggggsgg',
    '.ggggggggggssgg',
    'gggggggggggggggg',
    'gwwwwggggggggggg',
    'gmwwwgbbgggggggg',
    'gmwmwgggggggggg',
    '.gmmwggggggggg',
    '...gggggggggg',
]
SMALL_EYES = {'open': rect(4, 5, 3, 3, DARK), 'happy': px([(3, 7), (4, 6), (5, 5), (6, 6), (7, 7)], DARK),
              'calm': px([(3, 5), (4, 6), (5, 7), (6, 6), (7, 5)], DARK)}
def small_head(x, y, eye='open'):
    whiskers = rect(9, 8, 5, 1, DARK) + rect(8, 11, 5, 1, DARK)
    return shift(rows(SMALL_EARS, 0, -5, SIDE_PAL) + rows(SMALL_HEAD, 0, 0, SIDE_PAL) + SMALL_EYES[eye] + whiskers, x, y)

# The run is a five-frame gallop, left to right in time:
#   1 in the air, stretched out   2 front paws land   3 gathered over the front paws, back legs swinging in
#   4 back paws land under the belly, front paws lift   5 back legs push off, front legs reach out   -> 1
# Per frame: how far the body is lifted, how much the back humps, the head's nod, where each paw is
# (front near, front far, back near, back far; the ground is y = 33), the tail tip, the width of the shadow.
GROUND = 33
RUN = [
    dict(name='腾空',     lift=4, arch=0, nod=0,  paws=[(9, 26), (5, 22), (44, 26), (48, 21)],  tail=(49, 8),  shadow=12),
    dict(name='前爪落地', lift=1, arch=0, nod=1,  paws=[(14, 32), (9, 30), (43, 28), (47, 24)], tail=(49, 11), shadow=20),
    dict(name='收拢',     lift=0, arch=1, nod=1,  paws=[(21, 32), (15, 32), (30, 27), (34, 26)], tail=(49, 14), shadow=24),
    dict(name='后爪落地', lift=1, arch=2, nod=0,  paws=[(14, 27), (10, 24), (31, 32), (37, 32)], tail=(49, 13), shadow=22),
    dict(name='蹬地',     lift=2, arch=0, nod=-1, paws=[(11, 27), (7, 23), (39, 32), (43, 31)], tail=(49, 10), shadow=16),
]
def run_frame(f):
    up = -f['lift']
    body = poly([(13, 21), (16, 16), (28, 15 - f['arch']), (37, 15), (40, 17), (40, 21), (38, 24), (16, 24), (13, 23)], GRAY)
    body = recolor(body, lambda x, y: x in (23, 27, 31, 35) and y <= 17, STRIPE)
    body = recolor(body, lambda x, y: x <= 16 and y >= 20, WHITE)          # the white chest
    hips = [(18, 22 + up), (16, 21 + up), (35, 22 + up), (37, 21 + up)]     # front near, front far, back near, back far
    legs = [leg(hx, hy, px_, py_) for (hx, hy), (px_, py_) in zip(hips, f['paws'])]
    far = [[x, y, {GRAY: SHADE, PALE: '#BFC2C7'}.get(c, c)] for x, y, c in legs[1] + legs[3]]   # the far pair sits a shade darker
    w = f['shadow']
    shadow = rect(27 - w // 2, GROUND + 2, w, 1, '#D6D7D0') + rect(27 - w // 2 + 2, GROUND + 3, w - 4, 1, '#D6D7D0')
    return [['fxShadow', shadow], ['tail', ringed(40, 16 + up, *f['tail'])], ['legsFar', far], ['body', shift(body, 0, up)],
            ['legsNear', legs[0] + legs[2]], ['head', small_head(2, 6 + up + f['nod'])]]
for i, f in enumerate(RUN):
    POSES['run%d' % (i + 1)] = {'name': '跑步 %d · %s' % (i + 1, f['name']), 'note': '运动类任务' if i == 0 else '', 'layers': run_frame(f)}

# The stretch, from the side. t runs from 0 (standing on four legs) to 1 (the full bow: chest on the ground, front legs
# out along it, rump in the air, tail straight up); the frames in between are what make it read as one movement.
def tail_to(x0, y0, x1, y1, tip=()):
    n = max(abs(x1 - x0), abs(y1 - y0)); steep = abs(y1 - y0) > abs(x1 - x0); out = []
    for i in range(n + 1):
        x, y = round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n)
        c = RING_DARK if i >= n - 1 or (i // 2) % 2 == 0 else RING_LIGHT
        out += [[x, y, c], [x + 1, y, c] if steep else [x, y + 1, c]]
    return out + px(tip, RING_DARK)
def stretch_layers(t=1.0, eye='happy', reach=0, flick=False):
    ys, yr = 15 + round(9 * t), 15 - round(2 * t)                 # the height of the shoulders and of the rump
    body = poly([(13, ys + 6), (16, ys + 1), (37, yr), (40, yr + 2), (40, yr + 6), (38, yr + 9), (16, ys + 9), (13, ys + 8)], GRAY)
    top = {x: min(y for bx, y, _ in body if bx == x) for x in (23, 27, 31, 35)}
    body = recolor(body, lambda x, y: x in top and y - top[x] in (0, 1, 2), STRIPE)
    body = recolor(body, lambda x, y: x <= 16 and y >= ys + 5, WHITE)                               # the white chest
    paw_x = round(18 - 15 * t) - reach                           # the front paws slide forward as the chest goes down
    def front(hx, hy, px_):
        flat = abs(px_ - hx) > GROUND - 1 - hy                   # a leg lying forward ends a row higher, so it stays on the ground
        return leg(hx, hy, px_, GROUND - 2 if flat else GROUND - 1)
    far = front(16, ys + 6, paw_x - 3) + leg(37, yr + 6, 39, GROUND - 1)
    near = front(18, ys + 7, paw_x) + leg(35, yr + 7, 36, GROUND - 1)
    far = [[x, y, {GRAY: SHADE, PALE: '#BFC2C7'}.get(c, c)] for x, y, c in far]
    if t >= 1: tail = tail_to(39, yr, 41, yr - 11, tip=[(43, 1), (44, 1), (44, 2), (45, 2)] if flick else [(40, 1), (39, 1), (38, 2), (39, 2)])
    else: tail = tail_to(40, yr + 2, round(48 - 3 * t), round(yr + 6 - 16 * t))
    head_at = (2 - round(2 * t), ys - 9 + round(2 * t))
    return [['tail', tail], ['legsFar', far], ['body', body], ['legsNear', near], ['head', small_head(*head_at, eye)]]
POSES['stretch'] = {'name': '伸懒腰', 'note': '休息结束', 'layers': stretch_layers()}
# standing, sleepy -> down in three steps -> held, the paws reach and the tail tip flicks twice -> up in three steps, awake
STRETCH_CLIP = [(stretch_layers(0, 'calm'), 700),
                (stretch_layers(.25, 'calm'), 110), (stretch_layers(.5, 'calm'), 110), (stretch_layers(.75, 'calm'), 110),
                (stretch_layers(1), 340), (stretch_layers(1, reach=1, flick=True), 300), (stretch_layers(1), 300), (stretch_layers(1, reach=1, flick=True), 300),
                (stretch_layers(1), 260), (stretch_layers(.75), 120), (stretch_layers(.5), 120), (stretch_layers(.25), 120), (stretch_layers(0, 'open'), 900)]

# Fishing, from the side: Miu sits at the edge of a small pond (the ground is y = 33, the pond lies in front of her paws).
#   1 watching   2 still watching, the tail tip flicks   3 paw up   4 paw down, a splash, the fish jumps   5 fish in her mouth
HANGING_FISH = rows(['o..o', '.oo.', '.oo.', 'oooo', 'owoo', 'owoo', 'oooo', 'okoo', '.oo.'], 0, 0, {'o': KOI, 'w': '#F6E3D3', 'k': DARK})
def fish_frame(head_at, eye, paw, tip_up, fish, extra=(), fx=()):
    body = poly([(12, 22), (17, 17), (24, 17), (31, 19), (37, 23), (40, 28), (40, 34), (21, 34), (19, 29), (12, 27)], GRAY)
    stripes = {(21, 17), (21, 18), (21, 19), (25, 17), (25, 18), (25, 19), (29, 19), (29, 20), (29, 21), (33, 21), (33, 22), (33, 23)}
    body = recolor(body, lambda x, y: (x, y) in stripes, STRIPE)
    body = recolor(body, lambda x, y: x <= 15 and 22 <= y <= 26, WHITE)                               # the white chest
    body = recolor(body, lambda x, y: (x, y) in {(28, 24), (27, 25), (26, 26), (25, 27), (25, 28), (25, 29), (25, 30)}, SHADE)   # the curve of the thigh
    body += rect(18, 27, 3, 7, GRAY)                                                                  # the belly, between the front legs and the haunch
    foot = rect(21, 32, 6, 2, PALE)
    tail = ringed(28, 32, 41, 32) + (px([(42, 31), (43, 30), (43, 29), (44, 28)], RING_DARK) if tip_up else px([(42, 32), (42, 33), (43, 33)], RING_DARK))
    far_leg = [[x, y, {GRAY: SHADE, PALE: '#BFC2C7'}.get(c, c)] for x, y, c in leg(11, 26, 11, 32)]
    near_leg = leg(14, 26, *paw) if paw else leg(14, 26, 14, 32)
    pond = poly([(-12, 32), (-9, 31), (6, 31), (9, 32), (9, 35), (6, 36), (-9, 36), (-12, 35)], WATER)
    pond += rect(-9, 32, 3, 1, RIPPLE) + rect(3, 34, 3, 1, RIPPLE)
    swim = [[x, y, KOI_DARK if c == KOI else '#F3D9C4'] for x, y, c in shift(FISH, fish, 32)] if fish is not None else []
    return [['pond', pond], ['fish', swim], ['legFar', far_leg], ['body', body], ['foot', foot], ['tail', tail],
            ['head', side_head(*head_at, eye)], ['legNear', near_leg], ['extra', list(extra)], ['fxSplash', list(fx)]]
SPLASH = px([(1, 27), (4, 25), (8, 27), (-2, 29), (10, 29), (6, 28)], WATER) + px([(3, 28), (7, 25), (-1, 26)], '#7FBDB7')
FISHING = [
    dict(name='盯',       f=fish_frame((-2, 9), 'down', None, False, -8)),
    dict(name='尾巴一抖', f=fish_frame((-2, 9), 'down', None, True, -5)),
    dict(name='举爪',     f=fish_frame((0, 5), 'open', (3, 21), True, -4)),
    dict(name='拍下去',   f=fish_frame((-2, 9), 'down', (5, 31), False, None, extra=shift(FISH, -12, 23), fx=SPLASH)),
    dict(name='叼到了',   f=fish_frame((0, 4), 'happy', None, True, None, extra=shift(HANGING_FISH, -1, 16),
                                       fx=px([(-4, 19), (4, 21), (-3, 25)], WATER))),
]
for i, f in enumerate(FISHING):
    POSES['fish%d' % (i + 1)] = {'name': '抓鱼 %d · %s' % (i + 1, f['name']), 'note': '专注进行中 → 完成' if i == 0 else '', 'layers': f['f']}

# ---------- write the data ----------
(HERE / 'miu-poses.json').write_text(json.dumps(
    {k: {'name': p['name'], 'layers': [{'name': n, 'cells': c} for n, c in p['layers']]} for k, p in POSES.items()},
    ensure_ascii=False, separators=(',', ':')), encoding='utf-8')

# ---------- pictures ----------
SIT = {'name': '坐着（现有）', 'note': '对比用', 'layers': [['tail', zone('tail')], ['body', BODY], ['legs', zone('legFl') + zone('legFr')], ['head', head()]]}
BG, INK = (239, 240, 234), (43, 43, 51)
def font(size):
    for f in ['/System/Library/Fonts/PingFang.ttc', '/System/Library/Fonts/Hiragino Sans GB.ttc', '/System/Library/Fonts/STHeiti Light.ttc']:
        try: return ImageFont.truetype(f, size)
        except OSError: pass
    return ImageFont.load_default()
F1, F2 = font(24), font(17)
def flat(p):
    """One pose as two pixel maps: Miu and props (outlined), and the fx layers (steam, drops: no outline)."""
    img, fx = {}, {}
    for name, cells in p['layers']:
        for x, y, c in cells: (fx if name.startswith('fx') else img)[(x, y)] = c
    return img, fx
def bounds(poses):
    pts = [q for p in poses for m in flat(p) for q in m]
    return min(x for x, _ in pts) - 3, max(x for x, _ in pts) + 4, min(y for _, y in pts) - 3, max(y for _, y in pts) + 4
def paint_pose(dr, p, ox, oy, box, S):
    X0, X1, Y0, Y1 = box
    img, fx = flat(p)
    def cell(x, y, col): dr.rectangle([ox + (x - X0) * S, oy + (y - Y0) * S, ox + (x - X0 + 1) * S - 1, oy + (y - Y0 + 1) * S - 1], fill=col)
    ring1 = {(x + a, y + b) for (x, y) in img for a in (-1, 0, 1) for b in (-1, 0, 1)}
    ring2 = {(x + a, y + b) for (x, y) in ring1 for a in (-1, 0, 1) for b in (-1, 0, 1)}
    for q in ring2: cell(*q, INK)             # the same ink + white edge the app draws around Miu
    for q in ring1: cell(*q, '#FFFFFF')
    for q, c in list(img.items()) + list(fx.items()): cell(*q, c)
def sheet(poses, path, cols=5, S=9):
    box = bounds(poses); CW, CH, LABEL = (box[1] - box[0]) * S, (box[3] - box[2]) * S, 54
    im = Image.new('RGB', (min(cols, len(poses)) * CW, -(-len(poses) // cols) * (CH + LABEL)), BG); dr = ImageDraw.Draw(im)
    for i, p in enumerate(poses):
        ox, oy = (i % cols) * CW, (i // cols) * (CH + LABEL)
        paint_pose(dr, p, ox, oy, box, S)
        dr.text((ox + CW // 2, oy + CH + 4), p['name'], font=F1, fill=INK, anchor='ma')
        if p['note']: dr.text((ox + CW // 2, oy + CH + 32), p['note'], font=F2, fill=(120, 124, 130), anchor='ma')
    im.save(path)
def gif(poses, path, ms=140, S=8):      # ms: one number, or one per frame
    box = bounds(poses); frames = []
    for p in poses:
        im = Image.new('RGB', ((box[1] - box[0]) * S, (box[3] - box[2]) * S), BG)
        paint_pose(ImageDraw.Draw(im), p, 0, 0, box, S); frames.append(im)
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=ms, loop=0, disposal=1)

sheet(list(POSES.values()), HERE / 'miu-poses-preview.png')
RUN_FRAMES = [POSES['run%d' % (i + 1)] for i in range(len(RUN))]
sheet([SIT] + RUN_FRAMES, HERE / 'miu-pose-run.png', cols=3, S=8)
gif(RUN_FRAMES, HERE / 'miu-pose-run.gif', ms=95)
FISH_FRAMES = [POSES['fish%d' % (i + 1)] for i in range(len(FISHING))]
sheet([SIT] + FISH_FRAMES, HERE / 'miu-pose-fish.png', cols=3, S=8)
w1, w2, up, hit, got = FISH_FRAMES
gif([w1, w2, w1, w2, w1, up, hit, got], HERE / 'miu-pose-fish.gif', ms=[700, 160, 500, 160, 600, 260, 200, 1800])
def clip(frames, name, ms):       # an animation that is not part of the data: just the gif
    gif([{'name': name, 'note': '', 'layers': f} for f in frames], HERE / ('miu-pose-%s.gif' % name), ms=ms)
clip([soak_layers(t) for t in range(8)], 'soak', 260)
clip([f for f, _ in TEA_CLIP], 'tea', [ms for _, ms in TEA_CLIP])
clip([f for f, _ in GROOM_CLIP], 'groom', [ms for _, ms in GROOM_CLIP])
clip([f for f, _ in SIDE_CLIP], 'sideeye', [ms for _, ms in SIDE_CLIP])
clip([f for f, _ in PUSH_CLIP], 'push', [ms for _, ms in PUSH_CLIP])
clip([f for f, _ in STRETCH_CLIP], 'stretch', [ms for _, ms in STRETCH_CLIP])

# ---------- the clips the app plays: written into design/miu-pixel.js, which is then copied to app/js ----------
def export_clips():
    import re, shutil
    pal, frames, seen = [], [], {}
    def runs(cells):                                   # x, y, length, colour index — rows of one colour
        out, last = [], None
        for (x, y), c in sorted(cells.items(), key=lambda q: (q[0][1], q[0][0])):
            if c not in pal: pal.append(c)
            if last and last[1] == y and last[0] + last[2] == x and last[3] == pal.index(c): last[2] += 1
            else: last = [x, y, 1, pal.index(c)]; out.append(last)
        return [v for r in out for v in r]
    def frame(layers):
        img, fx = flat({'layers': layers}); key = (tuple(sorted(img.items())), tuple(sorted(fx.items())))
        if key not in seen: seen[key] = len(frames); frames.append([runs(img), runs(fx)])
        return seen[key]
    clips = {
        'soak':    {'seq': [[frame(soak_layers(t, tub=False)), 260] for t in range(8)]},     # in the window's own bath
        'soakTub': {'seq': [[frame(soak_layers(t)), 260] for t in range(8)]},                # with her tub, in front of your own photo
        'stretch': {'seq': [[frame(f), ms] for f, ms in STRETCH_CLIP], 'dx': -6, 'dy': 2},   # wider than the sitting cat: centred, feet on her floor
        'groom':   {'seq': [[frame(f), ms] for f, ms in GROOM_CLIP]},
        'tea':     {'seq': [[frame(f), ms] for f, ms in TEA_CLIP]},
        'sideeye': {'seq': [[frame(f), ms] for f, ms in SIDE_CLIP]},
        'push':    {'seq': [[frame(f), ms] for f, ms in PUSH_CLIP]},
        'run':     {'seq': [[frame(p['layers']), 95] for p in RUN_FRAMES], 'dx': -9, 'dy': 2},
        # the catch, played once when a countdown runs out: a look, the tail flicks, paw up, paw down, fish
        'fish':    {'seq': [[frame(p['layers']), ms] for p, ms in zip([w1, w2, w1, up, hit, got], [450, 160, 350, 260, 220, 1700])], 'dx': 3, 'dy': 2},
    }
    data = json.dumps({'pal': pal, 'frames': frames, 'clips': clips}, separators=(',', ':'))
    js_path = HERE.parent / 'miu-pixel.js'; js = js_path.read_text(encoding='utf-8')
    js, n = re.subn(r'/\*CLIPS\*/.*?/\*END CLIPS\*/', lambda m: '/*CLIPS*/' + data + '/*END CLIPS*/', js, flags=re.S); assert n == 1
    js_path.write_text(js, encoding='utf-8')
    shutil.copyfile(js_path, HERE.parent.parent / 'app' / 'js' / 'miu-pixel.js')
    print('clips:', {k: len(v['seq']) for k, v in clips.items()}, '·', len(frames), 'frames ·', len(data) // 1024, 'KB')
export_clips()
print('wrote', len(POSES), 'poses:', ', '.join(POSES))
