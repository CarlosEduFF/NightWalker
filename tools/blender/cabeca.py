# Cabeça + máscara oni do Andarilho, modelada no Blender (rode: blender -b --python tools/blender/cabeca.py -- <saida_dir>)
# Coordenadas "three" (x, y cima, z frente) em metros, no espaço do osso Head; convertidas para Blender (x, -z, y).
import bpy, bmesh, math, random, sys, os
import numpy as np
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '.'
random.seed(11); np.random.seed(11)
TAU = math.pi * 2
def Bv(x, y, z): return Vector((x, -z, y))

def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def g(dx, dy, sx, sy): return math.exp(-((dx / sx) ** 2 + (dy / sy) ** 2))
def sgn(v): return -1 if v < 0 else 1

HX, HY, HZ, HC = 0.092, 0.105, 0.098, 0.105
KX, KY = HX / 0.074, HY / 0.113
def sculpt(u):
    ux, uy, uz = u
    x = ux * HX; y = uy * HY; z = uz * HZ
    lo = smooth(0, -1, uy)
    x *= 1 - 0.22 * lo
    if uz < 0:
        z *= 1 - 0.42 * lo
        if uy > -0.3: z *= 1.07
    else:
        z *= 1 - 0.08 * lo; z -= 0.012 * uz ** 4 * (1 - lo * 0.5)
    fr = max(uz, 0)
    z += 0.024 * g(ux, uy + .12, .11, .2) * fr ** 4
    y -= 0.006 * g(ux, uy + .28, .1, .08) * fr ** 4
    z += 0.007 * g(ux, uy - .24, .55, .07) * fr ** 3
    z -= 0.011 * g(abs(ux) - .36, uy - .1, .14, .1) * fr ** 2
    ck = g(abs(ux) - .58, uy + .04, .16, .13) * (1 if uz > 0 else 0)
    x += sgn(ux) * 0.004 * ck; z += 0.003 * ck
    z -= 0.003 * g(ux, uy + .45, .25, .03) * fr
    z += 0.009 * g(ux, uy + .84, .22, .12) * fr
    x += sgn(ux) * 0.004 * g(abs(ux) - .75, uy + .65, .2, .2)
    return (x, y + HC, z + 0.006)

OFF = 0.011
def relief(u):
    ax = abs(u[0]); y = u[1]
    return (0.017 * g(ax - .33, y - .25, .3, .065)             # arco das sobrancelhas, pesado
            - 0.007 * g(u[0], y - .22, .045, .1)               # sulco entre as sobrancelhas
            + 0.011 * g(ax - .42, y + .24, .16, .14)           # bochechas contraídas
            - 0.005 * g(ax - .3, y + .22, .05, .2)             # sulco nasolabial
            + 0.007 * g(ax - .13, y + .13, .08, .08)           # abas do nariz
            + 0.005 * g(ax, y - .15, .07, .12)                 # ponte do nariz
            + 0.006 * math.exp(-((((u[0] / .33) ** 2 + ((y + .5) / .125) ** 2) - 1.0) / .25) ** 2)  # lábios
            + 0.010 * g(u[0], y + .82, .35, .12)               # queixo
            + 0.006 * g(u[0], y - .45, .06, .1)                # crista da testa
            + 0.0007 * math.sin(u[0] * 40) * math.sin(y * 36 + u[0] * 14))  # marteladas da laca

def dir_of(ux, uy):
    return Vector((ux, uy, math.sqrt(max(0.02, 1 - ux * ux - uy * uy)))).normalized()
def face_pt(ux, uy, off=0.0):
    d = dir_of(ux, uy); p = Vector(sculpt(d)) + d * off; return p      # espaço three
def on_mask(ux, uy, extra=0.0):
    d = dir_of(ux, uy); return Vector(sculpt(d)) + d * (OFF + relief(d) + extra)

# ---------------------------------------------------------------- utilitários Blender
bpy.ops.wm.read_factory_settings(use_empty=True)
def new_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob
def apply_mod(ob, mod):
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):
        bpy.ops.object.modifier_apply(modifier=mod.name)
def smooth_shade(ob):
    for p in ob.data.polygons: p.use_smooth = True
