"""
The game version of the chibi boy and girl: light meshes, one skeleton, animations.

    blender -b --factory-startup -P chibi_rig.py -- boy girl

Name one character to build only that one. For each it writes
    chibi_<who>_rig.blend     the rigged figure with its actions, to open and edit in Blender
    prototype/<who>.glb       the same for the web: skinned meshes, seven faces, three hairstyles and the clips
    ../src/chibi/<who>.bin    the same for the map: four faces, three levels of detail and every pose of every clip
The look comes from chibi.py, which this script runs; nothing is modelled here. simplify.mjs
drops the points nobody would miss and pack.mjs packs the file for the map, so node and this
repository's node_modules are needed.
"""
import json
import math
import os
import re
import runpy
import shutil
import struct
import subprocess
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

HERE = os.path.dirname(os.path.abspath(__file__))
FACES = ["chibi", "smile", "sleepy", "surprised", "angry", "sad", "mysterious"]
FACE_PART = re.compile(r"^(Eye_White|Iris|Pupil|Eye_Highlight|Eye_Glow|Lash|Lash_Flick|Eyelid_Fold|Eyebrow|Tears|"
                       r"Mouth|Mouth_Line|Tongue|Teeth)(_[LR])?$")
HEAD_GROUPS = ("Head", "Hair", "Glasses", "Bow")
STYLES = {"boy": ("messy", "parted", "fluffy"), "girl": ("curly", "bob", "pigtails")}      # hairstyles, the usual one first
LOOSE = {"boy": re.compile(r"Glasses"), "girl": re.compile(r"Bow_|Hair_Tail")}      # can be taken off or swings, so nothing counts on it
LEFT_OUT = re.compile(r"^Glasses_Lens")            # so clear that nobody sees it
FPS = 30

# How far the light mesh may stray from the full one, in centimetres (the figure is 14 tall)
ERROR = {"Hair": 0.030, "Skin_Face": 0.006, "Trousers": 0.009, "Shirt": 0.014, "Skirt": 0.014}
FINE = 0.008
FLAT = 0.003
# The face art lies in thin layers. They are lifted a little further apart, or the coarser ones would cut through each other
LAYER = {"Eye_White": 2, "Mouth": 2, "Eyelid_Fold": 2, "Eyebrow": 2, "Blush_Lines": 2, "Iris": 3, "Tongue": 3, "Teeth": 4, "Pupil": 4,
         "Mouth_Line": 5, "Lash": 5, "Lash_Flick": 5, "Eye_Glow": 5, "Eye_Highlight": 6, "Tears": 7}
LIFT = 0.008


# --------------------------------------------------------------------------
# Read the full model
# --------------------------------------------------------------------------
class Part:
    """One object of chibi.py as plain arrays, in figure coordinates: Z up, facing -Y."""

    def __init__(self, ob, dg, face="", hair=""):
        me = ob.evaluated_get(dg).to_mesh()
        me.calc_loop_triangles()
        self.name = ob.name[6:].split(".")[0]
        self.mat = ob.data.materials[0].name[6:].split(".")[0]
        self.group = ob.users_collection[0].name.split("_")[-1].split(".")[0]
        self.face, self.hair = face, hair                    # which face or hairstyle it belongs to, if not to all

        def read(items, key, wide, kind=np.float32):
            out = np.empty(len(items) * wide, kind)
            items.foreach_get(key, out)
            return out.reshape(-1, wide) if wide > 1 else out

        point_of = read(me.loops, "vertex_index", 1, np.int32)
        corners = read(me.loop_triangles, "loops", 3, np.int32)
        co = read(me.vertices, "co", 3)
        if any(e.use_edge_sharp for e in me.edges):          # points are doubled along sharp edges
            cn = read(me.corner_normals, "vector", 3)
            key = np.column_stack((point_of, np.round(cn * 50).astype(np.int32)))
            _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
            source, normal, self.tri = point_of[first], cn[first], back.reshape(-1)[corners]
        else:
            first = np.zeros(len(co), np.int32)
            first[point_of] = np.arange(len(point_of))
            source, normal, self.tri = np.arange(len(co)), read(me.vertices, "normal", 3), point_of[corners]
        place = np.array(ob.matrix_world, np.float32)
        self.co = co[source] @ place[:3, :3].T + place[:3, 3]
        normal = normal @ place[:3, :3].T
        self.no = normal / np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
        brush = me.attributes.get("Paint")                   # the arms lose theirs when their pieces are blended
        self.paint = read(brush.data, "vector", 3)[source] if brush else np.tile(np.float32((0, -1, 0)), (len(source), 1))
        self.uv = read(me.uv_layers[0].data, "uv", 2)[first] if me.uv_layers else np.zeros((len(source), 2), np.float32)
        ob.evaluated_get(dg).to_mesh_clear()

    def keep(self, tri):
        """Keep only these triangles and the points they use."""
        used, back = np.unique(tri, return_inverse=True)
        self.tri = back.reshape(-1, 3).astype(np.int32)
        for key in ("co", "no", "paint", "uv", "shade", "lock", "weights"):
            if hasattr(self, key):
                setattr(self, key, getattr(self, key)[used])

    def copy(self, tri, **change):
        new = object.__new__(Part)
        new.__dict__.update(self.__dict__, **change)
        new.keep(tri)
        return new


def build(who, face, hair):
    text = open(os.path.join(HERE, "chibi.py")).read()
    text = re.sub(r'EXPRESSION = "\w+"', f'EXPRESSION = "{face}"', text, count=1)
    text = re.sub(r'CHARACTER = "\w+"', f'CHARACTER = "{who}"', text, count=1)
    text = re.sub(r'\nHAIR = "\w*"', f'\nHAIR = "{hair}"', text, count=1)
    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False) as f:
        f.write(text)
    made = runpy.run_path(f.name)
    os.unlink(f.name)
    return made


def objects(made):
    """The objects of a freshly built figure, without ink lines and smoothing."""
    scene = made["scene"]
    for ob in scene.objects:
        for md in ob.modifiers:
            if md.name in ("Outline", "Subdivision"):
                md.show_viewport = False
    dg = scene.view_layers[0].depsgraph
    scene.view_layers[0].update()
    for ob in scene.objects:
        name = ob.name[6:]
        if ob.type == "MESH" and name != "Backdrop" and not LEFT_OUT.match(name):
            yield ob, dg, name, ob.users_collection[0].name.split("_")[-1].split(".")[0]


def read_parts(who):
    """Every part once; the face art and the mouth area for each of the seven faces; and for each hairstyle
    the hair, the ribbons, the head under it and, as hers lie on the fringe, the girl's eyebrows."""
    parts, heads, blush, bald = [], {}, {}, []
    usual, *others = STYLES[who]

    def belongs(name, group, hair):
        return hair if group in ("Hair", "Bow", "Head") and not name.startswith("Blush_Lines") else ""

    for hair in others:
        for face in FACES if who == "girl" else FACES[:1]:
            for ob, dg, name, group in objects(build(who, face, hair)):
                if FACE_PART.match(name):
                    if who == "girl" and name.startswith("Eyebrow"):
                        parts.append(Part(ob, dg, face, hair))
                elif face == FACES[0] and belongs(name, group, hair):
                    (bald if name == "Head" else parts).append(Part(ob, dg, hair=hair))
    for face in FACES:                                       # last, as the skeleton is measured on the usual figure
        made = build(who, face, usual)
        blush[face] = made["FACE"].get("blush", 0.35)
        for ob, dg, name, group in objects(made):
            if name == "Head":
                heads[face] = Part(ob, dg, hair=usual)
            elif FACE_PART.match(name):
                parts.append(Part(ob, dg, face, usual if who == "girl" and name.startswith("Eyebrow") else ""))
            elif face == FACES[0]:
                parts.append(Part(ob, dg, hair=belongs(name, group, usual)))
    # The heads differ only round the mouth: that patch goes with each face, the rest is shared
    base = heads[FACES[0]]
    moved = np.zeros(len(base.co), bool)
    for h in heads.values():
        moved |= np.abs(h.co - base.co).max(axis=1) > 1e-4
        moved |= np.abs(h.no - base.no).max(axis=1) > 0.02      # light falls differently there, which would show as a seam
    patch = moved[base.tri].any(axis=1)
    for face, h in heads.items():
        parts.append(h.copy(h.tri[patch], name="Mouth_Skin", face=face, hair=""))
    rim = np.zeros(len(base.co), bool)
    rim[base.tri[patch]] = True
    for h in (base, *bald):
        assert np.allclose(h.co, base.co, atol=1e-4)
        h.lock = rim.copy()                                  # must keep fitting the patches
        h.tri = h.tri[~patch]
        parts.insert(0, h)
    # Blush is painted for the first face; the others are so many times rosier
    blush = {face: b / blush[FACES[0]] for face, b in blush.items()}
    for p in parts:
        if p.name == "Mouth_Skin":
            p.paint[:, 2] /= blush[p.face]
    return made, parts, blush


# --------------------------------------------------------------------------
# Make it light
# --------------------------------------------------------------------------
SPHERE = [Vector((math.sqrt(1 - z * z) * math.cos(2.4 * k), math.sqrt(1 - z * z) * math.sin(2.4 * k), z))
          for k in range(32) for z in [(k + 0.5) / 32]]


def tree_of(parts):
    base = np.cumsum([0] + [len(p.co) for p in parts])
    return BVHTree.FromPolygons(np.concatenate([p.co for p in parts]).tolist(),
                                np.concatenate([p.tri + b for p, b in zip(parts, base)]).tolist(), all_triangles=True)


def drop_hidden(parts, optional, low):
    """Remove what no one can see: the undersides of hair locks and the skull below them. Only above the
    height 'low', where nothing moves against its neighbours, and never counting on parts that can be taken off."""
    fixed = [p for p in parts if p.group in HEAD_GROUPS and not p.face and not optional.match(p.name)]
    tree = tree_of(fixed)
    for p in fixed:
        if p.group not in ("Hair", "Head") or p.name.endswith("Base"):       # the cap closes the gaps between locks
            continue
        seen = p.co[:, 2] < low
        for i in np.flatnonzero(~seen):
            n = Vector(p.no[i])
            side = n.orthogonal().normalized()
            up = n.cross(side)
            start = Vector(p.co[i]) + n * 0.02
            for r in SPHERE:
                if tree.ray_cast(start, side * r.x + up * r.y + n * r.z)[0] is None:
                    seen[i] = True
                    break
        near = KDTree(int(seen.sum()))                       # keep a rim, which the ink line needs
        for k, i in enumerate(np.flatnonzero(seen)):
            near.insert(p.co[i], k)
        near.balance()
        for i in np.flatnonzero(~seen):
            hit = near.find(p.co[i])
            seen[i] = hit[2] is not None and hit[2] < 0.10
        p.keep(p.tri[seen[p.tri].any(axis=1)])