def make_mat(name, color, rough=0.5, metal=0.0, emit=None, emit_strength=0.0, tex=None, emit_tex=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    bs = m.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = (*color, 1); bs.inputs['Roughness'].default_value = rough; bs.inputs['Metallic'].default_value = metal
    nt = m.node_tree
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = tex; nt.links.new(t.outputs['Color'], bs.inputs['Base Color'])
    if emit_tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = emit_tex; nt.links.new(t.outputs['Color'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = emit_strength
    elif emit:
        bs.inputs['Emission Color'].default_value = (*emit, 1); bs.inputs['Emission Strength'].default_value = emit_strength
    return m

def uv_sphere_bm(ws, hs):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=ws, v_segments=hs, radius=1.0); return bm
def unit_of(v): return (v.x, v.z, -v.y)   # Blender -> unit 'three'

# ---------------------------------------------------------------- cabeça (faixas enroladas)
bm = uv_sphere_bm(64, 44)
for v in bm.verts:
    p = sculpt(unit_of(v.co)); v.co = Bv(*p)
bm.normal_update()
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
def bandify(bm, dirv, period, amp, phase=0):
    bm.normal_update(); d = dirv.normalized()
    for v in bm.verts:
        ph = (v.co.dot(d)) / period * TAU + phase
        w = amp * (abs(math.sin(ph)) ** 0.5 - 0.6); v.co += v.normal * w
bandify(bm, Bv(.25, 1, .35), 0.018, 0.0026); bandify(bm, Bv(-.35, 1, -.15), 0.023, 0.001, 1.3)
head = new_obj('Cabeca', bm); smooth_shade(head)
head.data.materials.append(make_mat('Bandagem', (0.012, 0.012, 0.014), 0.95))

# ---------------------------------------------------------------- máscara: casca grossa, recorte e furos por booleana
bm = uv_sphere_bm(176, 112)
for v in bm.verts:
    u = Vector(unit_of(v.co)); d = u.normalized()
    p = Vector(sculpt(d)) + d * (OFF + relief(d)); v.co = Bv(p.x, p.y, p.z)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if unit_of(f.calc_center_median())[2] < 0.05], context='FACES')
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
shell = new_obj('Mascara', bm); smooth_shade(shell)
sol = shell.modifiers.new('sol', 'SOLIDIFY'); sol.thickness = 0.0045; sol.offset = -1; sol.use_even_offset = True
apply_mod(shell, sol)
print('DBG sol', len(shell.data.polygons), shell.dimensions)

def prism(pts_xy, z0=-0.1, z1=0.2):   # polígono em (x,y three) extrudado em z
    bm = bmesh.new(); vs = [bm.verts.new(Bv(x, y, z0)) for x, y in pts_xy]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); vv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=vv, vec=Bv(0, 0, z1 - z0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm
def bool_op(ob, cutter_bm, op):
    # tenta EXACT; se a malha desabar (resultado ruim), restaura e tenta FAST
    before = len(ob.data.polygons); keep = ob.data.copy()
    cut_me = bpy.data.meshes.new('c'); cutter_bm.to_mesh(cut_me); cutter_bm.free()
    for solver in ('EXACT', 'MANIFOLD', 'FLOAT'):
        c = bpy.data.objects.new('cutter', cut_me); bpy.context.collection.objects.link(c)
        m = ob.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.object = c; m.solver = solver
        apply_mod(ob, m); bpy.data.objects.remove(c)
        n = len(ob.data.polygons); print('DBG bool', op, solver, before, '->', n)
        if op == 'DIFFERENCE' and n < before * 0.6:
            ob.data = keep.copy(); continue
        break

# contorno da máscara (cobre a testa até o queixo, mais estreita embaixo)
outline = []
for k in range(72):
    a = k / 72 * TAU; c, s = math.cos(a), math.sin(a)
    ux = c * 0.86; uy = (0.55 if s > 0 else 0.95) * s - 0.2 if False else None
for k in range(72):
    a = k / 72 * TAU; c, s = math.cos(a), math.sin(a)
    uy = (0.62 * s) if s > 0 else (0.95 * s)
    ux = c * (0.92 - 0.2 * max(0, -uy))
    # bordas levemente irregulares, como uma máscara esculpida
    ux *= 1 + 0.015 * math.sin(a * 5); uy *= 1 + 0.015 * math.cos(a * 7)
    outline.append((ux * HX, uy * HY + HC))
bool_op(shell, prism(outline), 'INTERSECT')
print('DBG inter', len(shell.data.polygons), shell.dimensions)

def ellipse_prism(cx, cy, rx, ry, ang, n=32, sup=2.0):
    pts = []
    for k in range(n):
        a = k / n * TAU; c, s = math.cos(a), math.sin(a)
        x = rx * sgn(c) * abs(c) ** (2 / sup); y = ry * sgn(s) * abs(s) ** (2 / sup)
        pts.append((cx + x * math.cos(ang) - y * math.sin(ang), cy + x * math.sin(ang) + y * math.cos(ang)))
    return prism(pts, -0.1, 0.2)
for sx in (1, -1):
    ep = face_pt(sx * 0.34, 0.1)
    bool_op(shell, ellipse_prism(ep.x, ep.y, 0.0125 * KX, 0.0068 * KY, sx * 0.36), 'DIFFERENCE')
mp = face_pt(0, -0.5)
bool_op(shell, ellipse_prism(mp.x, mp.y, 0.0275 * KX, 0.0122 * KY, 0, 40, 4.0), 'DIFFERENCE')
print('DBG holes', len(shell.data.polygons))
shell.data.polygons.foreach_set('use_smooth', [True] * len(shell.data.polygons))

# UV frontal isotrópico: 0.24 m por textura, centrado em (0, 0.11)
TEX = 2048; SPAN = 0.24
def to_px(p): return ((p.x / SPAN + 0.5) * TEX, (p.y - HC) / SPAN * TEX + TEX / 2)
me = shell.data; uvl = me.uv_layers.new(name='UV')
for poly in me.polygons:
    for li in poly.loop_indices:
        co = me.vertices[me.loops[li].vertex_index].co; px, py = to_px(Vector((co.x, co.z, -co.y)))
        uvl.data[li].uv = (px / TEX, py / TEX)

# ---------------------------------------------------------------- textura pintada (laca + traços vermelhos)
def noise(sz, octaves=4):
    out = np.zeros((TEX, TEX), np.float32)
    for o in range(octaves):
        n = sz >> o; small = np.random.rand(max(2, TEX // n), max(2, TEX // n)).astype(np.float32)
        big = np.kron(small, np.ones((n, n), np.float32))[:TEX, :TEX]; out += big / (2 ** o)
    return out / out.max()
base = np.zeros((TEX, TEX, 3), np.float32) + np.array([0.012, 0.012, 0.015], np.float32)
nz = noise(128)
base += (nz[..., None] - 0.5) * 0.010
red = np.zeros((TEX, TEX), np.float32); gray = np.zeros((TEX, TEX), np.float32)

def catmull(pts, n):
    P = [pts[0]] + pts + [pts[-1]]; out = []
    for i in range(len(P) - 3):
        p0, p1, p2, p3 = P[i:i + 4]
        for s in range(n):
            t = s / n; t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-2]); return out
def stamp(layer, cx, cy, r):
    x0, x1, y0, y1 = int(cx - r - 2), int(cx + r + 3), int(cy - r - 2), int(cy + r + 3)
    x0, y0 = max(0, x0), max(0, y0); x1, y1 = min(TEX, x1), min(TEX, y1)
    if x1 <= x0 or y1 <= y0: return
    yy, xx = np.mgrid[y0:y1, x0:x1]; d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    a = np.clip((r + 0.8 - d) / 1.6, 0, 1); layer[y0:y1, x0:x1] = np.maximum(layer[y0:y1, x0:x1], a)
def stroke(uvs, r_m, taper=0.85, jit=0.008, layer=None, wob=0.22):
    layer = red if layer is None else layer
    ph = random.random() * 9
    pts = [Vector(to_px(on_mask(a + (random.random() - .5) * jit, b + (random.random() - .5) * jit))) for a, b in uvs]
    pts = [Vector((p.x, p.y, 0)) for p in pts]
    S = catmull(pts, 14); n = len(S)
    for i, p in enumerate(S):
        t = i / (n - 1)
        w = r_m / SPAN * TEX * (1 - taper + taper * math.sin(math.pi * t) ** 0.6) * (1 + wob * math.sin(t * 17 + ph))
        stamp(layer, p.x, p.y, max(0.6, w))

def eye_pt(sx, k, n):
    a = k / n * TAU; ox = math.cos(a) * 0.165; return [sx * (0.34 + ox), 0.1 + math.sin(a) * 0.075 + 0.25 * ox]
for sx in (1, -1):
    L = sx > 0; dy = 0 if L else 0.02
    stroke([eye_pt(sx, k * 0.5, 12) for k in range(13)], 0.0030, 0.6, 0.004)           # pálpebra de cima
    stroke([eye_pt(sx, 12 + k * 0.5, 12) for k in range(13)], 0.0017, 0.7, 0.004)       # pálpebra de baixo
    stroke([[sx * .86, .36 + dy], [sx * .6, .3 + dy], [sx * .36, .24 + dy], [sx * .15, .15], [sx * .04, .08]], 0.0029)
    stroke([[sx * .72, .43 + dy], [sx * .5, .37 + dy], [sx * .3, .31 + dy]], 0.0015)
    turns, sr = (2.4, 0.075) if L else (2.0, 0.09)
    stroke([[sx * (0.36 + math.cos(t * turns * TAU + (0 if L else 1.2)) * (0.012 + t * sr) * 1.2), 0.335 + dy + math.sin(t * turns * TAU + (0 if L else 1.2)) * (0.012 + t * sr) * 0.75] for t in [k / 40 for k in range(41)]], 0.0019, 0.5, 0.002)
    stroke([[sx * .34, .03], [sx * .37, -.06], [sx * .36, -.16], [sx * .33, -.24]], 0.0018)
    stroke([[sx * .16, -.17], [sx * .3, -.2], [sx * .45, -.3], [sx * .5, -.45]], 0.0031)
    stroke([[sx * .44, -.36], [sx * .48, -.55], [sx * .42, -.72], [sx * .3, -.82]], 0.0027)
    stroke([[sx * .62, -.05], [sx * .7, -.25], [sx * .66, -.45]], 0.0018)
    stroke([[sx * .56, -.5], [sx * .6, -.62], [sx * .52, -.74]], 0.0014)
    stroke([[sx * .78, -.1], [sx * .82, -.3]], 0.0012)
for y in (0.2, 0.13, 0.06): stroke([[-.07, y - .02], [0, y + .01], [.07, y - .02]], 0.002)
stroke([[0, .54], [.005, .44], [0, .32]], 0.0038)
stroke([[-.4, .5], [-.2, .52], [-.06, .5]], 0.0018); stroke([[.07, .49], [.22, .53], [.42, .5]], 0.0018)
stroke([[-.16, -.78], [-.15, -.88]], 0.002); stroke([[0, -.76], [.01, -.93]], 0.0024); stroke([[.15, -.79], [.17, -.86]], 0.0018)
stroke([[math.copysign(abs(math.cos(k / 24 * TAU)) ** .5 * .38, math.cos(k / 24 * TAU)), -.5 + math.sin(k / 24 * TAU) * .13] for k in range(25)], 0.0028, 0.4, 0.003)
for _ in range(9):   # riscos de desgaste
    x, y, a, l = (random.random() - .5) * 1.2, -.7 + random.random() * 1.1, random.random() * TAU, .07 + random.random() * .12
    stroke([[x, y], [x + math.cos(a) * l, y + math.sin(a) * l * .8]], 0.0008, 0.9, 0.002, gray, 0.1)
# laca descascada: pontinhos cinza
chip = (noise(32, 3) > 0.93) & (nz > 0.55)
gray = np.maximum(gray, chip.astype(np.float32) * 0.5)
col = base * (1 - gray[..., None] * 0.9) + gray[..., None] * np.array([0.09, 0.09, 0.1], np.float32)
redc = np.array([0.45, 0.012, 0.02], np.float32)
darker = np.array([0.25, 0.006, 0.01], np.float32)
col = col * (1 - red[..., None]) + (redc * (0.75 + 0.25 * nz[..., None]) ) * red[..., None]
emit = red[..., None] * np.array([0.35, 0.01, 0.015], np.float32)
def to_img(name, arr):
    img = bpy.data.images.new(name, TEX, TEX, alpha=False)
    rgba = np.ones((TEX, TEX, 4), np.float32); rgba[..., :3] = np.clip(arr, 0, 1)
    img.pixels.foreach_set(rgba.ravel()); img.pack(); return img
imgC = to_img('mascara_cor', col); imgE = to_img('mascara_emissao', emit)
for im, nm in ((imgC, 'tex_cor.png'), (imgE, 'tex_emissao.png')):
    im.filepath_raw = os.path.join(OUT, nm); im.file_format = 'PNG'; im.save()
print('DBG tex', float(col.mean()), float(col.max()), float(red.max()), float(red.mean()))
shell.data.materials.clear()
shell.data.materials.append(make_mat('Mascara', (0.01, 0.01, 0.012), 0.28, 0.1, tex=imgC, emit_tex=imgE, emit_strength=1.0))
for p_ in shell.data.polygons: p_.material_index = 0

# ---------------------------------------------------------------- olhos, dentes, presas
def blob(name, c, r, mat, rot_z=0.0):
    bm = uv_sphere_bm(14, 10)
    for v in bm.verts: v.co = Vector((v.co.x * r[0], v.co.y * r[2], v.co.z * r[1]))   # r em (x, y_up, z_front)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(rot_z, 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Bv(*c)); ob = new_obj(name, bm); smooth_shade(ob); ob.data.materials.append(mat); return ob
ember_m = make_mat('Brasa', (1, .03, .01), 0.4, emit=(1, .05, .02), emit_strength=2.2)
dark_m = make_mat('Escuro', (0.003, 0.003, 0.004), 0.9)
parts = []
for sx in (1, -1):
    e = face_pt(sx * 0.34, 0.1, 0.0035)
    parts.append(blob('olho%d' % sx, (e.x, e.y, e.z), (0.021, 0.0125, 0.003), dark_m, -sx * 0.36))
    em = face_pt(sx * 0.34 + sx * 0.01, 0.103, 0.0072)
    parts.append(blob('brasa%d' % sx, (em.x, em.y, em.z), (0.0105, 0.0042, 0.0012), ember_m, -sx * 0.36))
mc = face_pt(0, -0.5, 0.0)
parts.append(blob('boca', (mc.x, mc.y, mc.z - 0.001), (0.032, 0.012, 0.004), dark_m))
tooth_m = make_mat('Dente', (0.75, 0.72, 0.62), 0.4)
def spike(cx, cy, cz, w, h, d, tilt, up, tip=0.2):
    """Dente em cunha: base larga presa à gengiva, ponta fina. up=True => maxilar de cima (ponta para baixo)."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        is_tip = (v.co.z < 0) if up else (v.co.z > 0); k = tip if is_tip else 1.0
        v.co = Vector((v.co.x * w * k, v.co.y * d * k, v.co.z * h))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(tilt, 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Bv(cx, cy, cz))
    ob = new_obj('dente', bm); smooth_shade(ob); ob.data.materials.append(tooth_m); return ob
HW, HH = 0.0275 * KX, 0.0122 * KY
for up in (True, False):
    xs = [(-0.0225 + 0.045 * i / 7) * KX for i in range(8)]
    for x in xs:
        if random.random() < 0.08: continue
        h = (0.0075 if up else 0.0062) * (0.75 + random.random() * 0.6) + (0.0015 if abs(x) < 0.01 else 0)
        z = face_pt(x / HX, -0.5, OFF - 0.0055).z
        cy = mp.y + (HH - h / 2 + 0.0008 if up else -HH + h / 2 - 0.0008)
        parts.append(spike(x + (random.random() - .5) * 0.0008, cy, z, 0.0056, h, 0.0042, (random.random() - .5) * 0.25, up))

# ---------------------------------------------------------------- chifres
def tube(name, pts, rad, seg=12, wide=1.0, flat=1.0):
    bm = bmesh.new(); ring_v = []
    for i, p in enumerate(pts):
        T = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        A = T.cross(Vector((0, 0, 1)))
        if A.length < 1e-4: A = T.cross(Vector((1, 0, 0)))
        A.normalize(); Bn = T.cross(A).normalized(); r = rad(i / (len(pts) - 1))
        ring_v.append([bm.verts.new(p + (A * math.cos(k / seg * TAU) * flat + Bn * math.sin(k / seg * TAU) * wide) * r) for k in range(seg)])
    for i in range(len(pts) - 1):
        for k in range(seg): bm.faces.new((ring_v[i][k], ring_v[i][(k + 1) % seg], ring_v[i + 1][(k + 1) % seg], ring_v[i + 1][k]))
    bm.faces.new(ring_v[0][::-1]); bm.faces.new(ring_v[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); ob = new_obj(name, bm); smooth_shade(ob); return ob
horn_m = make_mat('Chifre', (0.02, 0.02, 0.024), 0.3, 0.15); ring_m = make_mat('AnelVermelho', (0.5, 0.02, 0.03), 0.4, emit=(0.4, 0.01, 0.015), emit_strength=0.6)
for sx in (1, -1):
    b = face_pt(sx * 0.55, 0.4, OFF + 0.004)
    ctrl = [Bv(b.x, b.y, b.z - .004), Bv(b.x + sx * .02, b.y + .01, b.z - .004), Bv(b.x + sx * .045, b.y + .02, b.z - .01), Bv(b.x + sx * .064, b.y + .04, b.z - .018)]
    pts = catmull(ctrl, 8)
    h = tube('chifre', pts, lambda t: 0.0095 * (1 - t) ** 0.9 + 0.001 + 0.0005 * math.sin(t * TAU * 6) * (1 - t)); h.data.materials.append(horn_m); parts.append(h)
    i = len(pts) // 3; r = tube('anel', pts[max(0, i - 1):i + 2], lambda t: 0.0112); r.data.materials.append(ring_m); parts.append(r)


# ---------------------------------------------------------------- relevo esculpido (faixas das sobrancelhas, rugas, focinho)
relief_m = make_mat('Relevo', (0.075, 0.006, 0.012), 0.3, 0.12)
def inside(a, b):
    if b >= 0: return (a / 0.92) ** 2 + (b / 0.62) ** 2 < 0.86
    sn = -b / 0.95
    return sn < 0.9 and abs(a) < (0.92 - 0.2 * -b) * math.sqrt(1 - sn * sn) * 0.9
def ridge(uvs, r, taper=0.9, n=14, lift=0.12, seg=10, closed=False):
    """Faixa em relevo que corre rente à superfície da máscara (cortada onde sai do contorno)."""
    S = catmull([Vector((a, b, 0)) for a, b in uvs], n)
    S = [q for q in S if inside(q.x, q.y)] if not closed else S
    if len(S) < 3: return None
    pts = [Bv(*on_mask(q.x, q.y, r * lift)) for q in S]
    ob = tube('relevo', pts, lambda t: r * (1 - taper + taper * math.sin(math.pi * t) ** 0.55) + 0.0002, seg, wide=1.9, flat=0.62)
    ob.data.materials.append(relief_m); parts.append(ob); return ob
def loop(cx, cy, rx, ry, ang=0.0, n=18, sup=2.0):
    pts = []
    for k in range(n + 1):
        a = k / n * TAU; c, s_ = math.cos(a), math.sin(a)
        x = rx * sgn(c) * abs(c) ** (2 / sup); y = ry * sgn(s_) * abs(s_) ** (2 / sup)
        pts.append([cx + x * math.cos(ang) - y * math.sin(ang), cy + x * math.sin(ang) + y * math.cos(ang)])
    return pts
for sx in (1, -1):
    # três faixas onduladas da sobrancelha; a de cima termina numa espiral
    for k, (dy, r) in enumerate(((0.13, 0.0042), (0.06, 0.0038), (0.0, 0.0030))):
        path = [[sx * x, 0.13 + dy + 0.09 * x + 0.012 * math.sin(x * 13 + k * 1.7)] for x in (0.06, 0.17, 0.3, 0.44, 0.58, 0.7)]
        if k == 0:
            cx, cy = 0.62, 0.40
            for j in range(1, 16):
                t = j / 15; a = -0.2 + t * 1.75 * math.pi; rr = 0.17 * (1 - 0.78 * t)
                path.append([sx * (cx + math.cos(a) * rr * 1.05), cy + math.sin(a) * rr])
        ridge(path, r, 0.8, 10)
    ridge(loop(sx * 0.34, 0.1, 0.2, 0.1, sx * 0.36), 0.0027, 0.0, 6, closed=True)       # pálpebra pesada ao redor do olho
    ridge([[sx * .2, -.02], [sx * .34, -.1], [sx * .5, -.13], [sx * .64, -.08]], 0.0024)  # bolsa sob o olho
    ridge([[sx * .24, -.1], [sx * .4, -.18], [sx * .56, -.21]], 0.0018)
    ridge([[sx * .17, -.18], [sx * .3, -.22], [sx * .44, -.32], [sx * .53, -.48], [sx * .47, -.66], [sx * .33, -.8]], 0.0036)   # dobra que emoldura a boca
    ridge([[sx * .12, -.27], [sx * .22, -.33], [sx * .31, -.43]], 0.0023)
    ridge([[sx * .6, -.3], [sx * .66, -.46], [sx * .6, -.62]], 0.0020)
    ridge(loop(sx * 0.082, -0.18, 0.05, 0.03, sx * 0.5, 12), 0.0018, 0.0, 6, closed=True)  # aba da narina
    ridge([[sx * .04, .3], [sx * .13, .42], [sx * .27, .5]], 0.0026)
ridge([[0, .6], [0, .45], [0, .3], [0, .2]], 0.0034, 0.8)                                  # crista da testa
for y in (0.2, 0.13, 0.06): ridge([[-.08, y - .02], [0, y + .015], [.08, y - .02]], 0.0020, 0.8, 8)
ridge([[-.36, -.37], [-.18, -.33], [0, -.355], [.18, -.33], [.36, -.37]], 0.0028)         # bigode sobre a boca
ridge(loop(0, -0.5, 0.405, 0.16, 0, 36, 4.0), 0.0030, 0.0, 6, closed=True)                # borda dos lábios
ridge([[-.3, -.88], [0, -.92], [.3, -.88]], 0.0030); ridge([[-.2, -.79], [0, -.83], [.2, -.79]], 0.0022)

# presas curvas de marfim, como nas referências
def fang_tube(x, y0, z, ln, up, curl):
    d = 1 if up else -1   # up: nasce da borda de cima e desce
    ctrl = [Bv(x, y0, z), Bv(x + curl * 0.2, y0 - d * ln * .45, z + 0.0025), Bv(x + curl * 0.8, y0 - d * ln * .8, z + 0.004), Bv(x + curl, y0 - d * ln, z + 0.0042)]
    ob = tube('presa', catmull(ctrl, 8), lambda t: 0.0046 * (1 - t) ** 0.8 + 0.0003, 10); ob.data.materials.append(tooth_m); parts.append(ob)
for sx in (1, -1):
    z = face_pt(sx * 0.29, -0.5, OFF - 0.0045).z
    fang_tube(sx * 0.0235 * KX, mp.y + HH, z, 0.036, True, -sx * 0.004)
    fang_tube(sx * 0.0178 * KX, mp.y - HH, z, 0.02, False, -sx * 0.002)

# ---------------------------------------------------------------- cena de teste + render
allobj = [head, shell] + parts
for ob in allobj: ob.select_set(False)
if '--no-render' not in sys.argv:
    sc = bpy.context.scene
    for name in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT', 'BLENDER_WORKBENCH'):
        try: sc.render.engine = name; break
        except TypeError: pass
    sc.render.resolution_x = sc.render.resolution_y = 1100
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.09, 0.09, 0.1, 1); sc.world = w
    def light(loc, energy, size=0.5, kind='AREA'):
        l = bpy.data.lights.new('l', kind); l.energy = energy
        if kind == 'AREA': l.size = size
        o = bpy.data.objects.new('l', l); o.location = loc; bpy.context.collection.objects.link(o)
        d = (Vector((0, 0.0, 0.12)) - Vector(loc)); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    light((-0.5, -0.6, 0.5), 9); light((0.6, -0.4, 0.3), 3.5); light((0, 0.5, 0.5), 5)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 90
    for name, az in (('frente', 0), ('tres_quartos', 38), ('perfil', 85)):
        a = math.radians(az); loc = Vector((math.sin(a) * 0.75, -math.cos(a) * 0.75, 0.115))
        cam.location = loc; cam.rotation_euler = (Vector((0, 0, 0.115)) - loc).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'cabeca.blend'))