def trim(parts, who):
    """Each hairstyle with the head under it. Hair that hangs can swing away from what it covers."""
    for hair in STYLES[who]:
        drop_hidden([p for p in parts if p.hair in ("", hair)], LOOSE[who], 9.8 if hair in ("curly", "bob") else -99)


def drop_covered(parts):
    """Take off the skin that socks and sleeves always cover, and give her plain shorts under the skirt."""
    for p in list(parts):
        z = p.co[:, 2][p.tri]
        if p.name.startswith("Leg_"):
            shorts = p.copy(p.tri[(z > 2.42).any(axis=1)], name="Leg_Shorts_" + p.name[-1], mat="Skirt")
            shorts.co = shorts.co + shorts.no * 0.05
            shorts.paint = shorts.paint * np.float32((0, 1, 0))
            parts.append(shorts)
            p.co = p.co - p.no * (0.04 * np.clip((1.52 - p.co[:, 2:]) / 0.08, 0, 1)).astype(np.float32)      # slimmer inside the sock
            p.keep(p.tri[((z > 1.34) & (z < 2.55)).any(axis=1)])
        elif p.name.startswith("Arm_"):
            p.keep(p.tri[(z < 6.2).any(axis=1)])


def ring_up(p, joint, along, before, after, step, around=14):
    """Gather the points near a joint of a round limb into even rings, so many before and after it,
    so that it bends without creases."""
    row = np.round((p.co - joint) @ along / step).astype(int)
    near = np.flatnonzero((row >= -before) & (row <= after))
    row = row[near]
    middle = {r: p.co[near[row == r]].mean(axis=0) for r in np.unique(row)}
    side = np.cross(along, (0, 1, 0))
    side /= np.linalg.norm(side)
    out = p.co[near] - np.array([middle[r] for r in row])
    angle = np.arctan2(out @ np.cross(along, side), out @ side)
    key = row * around + np.round(angle / (2 * math.pi / around)).astype(int) % around
    keys, first, cell = np.unique(key, return_index=True, return_inverse=True)
    count = np.bincount(cell)
    for name in ("co", "no", "paint", "uv"):
        a = getattr(p, name)
        a[near[first]] = np.column_stack([np.bincount(cell, a[near, i]) / count for i in range(a.shape[1])])
    p.no[near] /= np.maximum(np.linalg.norm(p.no[near], axis=1, keepdims=True), 1e-9)
    goes = np.arange(len(p.co))
    goes[near] = near[first][cell]
    tri = goes[p.tri]
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    # between two whole rings the faces are laid out afresh
    ring = {k: near[f] for k, f in zip(keys, first)}
    full = {r for r in middle if all(r * around + j in ring for j in range(around))}
    row_of = np.full(len(p.co), 10 ** 6)
    for k, v in ring.items():
        if k // around in full:
            row_of[v] = k // around
    tri = tri[(row_of[tri] == 10 ** 6).any(axis=1)]
    new = []
    for r in sorted(full):
        if r + 1 in full:
            for j in range(around):
                a, b, c, d = (ring[i * around + k % around] for i, k in ((r, j), (r, j + 1), (r + 1, j + 1), (r + 1, j)))
                new += [(a, b, c), (a, c, d)]
    new = np.array(new)
    faces = np.cross(p.co[new[:, 1]] - p.co[new[:, 0]], p.co[new[:, 2]] - p.co[new[:, 0]])
    if (faces * p.no[new[:, 0]]).sum() < 0:
        new = new[:, ::-1]
    tri = np.concatenate((tri, new))
    _, once = np.unique(np.sort(tri, axis=1), axis=0, return_index=True)
    p.lock = getattr(p, "lock", np.zeros(len(p.co), bool))
    p.lock[near[first]] = True
    p.keep(tri[np.sort(once)])


def ring_limbs(parts, rig):
    for p in parts:
        side = p.name[-1]
        for start, joint, before, after, step in (("Shirt_Sleeve_", "Arm_", 0, 4, 0.22), ("Arm_", "Forearm_", 7, 4, 0.1),
                                                    ("Leg_", "Shin_", 4, 4, 0.1), ("Sock_", "Foot_", 6, 0, 0.1)):
            if p.name == start + side:
                ring_up(p, rig.at[joint + side], rig.bend(joint + side), before, after, step)


def fewer(parts, error_of, fussy=1.0, blend=None):
    """Drop points until a part would be off by more than 'error_of' allows, in figure units. 'fussy' is how much a
    change of light or paint counts beside a change of shape. Parts named in 'blend' lose their shape instead, down to
    so many triangles, which joins what only lies side by side."""
    folder = tempfile.mkdtemp()
    rows, blob = [], bytearray()

    def add(a):
        while len(blob) % 4:
            blob.append(0)
        at = len(blob)
        blob.extend(a.tobytes())
        return at

    for p in parts:
        shine = p.paint[:, 1:2] / 0.45
        flat = p.face and p.name != "Mouth_Skin"
        extra = np.column_stack((p.no, p.paint[:, :1], shine, p.paint[:, 2:], p.uv)).astype(np.float32)
        weights = [0, 0, 0, 0, 0, 0, 0.02, 0.02] if flat else [0.02, 0.02, 0.02, 0.035, 0.6, 0.05, 0, 0]
        lock = getattr(p, "lock", None)
        rows.append(dict(verts=len(p.co), tris=len(p.tri), pos=add(p.co.astype(np.float32)), extra=add(extra),
                         tri=add(p.tri.astype(np.uint32)), lock=-1 if lock is None else add(lock.astype(np.uint8)),
                         weights=[w * fussy for w in weights], error=error_of(p), most=(blend or {}).get(p.name, 0)))
    with open(os.path.join(folder, "parts.json"), "w") as f:
        json.dump(rows, f)
    with open(os.path.join(folder, "parts.bin"), "wb") as f:
        f.write(blob)
    helper("simplify.mjs", folder)
    counts = json.load(open(os.path.join(folder, "kept.json")))
    kept = np.fromfile(os.path.join(folder, "kept.bin"), np.uint32)
    shutil.rmtree(folder)
    at = 0
    for p, n in zip(parts, counts):
        p.keep(kept[at:at + n * 3].reshape(-1, 3))
        at += n * 3


def helper(script, folder):
    node = shutil.which("node") or "/opt/homebrew/bin/node"
    subprocess.run([node, os.path.join(HERE, script), folder], check=True)


def lift(parts, by):
    """The flat face art lies in layers on the skin. Raise each layer by so much more than the one below."""
    for p in parts:
        rank = LAYER.get(re.sub(r"_[LR]$", "", p.name), 0)
        if rank:
            out = p.co - np.float32((0, 0, 10.3))
            p.co = p.co + p.no * (np.sign((p.no * out).sum(axis=1, keepdims=True)) * rank * by).astype(np.float32)


def simplify(parts):
    for p in parts:
        p.paint[:, 1] = np.clip(p.paint[:, 1], -0.27, 0.45)  # 0 is the edge of a highlight; keep it straight between points
    fewer(parts, lambda p: 0.0 if p.name == "Mouth_Skin" else FLAT if p.face else ERROR.get(p.mat, FINE))
    lift(parts, LIFT)


# --------------------------------------------------------------------------
# Skeleton
# --------------------------------------------------------------------------
SIDES = ((-1, "L"), (1, "R"))
SKIRT = 8                                                    # bones round the skirt, the first in front
TAIL_SPOTS = (0, 3, 5)                                       # points of a pigtail's middle line where its bones start and end
LOCKS = {"Back": 180, "Back_L": -128, "Back_R": 128, "Side_L": -80, "Side_R": 80}      # where her hair chains hang, from the front


def vec(*v):
    return np.array(v, float)


def smooth(v, lo, hi):
    t = np.clip((v - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


class Rig:
    """Joint positions of the standing figure, and which bone holds each point of the mesh."""

    def __init__(self, who, made):
        self.who, girl = who, who == "girl"
        self.girl = girl
        self.names, self.parent, self.at, self.tail = [], {}, {}, {}
        self.head_place = np.array(made["head"].matrix_world, float)
        self.add("Root", None, (0, 0, 0), (0, 0, 1))
        self.add("Hips", "Root", (0, 0.02, 4.0 if girl else 3.75), (0, 0.02, 4.75 if girl else 4.55))
        self.add("Spine", "Hips", (0, 0.02, 4.85 if girl else 4.55), (0, 0.02, 5.6))
        self.add("Chest", "Spine", (0, 0.02, 5.7), (0, 0, 7.1))
        self.add("Neck", "Chest", (0, 0, 7.15), (0, 0, 7.75))
        self.add("Head", "Neck", (0, 0, 7.8), (0, 0, 13.0))
        self.add("Tie", "Chest", (0, -1.0, 6.45), (0, -1.2, 4.6))
        for s, tag in SIDES:
            if girl:
                self.add("Arm_" + tag, "Chest", (s * 0.72, 0, 6.80), (s * 1.93, -0.03, 5.22))
                self.add("Forearm_" + tag, "Arm_" + tag, (s * 1.93, -0.03, 5.22), (s * 2.23, -0.08, 4.40))
                self.add("Hand_" + tag, "Forearm_" + tag, (s * 2.23, -0.08, 4.40), (s * 2.36, -0.11, 3.8))
                self.add("Thigh_" + tag, "Hips", (s * 0.66, 0.02, 3.15), (s * 0.73, 0.04, 1.85))
                self.add("Shin_" + tag, "Thigh_" + tag, (s * 0.73, 0.04, 1.85), (s * 0.79, 0.23, 0.62))
                self.add("Foot_" + tag, "Shin_" + tag, (s * 0.79, 0.23, 0.62), (s * 0.95, -0.9, 0.2))
            else:
                self.add("Arm_" + tag, "Chest", (s * 0.78, 0, 6.80), (s * 1.80, -0.03, 5.05))
                self.add("Forearm_" + tag, "Arm_" + tag, (s * 1.80, -0.03, 5.05), (s * 1.99, -0.09, 4.10))
                self.add("Hand_" + tag, "Forearm_" + tag, (s * 1.99, -0.09, 4.10), (s * 2.04, -0.13, 3.4))
                self.add("Thigh_" + tag, "Hips", (s * 0.72, 0.02, 3.55), (s * 1.0, 0.0, 2.05))
                self.add("Shin_" + tag, "Thigh_" + tag, (s * 1.0, 0.0, 2.05), (s * 1.28, 0.08, 0.72))
                self.add("Foot_" + tag, "Shin_" + tag, (s * 1.28, 0.08, 0.72), (s * 1.62, -1.2, 0.25))
        self.chains = []                                     # bones that swing by themselves
        if girl:
            rows, depth = made["DRAPE_ROWS"], made["_at"]
            for name, az in LOCKS.items():
                a, points = math.radians(az), []
                for z in (-0.9, -3.2, -5.7):
                    r = [depth(row, z) - 0.35 for row in rows]
                    p = self.head_place @ np.array((r[0] * math.sin(a), 0.50 - r[1] * math.cos(a), z, 1))
                    points.append(p[:3])
                self.add(f"Hair_{name}_1", "Head", points[0], points[1])
                self.add(f"Hair_{name}_2", f"Hair_{name}_1", points[1], points[2])
                self.chains.append(("hair", [f"Hair_{name}_1", f"Hair_{name}_2"], "Head"))
            for s, tag in SIDES:                             # the pigtails
                points = [(self.head_place @ np.array((s * x, y, z, 1)))[:3] for x, y, z in (made["TAIL"][k] for k in TAIL_SPOTS)]
                self.add(f"Hair_Tail_{tag}_1", "Head", points[0], points[1])
                self.add(f"Hair_Tail_{tag}_2", f"Hair_Tail_{tag}_1", points[1], points[2])
                self.chains.append(("tail", [f"Hair_Tail_{tag}_1", f"Hair_Tail_{tag}_2"], "Head"))
            for k in range(SKIRT):
                a = 2 * math.pi * k / SKIRT
                self.add(f"Skirt_{k}", "Hips", (1.20 * math.sin(a), -1.0 * math.cos(a), 4.45), (2.25 * math.sin(a), -2.0 * math.cos(a), 2.32))
                self.chains.append(("skirt", [f"Skirt_{k}"], "Hips"))
        self.index = {n: i for i, n in enumerate(self.names)}

    def add(self, name, parent, at, tail):
        self.names.append(name)
        self.parent[name], self.at[name], self.tail[name] = parent, vec(*at), vec(*tail)

    def bend(self, bone):
        """Direction of the limb through the joint where 'bone' starts."""
        d = unit(self.tail[bone] - self.at[bone])
        if self.parent[bone] not in ("Chest", "Hips"):
            d = unit(d + unit(self.at[bone] - self.at[self.parent[bone]]))
        return d

    def weigh(self, p):
        """Weights of a part's points, one column a bone."""
        n, name, co = len(p.co), p.name, p.co.astype(float)
        w = np.zeros((n, len(self.names)))
        z = co[:, 2]

        def give(bone, amount):
            w[:, self.index[bone]] += amount

        def beyond(bone, before, after):
            """0 to 1 across the joint where 'bone' starts, measured along the limb."""
            return smooth((co - self.at[bone]) @ self.bend(bone), -before, after)

        def trunk(amount=1.0):
            a, b = self.at["Spine"][2], self.at["Chest"][2]
            s1, s2 = smooth(z, a - 0.40, a + 0.40), smooth(z, b - 0.45, b + 0.45)
            give("Hips", amount * (1 - s1))
            give("Spine", amount * s1 * (1 - s2))
            give("Chest", amount * s1 * s2)

        side = name[-1]
        if p.group in HEAD_GROUPS:
            local = np.column_stack((co, np.ones(n))) @ np.linalg.inv(self.head_place).T
            if name.startswith("Hair_Tail"):
                way = np.maximum(np.abs(local[:, 0]) - 3.05, 0) + np.maximum(0.42 - local[:, 2], 0)      # about how far down the pigtail
                s1, s2 = smooth(way, 0.1, 0.8), smooth(way, 1.5, 2.7)
                give("Head", 1 - s1)
                give(f"Hair_Tail_{side}_1", s1 * (1 - s2))
                give(f"Hair_Tail_{side}_2", s1 * s2)
            elif p.hair in ("curly", "bob") and re.match(r"Hair_(Long|Under|Inner|Curtain|Base" + ("|Temple)" if p.hair == "bob" else ")"), name):
                s1, s2 = smooth(-local[:, 2], 0.3, 2.0), smooth(-local[:, 2], 2.4, 4.0)
                if p.hair == "bob":                          # short hair only sways a little
                    s1 = s1 * 0.4
                az = np.degrees(np.arctan2(local[:, 0], -(local[:, 1] - 0.50)))
                order = sorted(LOCKS, key=lambda k: LOCKS[k] % 360)          # round the back, from her left to her right
                spots = [LOCKS[k] % 360 for k in order]
                az = np.clip(az % 360, spots[0], spots[-1])
                give("Head", 1 - s1)
                for k, lock in enumerate(order):
                    share = np.ones(n)
                    if k > 0:
                        share *= smooth(az, spots[k - 1], spots[k])
                    if k < len(order) - 1:
                        share *= 1 - smooth(az, spots[k], spots[k + 1])
                    give(f"Hair_{lock}_1", share * s1 * (1 - s2))
                    give(f"Hair_{lock}_2", share * s1 * s2)
            else:
                give("Head", 1.0)
        elif name == "Neck":
            s1, s2 = smooth(z, 6.95, 7.4), smooth(z, 7.6, 8.0)
            give("Chest", 1 - s1)
            give("Neck", s1 * (1 - s2))
            give("Head", s1 * s2)
        elif name.startswith("Shirt_Sleeve"):
            s1 = beyond("Arm_" + side, 0.15, 0.80)
            give("Chest", 1 - s1)
            give("Arm_" + side, s1)
        elif name.startswith("Shirt_Cuff"):
            give("Arm_" + side, 1.0)
        elif name.startswith("Arm_"):
            s1, s2 = beyond("Forearm_" + side, 0.36, 0.36), beyond("Hand_" + side, 0.16, 0.16)
            give(name, 1 - s1)
            give("Forearm_" + side, s1 * (1 - s2))
            give("Hand_" + side, s1 * s2)
        elif name == "Tie_Blade":
            s1 = smooth(-z, -6.5, -5.4)
            trunk()
            w *= (1 - s1)[:, None]
            give("Tie", s1)
        elif name.startswith(("Trousers_L", "Trousers_R", "Leg_", "Sock_")):
            if self.girl:
                s1, s2 = np.ones(n), beyond("Shin_" + side, 0.50, 0.36)
                s3 = smooth(-z, -0.85, -0.50)
            else:
                s1, s2 = beyond("Thigh_" + side, 0.50, 0.75), beyond("Shin_" + side, 0.75, 0.75)
                s1 *= np.maximum(smooth(np.abs(co[:, 0]), 0.02, 0.60), smooth(-z, -2.95, -2.5))      # the seat stays closed
                s3 = 0.25 * smooth(-z, -0.95, -0.55)
            trunk()
            w *= (1 - s1)[:, None]
            give("Thigh_" + side, s1 * (1 - s2))
            give("Shin_" + side, s1 * s2 * (1 - s3))
            give("Foot_" + side, s1 * s2 * s3)
        elif p.group == "Shoes":
            give("Foot_" + side, 1.0)
        elif name == "Skirt":
            s1 = smooth(-z, -4.50, -3.55)
            give("Hips", 1 - s1)
            a = np.degrees(np.arctan2(co[:, 0], -co[:, 1])) % 360 / (360 / SKIRT)
            low = np.floor(a).astype(int)
            for k in range(SKIRT):
                give(f"Skirt_{k}", s1 * (np.where(low % SKIRT == k, 1 - (a - low), 0) + np.where((low + 1) % SKIRT == k, a - low, 0)))
        else:
            trunk()                                          # shirt, collar, tie knot, pocket, belt, waistband
        order = np.argsort(-w, axis=1)
        w[np.arange(n)[:, None], order[:, 4:]] = 0           # four bones a point, which every engine can do
        return w / w.sum(axis=1, keepdims=True)


# --------------------------------------------------------------------------
# Poses
# --------------------------------------------------------------------------
def turn(x=0.0, y=0.0, z=0.0):
    """Rotation in degrees. x leans forward (a hanging limb goes back), y leans to picture right, z turns to picture right."""
    x, y, z = np.radians((x, y, z))
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    return (np.array(((cz, -sz, 0), (sz, cz, 0), (0, 0, 1))) @ np.array(((cy, 0, sy), (0, 1, 0), (-sy, 0, cy)))
            @ np.array(((1, 0, 0), (0, cx, -sx), (0, sx, cx))))


def unit(v):
    return v / max(np.linalg.norm(v), 1e-9)


def frame(along, across):
    """Axes of a limb: Z against its direction, X as near as possible to 'across'."""
    z = -unit(along)
    x = unit(across - z * (across @ z))
    return np.column_stack((x, np.cross(z, x), z))


def swing_to(a, b):
    """Smallest rotation that takes direction a to direction b."""
    a, b = unit(a), unit(b)
    return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())


def loop(keys, t):
    """A smooth closed curve through (time 0..1, value, value...) keys. The last key is the first again."""
    keys = [np.array(k, float) for k in keys]
    n = len(keys) - 1
    t = t % 1.0
    i = max(k for k in range(n) if keys[k][0] <= t + 1e-9)

    def slope(k):
        a, b = keys[(k - 1) % n], keys[(k + 1) % n]
        span = (b[0] - a[0]) % 1.0 or 1.0
        return (b[1:] - a[1:]) / span

    a, b = keys[i], keys[i + 1]
    h = b[0] - a[0]
    u = (t - a[0]) / h
    return ((2 * u ** 3 - 3 * u ** 2 + 1) * a[1:] + (u ** 3 - 2 * u ** 2 + u) * h * slope(i)
            + (3 * u ** 2 - 2 * u ** 3) * b[1:] + (u ** 3 - u ** 2) * h * slope((i + 1) % n))


class Pose:
    """Turns of the bones against their parents, in figure axes, and where the hips are."""

    def __init__(self, rig):
        self.rig = rig
        self.turns = {n: np.eye(3) for n in rig.names}
        self.hips = vec(0, 0, 0)
        self.done = {}

    def set(self, bone, x=0.0, y=0.0, z=0.0):
        self.turns[bone] = turn(x, y, z)
        self.done.clear()

    def move(self, x, y, z):
        self.hips = vec(x, y, z)
        self.done.clear()

    def world(self, bone):
        """Rotation of a bone and the place of its joint."""
        if bone not in self.done:
            up = self.rig.parent[bone]
            if up is None:
                self.done[bone] = (self.turns[bone], self.rig.at[bone])
            else:
                r, at = self.world(up)
                self.done[bone] = (r @ self.turns[bone],
                                   at + r @ (self.rig.at[bone] - self.rig.at[up] + (self.hips if bone == "Hips" else 0)))
        return self.done[bone]

    def aim(self, bone, r):
        """Give a bone this rotation in the world."""
        self.turns[bone] = self.world(self.rig.parent[bone])[0].T @ r
        self.done.clear()

    def reach(self, upper, lower, end, goal, pole=None, across=(1, 0, 0), hinge=None):
        """Bend a limb so that its end joint is at 'goal', the middle joint toward 'pole' or turning about 'hinge'."""
        at = self.rig.at
        a0, b0 = at[lower] - at[upper], at[end] - at[lower]
        a, b = np.linalg.norm(a0), np.linalg.norm(b0)
        start = self.world(upper)[1]
        way = goal - start
        d = min(max(np.linalg.norm(way), abs(a - b) + 0.05), (a + b) * 0.9995)
        way = unit(way)
        if hinge is not None:                                # cannot flip, however far the limb folds
            pole = np.cross(way, hinge)
        out = unit(np.asarray(pole, float) - way * (way @ np.asarray(pole, float)))
        c = (a * a + d * d - b * b) / (2 * a * d)
        mid = way * (a * c) + out * (a * math.sqrt(max(1 - c * c, 0)))
        hinge, rest = np.cross(out, way), np.asarray(across, float)          # the axis it bends about, now and at rest
        self.aim(upper, frame(mid, hinge) @ frame(a0, rest).T)
        self.aim(lower, frame(way * d - mid, hinge) @ frame(b0, rest).T)

    def matrices(self):
        """For every bone the matrix that moves its points."""
        out = np.zeros((len(self.rig.names), 3, 4))
        for i, n in enumerate(self.rig.names):
            r, at = self.world(n)
            out[i, :, :3] = r
            out[i, :, 3] = at - r @ self.rig.at[n]
        return out


# --------------------------------------------------------------------------
# Clips: each is a function of time, 0 to 1 over one loop
# --------------------------------------------------------------------------
def wave(t, late=0.0):
    return math.sin(2 * math.pi * (t - late))


class Actor:
    """Knows the figure's shoes and body surface, so that feet and seat meet the ground exactly."""

    def __init__(self, rig, parts):
        self.rig = rig
        self.soles = {tag: self.few([p for p in parts if p.name in (f"Shoe_{tag}", f"Shoe_Sole_{tag}")]) - rig.at["Foot_" + tag] for _, tag in SIDES}
        self.height = {tag: -self.soles[tag][:, 2].min() for _, tag in SIDES}

    def settle(self, parts, weights):
        """Find how far back he or she leans so that both the seat and the back of the head touch the grass."""
        rig = self.rig
        head = weights[:, rig.index["Head"]] > 0.95
        seat = weights[:, rig.index["Hips"]] > 0.55
        low, high = 0.0, 50.0
        for _ in range(14):
            self.recline = (low + high) / 2
            z = skinned(parts, self.lie(0, self.recline).matrices(), weights)[:, 2]
            low, high = (self.recline, high) if z[head].min() < z[seat].min() else (low, self.recline)
        self.bed = 0.02 - z[seat].min()

    @staticmethod
    def few(parts):
        co = np.concatenate([p.co for p in parts]).astype(float)
        return co[:: max(len(co) // 400, 1)]

    def foot(self, p, tag, x, y, lift, r, pole=None, hinge=None):
        """Put a foot down at (x, y), turned by r, with its lowest point 'lift' above the ground."""
        z = lift - (self.soles[tag] @ r.T)[:, 2].min()
        p.reach("Thigh_" + tag, "Shin_" + tag, "Foot_" + tag, vec(x, y, z), pole, hinge=hinge)
        p.aim("Foot_" + tag, r)

    def hand(self, p, tag, goal, pole):
        p.reach("Arm_" + tag, "Forearm_" + tag, "Hand_" + tag, np.asarray(goal, float), pole, (-1, 0, 0))

    # ---- standing: the figurine's own pose, breathing
    def idle(self, t):
        p = Pose(self.rig)
        b = wave(t)
        p.move(0.05 * wave(t, 0.1), 0, -0.05 + 0.03 * b)
        p.set("Hips", y=0.5 * wave(t, 0.1))
        p.set("Spine", x=0.6 * b)
        p.set("Chest", x=-1.6 * b, y=-0.6 * wave(t, 0.1))
        p.set("Neck", x=0.8 * b)
        p.set("Head", x=1.2 * wave(t, 0.12), y=1.6 * wave(t, 0.2), z=2.0 * wave(t, 0.35))
        for s, tag in SIDES:
            p.set("Arm_" + tag, x=1.0 * wave(t, 0.15), y=-s * (1.2 + 1.2 * b))
            p.set("Forearm_" + tag, x=-3 - 2 * wave(t, 0.2))
            at = self.rig.at["Foot_" + tag]
            self.foot(p, tag, at[0], at[1], 0, np.eye(3), hinge=(1, 0, 0))
        return p

    # ---- walking and running on the spot
    WALK = [(0.00, -1.00, 0.00, -20), (0.09, -0.70, 0.00, 0), (0.30, 0.00, 0.00, 0), (0.48, 0.60, 0.00, 7), (0.60, 1.00, 0.00, 36),
            (0.72, 0.62, 0.42, 44), (0.86, -0.48, 0.34, 4), (1.00, -1.00, 0.00, -20)]
    RUN = [(0.00, -0.80, 0.00, -8), (0.07, -0.42, 0.00, 0), (0.18, 0.17, 0.00, 3), (0.34, 1.04, 0.00, 46), (0.46, 1.28, 0.66, 76),
           (0.60, 0.74, 1.02, 66), (0.76, -0.42, 0.70, 18), (0.90, -1.08, 0.30, -12), (1.00, -0.80, 0.00, -8)]

    def step(self, p, path, t, long, wide, straight, high=1.0):
        for s, tag in SIDES:
            y, lift, pitch = loop(path, t if s < 0 else t + 0.5)
            self.foot(p, tag, s * wide, y * long + 0.1, max(lift, 0) * high, turn(z=-s * straight) @ turn(x=pitch), hinge=(1, s * 0.10, 0))

    def walk(self, t):
        p, g = Pose(self.rig), self.rig.girl
        c, twice = wave(t, -0.25), wave(2 * t, 0.10 + 0.125)
        p.move(-(0.10 if g else 0.13) * wave(t, 0.05), -0.05, -0.24 + 0.09 * twice)
        p.set("Hips", x=3, y=(3.5 if g else 3.0) * wave(t, 0.05), z=7 * c)
        p.set("Spine", x=1.5, y=-2.5 * wave(t, 0.05), z=-6 * c)
        p.set("Chest", x=1 + 1.2 * twice, y=-2.0 * wave(t, 0.05), z=-9 * c)
        p.set("Neck", x=-2, z=4 * c)
        p.set("Head", x=-3 - 2.2 * wave(2 * t, 0.33), y=2.6 * wave(t, 0.14), z=4 * c)
        for s, tag in SIDES:
            f = -s * wave(t, -0.22)                            # 1 when this arm is behind, -1 in front
            p.set("Arm_" + tag, x=(30 if g else 34) * f + 2, y=-s * (3 if g else -2), z=s * 4)
            p.set("Forearm_" + tag, x=-20 + 12 * f)
            p.set("Hand_" + tag, x=-6 + 8 * -s * wave(t, -0.15))
        self.step(p, self.WALK, t, 0.92 if g else 1.05, 0.62 if g else 1.0, 7 if g else 9)
        p.set("Tie", x=-3 - 3 * wave(2 * t, 0.3), y=4 * wave(t, 0.2))
        return p

    def run(self, t):
        p, g = Pose(self.rig), self.rig.girl
        c, twice = wave(t, -0.25), wave(2 * t, 0.17 + 0.125)
        p.move(-0.08 * wave(t, 0.05), -0.25, -0.24 + 0.32 * twice)
        p.set("Hips", x=9, y=3 * wave(t, 0.05), z=11 * c)
        p.set("Spine", x=5 - 2 * twice, y=-2 * wave(t, 0.05), z=-11 * c)
        p.set("Chest", x=3 - 2 * twice, y=-2 * wave(t, 0.05), z=-14 * c)
        p.set("Neck", x=-5, z=7 * c)
        p.set("Head", x=-8 + 3.5 * wave(2 * t, 0.42), y=3 * wave(t, 0.14), z=7 * c)
        for s, tag in SIDES:
            f = -s * wave(t, -0.25 + 0.02)
            p.set("Arm_" + tag, x=48 * f + 6, y=-s * (6 if g else 2), z=s * (10 - 12 * f))
            p.set("Forearm_" + tag, x=-84 + 14 * f, z=-s * 14)
        self.step(p, self.RUN, t, 0.95 if g else 1.1, 0.50 if g else 0.80, 9 if g else 11, 0.72 if g else 1.0)
        p.set("Tie", x=-14 - 8 * wave(2 * t, 0.25), y=7 * wave(t, 0.2))
        return p

    # ---- sitting on the grass with the legs out in front
    def sit(self, t):
        p, g = Pose(self.rig), self.rig.girl
        b = wave(2 * t)
        p.move(0, 0.9, (-2.42 if g else -2.72))
        p.set("Hips", x=-9 + 0.5 * b, y=1.2 * wave(t))
        p.set("Spine", x=4, y=-0.6 * wave(t))
        p.set("Chest", x=6 - 1.2 * b, y=-1.0 * wave(t))
        p.set("Neck", x=2)
        p.set("Head", x=-2 + 1.6 * wave(2 * t, 0.12), y=4.5 * wave(t, 0.08), z=6 * wave(t, 0.2))
        for s, tag in SIDES:
            wag = wave(2 * t, 0 if s < 0 else 0.5)
            r = turn(z=s * (4 + 7 * wag)) @ turn(x=-74 + 6 * wag)
            self.foot(p, tag, s * (0.66 if g else 1.10), -1.72 if g else -1.86, 0.02, r, (s * 0.25, -0.15, 1))
        for s, tag in SIDES:
            knee = p.world("Shin_" + tag)[1]
            thigh = p.world("Thigh_" + tag)[1]
            on = thigh + (knee - thigh) * (0.80 if g else 0.95) + vec(s * (-0.10 if g else 0.24), 0, 1.52 if g else 1.30)
            self.hand(p, tag, on, (s * 1.0, 0.7, -0.2))
            p.set("Hand_" + tag, x=16)
        return p

    # ---- sitting as above, with both hands on a fishing rod. They hold still, as the map puts the rod there: see GRIP in src/scene/FishingRod.tsx
    GRIP = (0.0, -1.55, 2.50)

    def fish(self, t):
        p = self.sit(t)
        p.set("Head", x=5 + 1.4 * wave(2 * t, 0.12), y=2.0 * wave(t, 0.08), z=3 * wave(t, 0.2))
        for s, tag in SIDES:
            ahead = s * 0.20                                 # one hand before the other along the rod
            self.hand(p, tag, vec(*self.GRIP) + vec(s * 0.34, -ahead * 0.8, ahead * 0.6), (s * 1.0, 0.3, -0.7))
            p.set("Hand_" + tag, x=-24, z=-s * 20)
        return p

    # ---- lying on the back, looking at the sky
    def lie(self, t, flat=None):
        p, g = Pose(self.rig), self.rig.girl
        b = wave(t)
        r = turn(z=68) @ turn(x=-90 + (self.recline if flat is None else flat))
        p.hips = turn(z=68) @ vec(0, -2.6, 0) + vec(0, 0, self.bed) if flat is None else vec(0, 0, 0)
        p.aim("Hips", r)
        p.set("Spine", x=4 + 0.8 * b)
        p.set("Chest", x=4 - 2.0 * b)
        p.set("Neck", x=2 + 0.8 * b)
        p.set("Head", x=2 + 0.6 * b, y=2.0 * wave(t, 0.2), z=5 * wave(t, 0.3))
        if flat is not None:
            return p
        yaw = turn(z=68)
        hips = p.world("Hips")[1]
        for s, tag in SIDES:
            if s > 0 and not g:                                 # one knee up, foot flat on the grass
                goal = hips + yaw @ vec(s * 0.95, -1.75, 0)
                sway = 3 * wave(t, 0.1)
                self.foot(p, tag, goal[0], goal[1], 0, yaw @ turn(z=-6), yaw @ vec(0.10 + 0.03 * sway, -0.2, 1))
            else:
                wag = wave(2 * t, 0 if s < 0 else 0.5) if g else wave(2 * t)
                goal = hips + yaw @ vec(s * (0.62 if g else 1.05), -2.95 if g else -3.0, 0)
                self.foot(p, tag, goal[0], goal[1], 0.02, yaw @ turn(z=s * (10 + 8 * wag)) @ turn(x=-70 + 6 * wag), yaw @ vec(s * 0.2, 0, 1))
        chest, at = p.world("Chest")
        for s, tag in SIDES:
            if g or s > 0:                                      # a hand on the tummy
                self.hand(p, tag, at + chest @ (vec(s * 0.42, (-1.42 if g else -1.50) + 0.04 * b, 5.35) - self.rig.at["Chest"]), chest @ vec(s * 1.0, 0.35, -0.2))
                p.set("Hand_" + tag, z=-s * 25)
            else:                                               # his other arm rests on the grass
                goal = p.world("Arm_" + tag)[1] + yaw @ vec(s * 1.45, -1.55, 0)
                self.hand(p, tag, (goal[0], goal[1], 0.70), yaw @ vec(s * 1.0, 0.6, 0.35))
        return p

    # ---- lying on the tummy, propped on the forearms, feet kicking
    def tummy(self, t):
        p, g = Pose(self.rig), self.rig.girl
        b = wave(t)
        p.hips = vec(0, 1.6, -(4.0 if g else 3.75) + (1.12 if g else 1.18))
        p.aim("Hips", turn(x=84))
        p.set("Spine", x=-8)
        p.set("Chest", x=-13 + 1.2 * b)
        p.set("Neck", x=-24)
        p.set("Head", x=-31 + 1.5 * wave(2 * t, 0.1), y=6 * wave(t, 0.05), z=4 * wave(t, 0.2))
        for s, tag in SIDES:
            k = wave(t, 0 if s < 0 else 0.5)
            p.set("Thigh_" + tag, x=2, y=-s * 2)
            p.set("Shin_" + tag, x=62 + 34 * k, y=s * 3)
            p.set("Foot_" + tag, x=28 - 8 * k)
            top = p.world("Arm_" + tag)[1]                      # propped on the forearms
            self.hand(p, tag, (s * 0.62, top[1] - 1.75, 0.46), (s * 1.0, 0.0, -0.5))
        p.set("Tie", x=26)
        return p

    # ---- dancing on the spot: from foot to foot, one arm up and then the other
    def raised(self, p, tag, s, up, front=0.0):
        """An arm out to the side, from beside the hip (0) to as high as the big head lets it (1)."""
        chest, at = p.world("Chest")
        side = loop([(0.0, 2.05, -1.15, -1.75), (0.35, 2.75, -0.90, -0.35), (0.70, 2.70, -0.70, 1.05), (1.0, 2.05, -1.15, -1.75)], np.clip(up, 0, 1) * 0.70)
        goal = at + chest @ (self.rig.at["Arm_" + tag] - self.rig.at["Chest"]) + chest @ vec(s * side[0], side[1] + front, side[2])
        self.hand(p, tag, goal, chest @ vec(s * 0.5, 0.6, -1.0))

    def dance(self, t):
        p, g = Pose(self.rig), self.rig.girl
        c, beat = wave(t), wave(2 * t, 0.125)
        p.move(0.42 * c, -0.05, -0.34 + 0.20 * beat)
        p.set("Hips", x=2, y=-5 * c, z=9 * wave(t, 0.08))
        p.set("Spine", x=1, y=5 * c, z=-5 * wave(t, 0.08))
        p.set("Chest", x=-3 + 2 * beat, y=6 * c, z=-9 * wave(t, 0.08))
        p.set("Neck", x=-1, y=-4 * c)
        p.set("Head", x=-4 - 2.5 * wave(2 * t, 0.2), y=-7 * wave(t, 0.06), z=6 * wave(t, 0.12))
        for s, tag in SIDES:
            at, free = self.rig.at["Foot_" + tag], max(0.0, -s * wave(t, 0.03))      # the heel comes up on the side without the weight
            self.foot(p, tag, at[0] * (1.05 if g else 0.95), at[1], 0, turn(z=s * 6) @ turn(x=30 * free ** 1.3), hinge=(1, s * 0.12, 0))
            self.raised(p, tag, s, 0.52 - 0.48 * s * wave(t, 0.04))
            p.set("Hand_" + tag, x=-8 * s * wave(t, 0.14))
        p.set("Tie", x=-3 - 3 * beat, y=7 * wave(t, 0.2))
        return p

    # ---- cheering: up on the toes with both arms in the air. They never leave the ground, or a picture would show them hang in the air
    def cheer(self, t):
        p, g = Pose(self.rig), self.rig.girl
        z, up, bow = loop([(0.00, -0.62, 0.35, 9), (0.16, -0.08, 0.80, 3), (0.38, 0.34, 1.00, -5), (0.62, 0.28, 0.92, -4), (0.80, -0.06, 0.62, 2), (1.00, -0.62, 0.35, 9)], t)
        p.move(0, -0.10, z)
        p.set("Hips", x=0.5 * bow)
        p.set("Spine", x=0.5 * bow)
        p.set("Chest", x=0.6 * bow)
        p.set("Neck", x=-0.4 * bow)
        p.set("Head", x=-5 - 0.7 * bow + 2 * wave(t, 0.3), y=2.5 * wave(t, 0.1))
        toes = min(max(0.0, z + 0.08) / 0.42, 1.0)
        for s, tag in SIDES:
            at = self.rig.at["Foot_" + tag]
            self.foot(p, tag, at[0], at[1], 0, turn(z=s * 5) @ turn(x=32 * toes), hinge=(1, s * 0.12, 0))
            self.raised(p, tag, s, up, -0.1)
        p.set("Tie", x=-6 - 9 * wave(t, 0.35))
        return p


# name: (function, seconds of one loop)
CLIPS = {"Idle": ("idle", 3.0), "Walk": ("walk", 0.8), "Run": ("run", 0.6), "Sit": ("sit", 4.0), "Fish": ("fish", 4.0), "Lie": ("lie", 5.0), "Tummy": ("tummy", 3.2),
         "Dance": ("dance", 1.6), "Cheer": ("cheer", 0.8)}


SPEED = ("Walk", "Run")                                     # clips that cover ground


def ground_speed(rig, poses):
    """Centimetres a second at which the ground must pass so that a standing foot does not slide."""
    at = np.array([[p.world("Foot_" + tag)[1] for _, tag in SIDES] for p in poses])
    flat = np.array([[abs(p.world("Foot_" + tag)[0][2, 1]) < 0.06 for _, tag in SIDES] for p in poses])
    low = at[:, :, 2] < at[:, :, 2].min() + 0.03
    step = (np.roll(at, -1, axis=0) - at)[:, :, 1]
    return float(np.median(step[low & flat & np.roll(low & flat, -1, axis=0)]) * FPS)


def bake(rig, actor, clip):
    """One pose a frame, with her hair and skirt swinging after the body."""
    name, seconds = CLIPS[clip]
    make, frames = getattr(actor, name), round(seconds * FPS)
    if not rig.chains:
        return [make(i / frames) for i in range(frames)]
    steps, out = 4, []
    dt = 1 / (FPS * steps)
    wind = vec(0, {"Walk": 32.0, "Run": 95.0}.get(clip, 0.0), 0)
    kinds = {"hair": dict(pull=(0.016, 0.008), keep=0.955, weight=130.0, floor=0.95),
             "tail": dict(pull=(0.035, 0.020), keep=0.945, weight=130.0, floor=0.80),
             "skirt": dict(pull=(0.045,), keep=0.90, weight=320.0, floor=0.10)}
    now, old = {}, {}
    warm = math.ceil(4 / seconds)
    for i in range(-warm * frames * steps, frames * steps):
        p = make(i / (frames * steps))
        limbs = [(p.world(a)[1], p.world(b)[1], r) for _, tag in SIDES
                 for a, b, r in (("Thigh_" + tag, "Shin_" + tag, 0.74), ("Shin_" + tag, "Foot_" + tag, 0.66))]
        for _, tag in SIDES:                                 # the shoe, from heel to toes
            r, at = p.world("Foot_" + tag)
            limbs.append((at + r @ vec(0, 0.38, -0.12), at + r @ vec(0, -0.6, -0.35), 0.82))
        trunk = (p.world("Hips")[1], p.world("Neck")[1], 1.25)
        for kind, bones, parent in rig.chains:
            k = kinds[kind]
            r, at = p.world(parent)
            spots = [rig.at[b] for b in bones] + [rig.tail[bones[-1]]]
            goal = [at + r @ (s - rig.at[parent]) for s in spots]
            key = bones[0]
            if key not in now:
                now[key], old[key] = [g.copy() for g in goal], [g.copy() for g in goal]
            x, was = now[key], old[key]
            push = vec(0, 0, -k["weight"]) - r @ vec(0, 0, -k["weight"]) + wind
            middle = p.world("Hips")[1]
            x[0] = goal[0]
            for j in range(1, len(x)):
                step = (x[j] - was[j]) * k["keep"] + push * dt * dt
                was[j] = x[j]
                x[j] = x[j] + step
                x[j] = x[j] + (goal[j] - x[j]) * k["pull"][j - 1]
                size = np.linalg.norm(spots[j] - spots[j - 1])
                for _ in range(3):
                    away = goal[j] - goal[0] if kind != "skirt" else r @ unit((rig.tail[key] - rig.at["Hips"]) * vec(1, 1, 0))
                    for a, b, wide in ([trunk] if kind != "skirt" else limbs):
                        for share in ((1.0,) if kind != "skirt" else (0.45, 0.7, 1.0)):
                            q = x[j - 1] + (x[j] - x[j - 1]) * share
                            u = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
                            gap = q - (a + (b - a) * u)
                            deep = wide - np.linalg.norm(gap)
                            if deep > 0:
                                x[j] = x[j] + (unit(gap) if kind != "skirt" else away) * deep
                    x[j][2] = max(x[j][2], k["floor"])
                    x[j] = x[j - 1] + unit(x[j] - x[j - 1]) * size
            if i >= 0 and i % steps == 0:
                for j, b in enumerate(bones):
                    p.aim(b, swing_to(goal[j + 1] - goal[j], x[j + 1] - x[j]) @ r)
        if i >= 0 and i % steps == 0:
            out.append(p)
    return out


def skinned(parts, matrices, weights):
    """The points of all parts in a pose."""
    co = np.concatenate([p.co for p in parts]).astype(float)
    each = np.einsum("bij,nj->nbi", matrices[:, :, :3], co) + matrices[:, :, 3]
    return np.einsum("nb,nbi->ni", weights, each)


# --------------------------------------------------------------------------
# The rigged figure in Blender
# --------------------------------------------------------------------------
def sheet_of(p):
    """The mesh that a part goes into. Meshes that can be switched on their own stay apart: Hair_, Head_Skin_ and
    Bow_ with the hairstyle, Face_ and Mouth_ with the face, Brow_ with both."""
    if p.face:
        return f"Brow_{p.hair}_{p.face}" if p.hair else ("Mouth_" if p.name == "Mouth_Skin" else "Face_") + p.face
    if p.hair:
        return {"Hair": "Hair_", "Head": "Head_Skin_", "Bow": "Bow_"}[p.group] + p.hair
    return "Glasses" if p.group == "Glasses" else "Body"


def put_away(name, who):
    """Whether this mesh is for another face or hairstyle than the usual."""
    words = name.split("_")
    return any(w in STYLES[who][1:] or w in FACES[1:] for w in words)


def merge(parts):
    sheets = {}
    marks = [p for p in parts if p.name.startswith("Blush_Lines")]
    for p in parts:
        if p not in marks:
            sheets.setdefault(sheet_of(p), []).append(p)
    for face in FACES:                                       # the flat cheek marks join the flat face art
        sheets["Face_" + face] += marks
    return sheets


def add_armature(rig, col):
    data = bpy.data.armatures.new("Chibi_Rig")
    ob = bpy.data.objects.new("Chibi_Rig", data)
    col.objects.link(ob)
    ob.show_in_front = True
    data.display_type = "STICK"
    layer = bpy.context.view_layer
    layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    for n in rig.names:
        b = data.edit_bones.new(n)
        b.head, b.tail = rig.at[n], rig.tail[n]
        if rig.parent[n]:
            b.parent = data.edit_bones[rig.parent[n]]
    bpy.ops.object.mode_set(mode="OBJECT")
    for b in ob.pose.bones:
        b.rotation_mode = "QUATERNION"
    return ob


def add_mesh(name, parts, rig, armature, made, col):
    base = np.cumsum([0] + [len(p.co) for p in parts])
    me = bpy.data.meshes.new("Chibi_" + name)
    tri = np.concatenate([p.tri + b for p, b in zip(parts, base)])
    me.from_pydata(np.concatenate([p.co for p in parts]).tolist(), [], tri.tolist())
    mats = list(dict.fromkeys(p.mat for p in parts))
    for m in mats:
        me.materials.append(bpy.data.materials["Chibi_" + m])
    me.polygons.foreach_set("material_index", np.concatenate([np.full(len(p.tri), mats.index(p.mat)) for p in parts]).astype(np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(len(tri), bool))
    me.attributes.new("Paint", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", np.concatenate([p.paint for p in parts]).ravel())
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate([p.uv for p in parts])[tri.ravel()].ravel())
    me.normals_split_custom_set_from_vertices(np.concatenate([p.no for p in parts]).tolist())
    ob = bpy.data.objects.new("Chibi_" + name, me)
    col.objects.link(ob)
    ob.parent = armature
    w = np.concatenate([p.weights for p in parts])
    for i, n in enumerate(rig.names):
        held = np.flatnonzero(w[:, i] > 1e-4)
        if len(held):
            g = ob.vertex_groups.new(name=n)
            for v in held:
                g.add([int(v)], float(w[v, i]), "REPLACE")
    ob.modifiers.new("Rig", "ARMATURE").object = armature
    inked = {made["M"][k].name[6:].split(".")[0]: k.title() for k in made["OUTLINED"]}
    if all(m in inked for m in mats) or name == "Body":
        for m in mats:
            me.materials.append(bpy.data.materials["Chibi_Outline_" + inked.get(m, "Belt")])
        md = ob.modifiers.new("Outline", "SOLIDIFY")
        md.thickness, md.offset, md.use_flip_normals, md.use_rim, md.material_offset = 0.018, 1.0, True, False, len(mats)
    return ob


def add_actions(rig, armature, clips):
    armature.animation_data_create()
    rest = {n: np.array(armature.data.bones[n].matrix_local.to_3x3()) for n in rig.names}
    for clip, poses in clips.items():
        action = bpy.data.actions.new(clip)
        action.use_fake_user = True
        action.use_frame_range, action.use_cyclic = True, True
        action.frame_start, action.frame_end = 0, len(poses)
        armature.animation_data.action = action
        for n in rig.names:
            b, last = armature.pose.bones[n], None
            still = all(np.allclose(p.turns[n], np.eye(3), atol=1e-5) for p in poses)
            for f, p in enumerate(poses + poses[:1]):
                if n == "Hips":
                    b.location = rest[n].T @ p.hips
                    b.keyframe_insert("location", frame=f, group=n)
                if still and f:
                    continue
                q = Matrix(rest[n].T @ p.turns[n] @ rest[n]).to_quaternion()
                if last and q.dot(last) < 0:
                    q.negate()
                b.rotation_quaternion = last = q
                b.keyframe_insert("rotation_quaternion", frame=f, group=n)
    armature.animation_data.action = bpy.data.actions["Idle"]


def stage(who, rig, parts, made, clips):
    """Swap the full figure for the light one and keep its lamps, camera and materials."""
    scene = made["scene"]
    bpy.context.window.scene = scene
    for other in [s for s in bpy.data.scenes if s != scene]:   # Blender's own cube
        for ob in list(other.objects):
            bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.scenes.remove(other)
    for ob in list(scene.objects):
        if ob.name.split(".")[0] not in ("Chibi_Backdrop",) and (ob.type == "MESH" or ob.name in ("Chibi_Root", "Chibi_Head_Control")):
            bpy.data.objects.remove(ob, do_unlink=True)
    for col in list(made["root_col"].children):
        bpy.data.collections.remove(col)
    col = made["root_col"]
    armature = add_armature(rig, col)
    for name, group in merge(parts).items():
        ob = add_mesh(name, group, rig, armature, made, col)
        if put_away(name, who):
            ob.hide_render = True
            ob.hide_set(True)
    add_actions(rig, armature, clips)
    scene.render.fps = FPS
    scene.frame_start, scene.frame_end = 0, len(clips["Idle"]) - 1
    scene.frame_set(0)
    return armature


# --------------------------------------------------------------------------
# Shade where parts touch, stored in the points
# --------------------------------------------------------------------------
REACH = 0.7                                                  # how far away another part still darkens a point
RAYS = [Vector((math.sqrt(1 - z * z) * math.cos(2.4 * k), math.sqrt(1 - z * z) * math.sin(2.4 * k), z))
        for k in range(16) for z in [0.12 + 0.86 * (k + 0.5) / 16]]


def side_of(p):
    """Parts that keep their places against each other. Only those shade each other: an arm must not
    leave its shadow on the shirt when it swings away."""
    if p.name.startswith("Hair_Tail"):
        return "tail" + p.name[-1]
    if p.group in HEAD_GROUPS:
        return "head"
    if p.name.startswith(("Arm_", "Shirt_Sleeve", "Shirt_Cuff")):
        return "arm" + p.name[-1]
    if p.name.startswith(("Leg_", "Sock_")) or p.group == "Shoes":
        return "leg" + p.name[-1]
    return "legs" if p.name.startswith(("Trousers_L", "Trousers_R", "Skirt")) else "trunk"


def shade(parts, looks, who):
    lit = [p for p in parts if "lift" in looks[p.mat]]
    rows = {}
    for p in lit:
        if p.name.startswith("Hair_Tail") or not LOOSE[who].match(p.name):
            rows.setdefault(side_of(p), []).append(p)
    near = {"trunk": ["trunk", "head"], "legL": ["legL", "legs"], "legR": ["legR", "legs"], "legs": ["legs", "trunk"],
            "tailL": ["tailL", "head"], "tailR": ["tailR", "head"]}
    trees = {}
    for p in parts:
        p.shade = np.zeros(len(p.co), np.float32)
        if "lift" not in looks[p.mat]:
            continue
        # each mouth area is shaded by itself, not by another face's, and each head by its own hair
        side, face, hair = key = side_of(p), p.face or FACES[0], p.hair or STYLES[who][0]
        if key not in trees:
            trees[key] = tree_of([q for s in near.get(side, [side]) for q in rows.get(s, []) if q.face in ("", face) and q.hair in ("", hair)
                                  and not (side == "trunk" and who == "girl" and q.group == "Hair")])
        tree = trees[key]
        for i, (at, no) in enumerate(zip(p.co, p.no)):
            n = Vector(no).normalized()
            across = n.orthogonal().normalized()
            up = n.cross(across)
            start, hit = Vector(at) + n * 0.012, 0.0
            for r in RAYS:
                far = tree.ray_cast(start, across * r.x + up * r.y + n * r.z, REACH)[3]
                if far is not None:
                    hit += math.sqrt(1 - far / REACH)
            p.shade[i] = hit / len(RAYS)


# --------------------------------------------------------------------------
# The web file
# --------------------------------------------------------------------------
WEB = np.array(((1, 0, 0), (0, 0, 1), (0, -1, 0)), float)    # to Y up, facing +Z


def linear(text):
    c = np.array([int(text[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def colours(p, look, rosy):
    """The painted colour of each point, for viewers that do not know the palette. The same recipe as in chibi.py."""
    base = linear(look["color"])
    c = np.tile(base, (len(p.co), 1))
    if p.mat == "Iris":
        dark, low, y = base ** 2 * 0.03 + 0.006, base ** 2 * 0.40, p.uv[:, 1]
        c = c + (low - c) * smooth(y, -0.90, -0.30)[:, None]
        c = c + (dark - c) * smooth(y, -0.22, 0.30)[:, None]
    elif p.mat == "Eye_White":
        c = 1 + (np.array((0.624, 0.552, 0.672)) - 1) * smooth(p.uv[:, 1], 0.02, 0.42)[:, None]
    elif p.mat == "Face_Line":
        c = c + (np.array((0.156, 0.034, 0.023)) - c) * smooth(p.uv[:, 0], 0.62, 0.98)[:, None]
    elif "lift" in look:
        dim, x = np.array(look["shade"]), p.paint
        lit = linear(look["light"]) if look.get("light") else base * 1.25
        c = c * (1 + (dim - 1) * np.clip(-x[:, :1], 0, 1))
        c = c + (lit - c) * np.clip(x[:, :1], 0, 1)
        c = c + (base * (1, 0.41, 0.37) - c) * np.clip(x[:, 2:] * rosy, 0, 1)
        c = c + (linear(look["shine"]) - c) * 0.92 * smooth(x[:, 1:2], 0, 0.45)
        c = c * (1 + (dim * 0.45 - 1) * np.clip(p.shade[:, None], 0, 1) * look["ao"])
    return np.clip(c, 0, 1)


class Glb:
    """Writes one binary glTF file."""
    KIND = {"f4": 5126, "i1": 5120, "u1": 5121, "i2": 5122, "u2": 5123, "u4": 5125}

    def __init__(self):
        self.blob, self.views, self.accessors = bytearray(), [], []

    def add(self, a, shape, normal=False, target=None, bounds=False):
        a = np.ascontiguousarray(a)
        rows = a.reshape(len(a), -1)
        size, view = rows.dtype.itemsize * rows.shape[1], {}
        if target == 34962 and size % 4:                     # points must start at every fourth byte
            pad = np.zeros((len(rows), (4 - size % 4) // rows.dtype.itemsize), rows.dtype)
            view["byteStride"], rows = size + 4 - size % 4, np.column_stack((rows, pad)).astype(rows.dtype)
        self.blob.extend(b"\0" * (-len(self.blob) % 4))
        self.views.append(dict(buffer=0, byteOffset=len(self.blob), byteLength=rows.nbytes, **view, **({"target": target} if target else {})))
        self.blob.extend(rows.tobytes())
        out = dict(bufferView=len(self.views) - 1, componentType=self.KIND[a.dtype.str[1:]], count=len(a), type=shape)
        if normal:
            out["normalized"] = True
        if bounds:
            flat = a.reshape(len(a), -1)
            out["min"], out["max"] = flat.min(axis=0).tolist(), flat.max(axis=0).tolist()
        self.accessors.append(out)
        return len(self.accessors) - 1

    def save(self, path, **top):
        self.blob.extend(b"\0" * (-len(self.blob) % 4))
        text = json.dumps(dict(asset={"version": "2.0", "generator": "chibi_rig.py"}, buffers=[{"byteLength": len(self.blob)}],
                               bufferViews=self.views, accessors=self.accessors, **top), separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        with open(path, "wb") as f:
            f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(self.blob)))
            f.write(struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(self.blob), b"BIN\0") + self.blob)


def whole(a, top, kind):
    return np.clip(np.round(np.asarray(a) * top), -top, top).astype(kind)


def write_glb(path, rig, parts, made, clips, blush):
    looks, glb = made["LOOK"], Glb()
    slots = list(dict.fromkeys(p.mat for p in parts))
    nodes = [dict(name=n, translation=(WEB @ (rig.at[n] - (rig.at[rig.parent[n]] if rig.parent[n] else 0))).round(5).tolist()) for n in rig.names]
    for n in rig.names:
        if rig.parent[n]:
            nodes[rig.index[rig.parent[n]]].setdefault("children", []).append(rig.index[n])
    meshes, top = [], [0]
    for name, group in merge(parts).items():
        head = name != "Body" and not (rig.girl and name.startswith("Hair_"))      # moves with the head, needs no weights
        face = name.split("_")[-1] if name.startswith(("Face_", "Mouth_", "Brow_")) else ""
        base = np.cumsum([0] + [len(p.co) for p in group])
        cat = lambda get: np.concatenate([get(p) for p in group])
        co = (cat(lambda p: p.co) - (rig.at["Head"] if head else 0)) @ WEB.T
        no = cat(lambda p: p.no) @ WEB.T
        paint = whole(np.column_stack((cat(lambda p: p.paint), cat(lambda p: p.shade))), 127, "<i1")
        tri = cat(lambda p: p.tri) if len(group) == 1 else np.concatenate([p.tri + b for p, b in zip(group, base)])
        color = np.column_stack((cat(lambda p: colours(p, looks[p.mat], blush[face] if face else 1)), np.ones(base[-1])))
        attributes = dict(POSITION=glb.add(co.astype("<f4"), "VEC3", target=34962, bounds=True),
                          NORMAL=glb.add(whole(no, 127, "<i1"), "VEC3", True, 34962),
                          COLOR_0=glb.add(whole(color, 65535, "<u2"), "VEC4", True, 34962),
                          _PAINT=glb.add(paint, "VEC4", True, 34962),
                          _SLOT=glb.add(cat(lambda p: np.full(len(p.co), slots.index(p.mat), "<u1")), "SCALAR", target=34962))
        unlit = name.startswith(("Face_", "Brow_"))
        if unlit:
            attributes["TEXCOORD_0"] = glb.add(cat(lambda p: p.uv).astype("<f4"), "VEC2", target=34962)
        if not head:
            w = cat(lambda p: p.weights)
            best = np.argsort(-w, axis=1)[:, :4]
            share = np.take_along_axis(w, best, 1)
            share = np.round(share / share.sum(axis=1, keepdims=True) * 255).astype(int)
            share[:, 0] += 255 - share.sum(axis=1)
            best[share == 0] = 0
            attributes["JOINTS_0"] = glb.add(best.astype("<u1"), "VEC4", target=34962)
            attributes["WEIGHTS_0"] = glb.add(share.astype("<u1"), "VEC4", True, 34962)
        meshes.append(dict(name=name, primitives=[dict(attributes=attributes, material=1 if unlit else 0,
                                                       indices=glb.add(tri.astype("<u2" if base[-1] < 65535 else "<u4").ravel(), "SCALAR", target=34963))]))
        node = dict(name=name, mesh=len(meshes) - 1)
        if put_away(name, rig.who):                          # one face and one hairstyle at a time
            node["extensions"] = {"KHR_node_visibility": {"visible": False}}
            if head:
                node["scale"] = [0, 0, 0]                    # for viewers that do not know this extension
        if head:
            nodes[rig.index["Head"]].setdefault("children", []).append(len(nodes))
        else:
            node["skin"] = 0
            top.append(len(nodes))
        nodes.append(node)
    back = np.tile(np.eye(4), (len(rig.names), 1, 1))
    back[:, 3, :3] = [-(WEB @ rig.at[n]) for n in rig.names]                 # glTF keeps matrices column by column
    skin = dict(joints=list(range(len(rig.names))), skeleton=0, inverseBindMatrices=glb.add(back.reshape(-1, 16).astype("<f4"), "MAT4"))
    animations = []
    for clip, poses in clips.items():
        poses = poses + poses[:1]
        times = {k: glb.add((np.arange(k) * (len(poses) - 1) / (k - 1) / FPS).astype("<f4"), "SCALAR", bounds=True) for k in (2, len(poses))}
        samplers, channels = [], []

        def track(bone, what, values, shape):
            values = values if np.abs(values - values[0]).max() > 1 else values[[0, -1]]
            samplers.append(dict(input=times[len(values)], output=glb.add(values, shape, values.dtype.kind == "i"), interpolation="LINEAR"))
            channels.append(dict(sampler=len(samplers) - 1, target=dict(node=rig.index[bone], path=what)))

        for n in rig.names[1:]:
            q = [Matrix(WEB @ p.turns[n] @ WEB.T).to_quaternion() for p in poses]
            for a, b in zip(q, q[1:]):
                if a.dot(b) < 0:
                    b.negate()
            track(n, "rotation", whole([(v.x, v.y, v.z, v.w) for v in q], 32767, "<i2"), "VEC4")
        rest = np.array(nodes[rig.index["Hips"]]["translation"])
        places = np.array([rest + WEB @ p.hips for p in poses]).astype("<f4")
        samplers.append(dict(input=times[len(poses)], output=glb.add(places, "VEC3"), interpolation="LINEAR"))
        channels.append(dict(sampler=len(samplers) - 1, target=dict(node=rig.index["Hips"], path="translation")))
        animations.append(dict(name=clip, samplers=samplers, channels=channels))
    ink = {made["M"][k].name[6:].split(".")[0]: list(v) for k, v in made["OUTLINED"].items()}
    extras = dict(slots=slots, looks={m: looks[m] for m in slots}, ink=ink, blush={f: round(b, 3) for f, b in blush.items()},
                  speed={c: round(ground_speed(rig, clips[c]), 3) for c in SPEED if c in clips})
    glb.save(path, scene=0, scenes=[dict(name="Chibi_" + rig.who, nodes=top, extras=extras)], nodes=nodes, meshes=meshes, skins=[skin],
             animations=animations, extensionsUsed=["KHR_mesh_quantization", "KHR_materials_unlit", "KHR_node_visibility"], extensionsRequired=["KHR_mesh_quantization"],
             materials=[dict(name="Painted", pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=0.6)),
                        dict(name="Drawn", doubleSided=True, pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=1), extensions={"KHR_materials_unlit": {}})])


# --------------------------------------------------------------------------
# The file for the campus map, where whole crowds are drawn at once: src/lib/chibiModel.ts reads it
# --------------------------------------------------------------------------
MAP_FACES = ("chibi", "smile", "sleepy", "surprised")        # nobody is angry or sad at a party
# How far off the shapes may be, in figure units: the skin, the flat face art, the rest. Then how much the paint counts,
# and by how much more the layers of the face are apart, as the skin below them is coarser.
MAP_LEVELS = {"near": (0.012, 0.012, 0.035, 1.0, 0.006), "middle": (0.025, 0.03, 0.15, 0.35, 0.03), "far": (0.06, 0.03, 0.30, 0.05, 0.045)}
TINY = re.compile(r"Glasses|Eyelid_Fold|Lash_Flick|Blush_Lines|Teeth|Tongue|Eye_Highlight|Eye_Glow|Belt_|Shirt_(Button|Pocket|Fold)|Shoe_(Lace|Stitch|Strap)")      # less than a dot from afar
FAR_HAIR = 420                                               # triangles
# Every so manieth frame is kept, and those between are blended.
MAP_STEP = {"Idle": 3, "Walk": 1, "Run": 1, "Sit": 4, "Fish": 4, "Lie": 5, "Tummy": 3, "Dance": 2, "Cheer": 1}
UNIT = 16 / 32767                                            # positions are kept as whole numbers of this


def joined(parts, name):
    """Several parts of one paint and one hairstyle as a single one."""
    new = object.__new__(Part)
    new.__dict__.update(parts[0].__dict__, name=name)
    base = np.cumsum([0] + [len(p.co) for p in parts])
    for key in ("co", "no", "paint", "uv", "shade", "weights"):
        setattr(new, key, np.concatenate([getattr(p, key) for p in parts]))
    new.__dict__.pop("lock", None)
    new.tri = np.concatenate([p.tri + b for p, b in zip(parts, base)])
    return new


def rim_of(p):
    """The points along the open edge of a part."""
    edges = np.sort(np.concatenate((p.tri[:, :2], p.tri[:, 1:], p.tri[:, ::2])), axis=1)
    edge, count = np.unique(edges, axis=0, return_counts=True)
    out = np.zeros(len(p.co), bool)
    out[edge[count == 1]] = True
    return out


def write_map(path, rig, parts, made, clips, blush):
    looks, styles = made["LOOK"], STYLES[rig.who]
    slots = list(dict.fromkeys(p.mat for p in parts))
    blob, rows = bytearray(), []

    def add(a, kind):
        a = np.ascontiguousarray(a)
        rows.append(dict(at=len(blob), count=len(a), size=a.itemsize * (a.shape[1] if a.ndim > 1 else 1), kind=kind))
        blob.extend(a.tobytes())
        return len(rows) - 1

    levels, sizes = {}, {}
    for level, (skin, art, rest, fussy, apart) in MAP_LEVELS.items():
        group = [p.copy(p.tri) for p in parts if (not p.face or p.face in MAP_FACES) and not (level == "far" and TINY.match(p.name))]
        for p in group:
            if p.name == "Mouth_Skin":                       # has to keep fitting the head
                p.lock = rim_of(p)
            elif level != "near" and p.name != "Head" and hasattr(p, "lock"):
                del p.lock
        if level == "far":
            hair = lambda p: p.mat == "Hair" and p.group == "Hair"
            group = [p for p in group if not hair(p)] + [joined([p for p in group if hair(p) and p.hair == style], "Hair_All") for style in styles]
        drawn = lambda p: p.face and p.name != "Mouth_Skin" or p.name.startswith("Blush_Lines")
        fewer(group, lambda p: art if drawn(p) else skin if p.mat == "Skin_Face" else rest * (0.4 if p.name.startswith("Tie") else 1), fussy, {"Hair_All": FAR_HAIR})
        lift(group, apart)
        group = [p for p in group if len(p.tri)]
        for p in group:
            if p.name == "Hair_All":                         # its points come from inside and outside of the locks: light it as one round shape
                out = p.co - np.float32((0, 0.3, 10.6))
                p.no = (out / np.linalg.norm(out, axis=1, keepdims=True)).astype(np.float32)
                p.paint[:, 0] = np.clip(p.paint[:, 0], -0.25, 0.35)
                p.paint[:, 1] = np.minimum(p.paint[:, 1], 0)
                p.shade = np.clip(p.shade, None, 0.35)
        group.sort(key=lambda p: ("", *styles).index(p.hair))                  # what all have first, then each hairstyle
        base = np.cumsum([0] + [len(p.co) for p in group])
        cat = lambda get: np.concatenate([get(p) for p in group])
        full = lambda get: cat(lambda p: np.tile(np.array(get(p), "<u1"), (len(p.co), 1)))
        w = cat(lambda p: p.weights)
        best = np.argsort(-w, axis=1)[:, :4]
        share = np.take_along_axis(w, best, 1)
        share = np.round(share / share.sum(axis=1, keepdims=True) * 255).astype(int)
        share[:, 0] += 255 - share.sum(axis=1)
        best[share == 0] = 0
        pad = np.zeros((base[-1], 1))
        # What belongs to one face, or can be left off, is marked with a number of its own
        mark = lambda p: MAP_FACES.index(p.face) + 1 if p.face else len(MAP_FACES) + 1 if p.group in ("Glasses", "Bow") else 0
        levels[level] = dict(
            points=int(base[-1]),
            position=add(np.column_stack((np.round(cat(lambda p: p.co) @ WEB.T / UNIT), pad)).astype("<i2"), "points"),
            normal=add(np.column_stack((whole(cat(lambda p: p.no) @ WEB.T, 127, "<i1"), pad)).astype("<i1"), "points"),
            paint=add(whole(np.column_stack((cat(lambda p: p.paint), cat(lambda p: p.shade))), 127, "<i1"), "points"),
            art=add(whole(cat(lambda p: p.uv if p.face else p.uv * 0) / 4, 32767, "<i2"), "points"),
            mark=add(full(lambda p: (slots.index(p.mat), mark(p), 0, 0)), "points"),
            joints=add(best.astype("<u1"), "points"), weights=add(share.astype("<u1"), "points"),
            groups=[dict(index=add(np.concatenate([p.tri + b for p, b in zip(group, base) if p.hair == hair]).astype("<u4").ravel(), "triangles"),
                         first=int(min(b for p, b in zip(group, base) if p.hair == hair)), points=int(sum(len(p.co) for p in group if p.hair == hair)))
                    for hair in ("", *styles)])
        if os.environ.get("CHIBI_PARTS"):
            tally = {}
            for p in group:
                if p.face in ("", "chibi"):
                    k = (p.hair, p.name.rstrip("0123456789_"))
                    tally[k] = tally.get(k, 0) + len(p.tri)
            print("PARTS", level, sorted(((n, *k) for k, n in tally.items()), reverse=True)[:26])
        count = lambda hair, face: sum(len(p.tri) for p in group if p.hair in ("", hair) and p.face in ("", face))
        sizes[level] = [count(hair, MAP_FACES[0]) for hair in styles]
    # The moves, as the matrices of all bones in each frame. One row of a matrix after another, each through all frames
    moves, at = {}, 0
    frames = []
    for clip, step in MAP_STEP.items():
        kept = clips[clip][::step]
        assert len(clips[clip]) % step == 0
        moves[clip] = dict(row=at, frames=len(kept), seconds=len(clips[clip]) / FPS)
        at += len(kept)
        for p in kept:
            m = p.matrices()
            frames.append(np.concatenate((WEB @ m[:, :, :3] @ WEB.T, (m[:, :, 3] @ WEB.T)[:, :, None]), axis=2).reshape(-1, 4))
    frames = np.array(frames).transpose(1, 0, 2)
    top = dict(who=rig.who, styles=styles, faces=MAP_FACES, slots=slots, looks={m: looks[m] for m in slots}, blush={f: round(blush[f], 3) for f in MAP_FACES},
               unit=UNIT, bones=len(rig.names), head=rig.index["Head"], frames=at, matrices=add(frames.reshape(-1, 4).astype("<f2"), "points"), moves=moves,
               speed={c: round(ground_speed(rig, clips[c]), 3) for c in SPEED}, levels=levels)
    folder = tempfile.mkdtemp()
    with open(os.path.join(folder, "map.json"), "w") as f:
        json.dump(dict(rows=rows, top=top), f)
    with open(os.path.join(folder, "map.bin"), "wb") as f:
        f.write(blob)
    helper("pack.mjs", folder)
    shutil.copy(os.path.join(folder, "packed.bin"), path)
    shutil.rmtree(folder)
    return f"map: {', '.join(f'{level} {n}' for level, n in sizes.items())} triangles, {len(blob) / 1e3:.0f} kB packed to {os.path.getsize(path) / 1e3:.0f} kB"


# --------------------------------------------------------------------------
def make(who):
    made, parts, blush = read_parts(who)
    count = lambda hair: sum(len(p.tri) for p in parts if p.face in ("", FACES[0]) and p.hair in ("", hair))
    before = [count(hair) for hair in STYLES[who]]
    rig = Rig(who, made)
    drop_covered(parts)
    ring_limbs(parts, rig)
    trim(parts, who)
    simplify(parts)
    after = [count(hair) for hair in STYLES[who]]
    shade(parts, made["LOOK"], who)
    for p in parts:
        p.weights = rig.weigh(p)
    actor = Actor(rig, parts)
    shown = [p for p in parts if not p.face and p.hair in ("", STYLES[who][0])]
    actor.settle(shown, np.concatenate([p.weights for p in shown]))
    clips = {c: bake(rig, actor, c) for c in CLIPS}
    path = os.path.join(HERE, "prototype", who + ".glb")
    write_glb(path, rig, parts, made, clips, blush)
    print(write_map(os.path.join(HERE, "..", "src", "chibi", who + ".bin"), rig, parts, made, clips, blush))
    stage(who, rig, parts, made, clips)
    bpy.data.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, f"chibi_{who}_rig.blend"), compress=True)
    sizes = ", ".join(f"{hair} {a:,} to {b:,}" for hair, a, b in zip(STYLES[who], before, after))
    print(f"RIG {who}: triangles with {sizes}; {len(rig.names)} bones, {len(clips)} clips, {os.path.getsize(path) / 1e6:.2f} MB")
    return rig, parts, clips


if __name__ == "__main__":
    for who in sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["boy", "girl"]:
        make(who)
