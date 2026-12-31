"""
Chibi school boy and girl: collectible figurines, built entirely with bpy.

How to use
    Blender > Scripting workspace > New > paste this file > Run Script.
    Set CHARACTER below to "boy" or "girl" first.
    HAIR picks one of three hairstyles: messy, parted or fluffy for the boy,
    curly, bob or pigtails for the girl.
    Then press F12 to render (1536 x 1536, Cycles).

What it does
    * Makes its own scene called "Chibi_Figurine". Other scenes in the open file
      are left alone. Running it again replaces only what it made before.
    * Every part is a separate, named object with live modifiers, sorted into
      collections: Head, Hair, Outfit, Limbs, Shoes, Studio, then Glasses
      for the boy, or Bow for the girl.
    * Needs no images, add-ons or other files.

Units and axes
    1 unit = 1 cm, so each figure stands about 15 cm tall. They face -Y; +X is the
    right-hand side of the picture. Positions come from the reference picture:
    100 px = 1 unit, x = 540 is the centre line and y = 1500 is the ground.
"""

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

# --------------------------------------------------------------------------
# Settings
# --------------------------------------------------------------------------
SCENE_NAME = "Chibi_Figurine"
PREFIX = "Chibi_"
CHARACTER = "boy"        # boy or girl
HAIR = ""                # boy: messy, parted or fluffy. girl: curly, bob or pigtails. Empty is the first
RESOLUTION = 1536
SAMPLES = 256
CAMERA_ANGLE = 28.0      # degrees round from the front: the three-quarter view
CAMERA_HEIGHT = 7.0      # degrees above level
CAMERA_SCALE = 16.9      # orthographic width, in units
SEED = 7
EXPRESSION = "chibi"     # chibi, smile, sleepy, surprised, angry, sad or mysterious
RENDER_NOW = False       # True renders as soon as the scene is built
RENDER_PATH = f"//chibi_{CHARACTER}.png"

GIRL = CHARACTER == "girl"
HAIRSTYLES = ("curly", "bob", "pigtails") if GIRL else ("messy", "parted", "fluffy")
HAIR = HAIR or HAIRSTYLES[0]
HEAD_TILT = -4.0 if GIRL else 7.0      # degrees

COLORS = {
    "skin": "#FFE9DB",
    "blush": "#FF9C8C",
    "hair": "#6C4040",
    "hair_light": "#B8705A",
    "hair_shine": "#F2B9A0",
    "line": "#2A1714",
    "mouth": "#A8453F",
    "tongue": "#F6A896",
    "shirt": "#F3EEF6",
    "shirt_line": "#B4A8C0",
    "tie": "#28594A",
    "trousers": "#353E66",
    "trousers_line": "#191F3A",
    "belt": "#4A2E2B",
    "shoe": "#643631",
    "sole": "#452320",
    "metal": "#D8C2BC",
    "frame": "#A06C60",
    "temple": "#3B2220",
    "backdrop": "#8F83A3",
}
if GIRL:
    COLORS.update({"hair": "#70452F", "hair_light": "#C08A62", "hair_shine": "#DBA985", "skirt": "#3B4469",
                   "sock": "#F6F2F8", "ribbon": "#1F5F48"})

# Faces. Eye and brow points are (u, height): u = -1 at the inner corner of the
# eye, 1 at the outer. "iris" is half width, half height, vertical shift. "wing"
# is where the lash ends, from the outer corner. A mouth is a "line" (half width,
# curve, lean) or "open", with top and bottom edges as (x, height).
EXPRESSIONS = {
    "chibi": {
        "upper": [(-0.98, -0.04), (-0.84, 0.20), (-0.54, 0.39), (-0.18, 0.46), (0.24, 0.45), (0.66, 0.34), (1.0, 0.09)],
        "lower": [(1.0, 0.09), (0.90, -0.17), (0.60, -0.38), (0.16, -0.49), (-0.32, -0.51), (-0.74, -0.40), (-0.98, -0.04)],
        "iris": (0.475, 0.535, 0.02), "wing": (0.08, -0.12), "blush": 0.34,
        "brow": [(-0.80, 1.06), (-0.15, 1.19), (0.62, 1.05)],
        "open": {"top": [(-0.66, 0.035), (-0.30, -0.015), (0.30, -0.015), (0.66, 0.035)],
                 "bottom": [(0.66, 0.035), (0.665, -0.10), (0.60, -0.30), (0.38, -0.51), (0.0, -0.60), (-0.38, -0.51), (-0.60, -0.30), (-0.665, -0.10), (-0.66, 0.035)],
                 "tongue": -0.11}},
    "smile": {
        "upper": [(-1.0, -0.20), (-0.82, 0.06), (-0.45, 0.27), (0.0, 0.345), (0.45, 0.33), (0.80, 0.20), (1.0, 0.0)],
        "lower": [(1.0, 0.0), (0.86, -0.24), (0.45, -0.46), (0.0, -0.53), (-0.45, -0.49), (-0.82, -0.37), (-1.0, -0.20)],
        "iris": (0.51, 0.50, -0.03), "brow": [(-0.62, 0.92), (-0.1, 1.06), (0.68, 0.98)],
        "line": (0.36, 0.115, 0.0)},
    "sleepy": {
        "upper": [(-1.0, -0.24), (-0.82, -0.09), (-0.45, 0.01), (0.0, 0.04), (0.45, 0.02), (0.80, -0.07), (1.0, -0.20)],
        "lower": [(1.0, -0.20), (0.86, -0.33), (0.45, -0.47), (0.0, -0.52), (-0.45, -0.49), (-0.82, -0.39), (-1.0, -0.24)],
        "iris": (0.50, 0.50, -0.03), "wing": (0.20, -0.02), "shine": 0.7,
        "brow": [(-0.60, 0.90), (0.0, 0.98), (0.66, 0.84)],
        "open": {"top": [(-0.13, -0.12), (-0.08, -0.05), (0.0, -0.03), (0.08, -0.05), (0.13, -0.12)],
                 "bottom": [(0.13, -0.12), (0.08, -0.19), (0.0, -0.21), (-0.08, -0.19), (-0.13, -0.12)]}},
    "surprised": {
        "upper": [(-0.96, -0.04), (-0.80, 0.32), (-0.42, 0.57), (0.0, 0.65), (0.42, 0.61), (0.82, 0.38), (1.0, 0.0)],
        "lower": [(1.0, 0.0), (0.88, -0.34), (0.48, -0.58), (0.0, -0.64), (-0.42, -0.60), (-0.80, -0.38), (-0.96, -0.04)],
        "iris": (0.40, 0.52, -0.04), "wing": (0.13, -0.08), "blush": 0.50,
        "brow": [(-0.55, 1.20), (0.0, 1.36), (0.62, 1.24)],
        "open": {"top": [(-0.24, -0.30), (-0.17, -0.09), (0.0, -0.02), (0.17, -0.09), (0.24, -0.30)],
                 "bottom": [(0.24, -0.30), (0.18, -0.52), (0.0, -0.61), (-0.18, -0.52), (-0.24, -0.30)], "tongue": -0.28}},
    "angry": {
        "upper": [(-1.0, -0.26), (-0.82, -0.09), (-0.45, 0.06), (0.0, 0.21), (0.45, 0.33), (0.80, 0.32), (1.0, 0.12)],
        "lower": [(1.0, 0.12), (0.88, -0.16), (0.45, -0.40), (0.0, -0.48), (-0.45, -0.47), (-0.82, -0.40), (-1.0, -0.26)],
        "iris": (0.44, 0.47, -0.04), "wing": (0.26, 0.18), "shine": 0.8, "blush": 0.50, "brow_width": 1.4,
        "brow": [(-0.95, 0.40), (-0.20, 0.72), (0.75, 1.06)],
        "open": {"top": [(-0.36, -0.10), (-0.22, 0.0), (0.0, 0.03), (0.22, 0.0), (0.36, -0.10)],
                 "bottom": [(0.36, -0.10), (0.39, -0.30), (0.24, -0.43), (0.0, -0.45), (-0.24, -0.43), (-0.39, -0.30), (-0.36, -0.10)],
                 "tongue": -0.25, "teeth": True}},
    "sad": {
        "upper": [(-0.96, -0.04), (-0.80, 0.26), (-0.42, 0.43), (0.0, 0.44), (0.42, 0.34), (0.80, 0.12), (1.0, -0.14)],
        "lower": [(1.0, -0.14), (0.86, -0.36), (0.45, -0.54), (0.0, -0.58), (-0.42, -0.54), (-0.80, -0.34), (-0.96, -0.04)],
        "iris": (0.49, 0.55, -0.03), "wing": (0.15, -0.10), "shine": 1.2, "blush": 0.55, "tears": True,
        "brow": [(-0.80, 1.16), (-0.15, 1.02), (0.62, 0.72)],
        "open": {"top": [(-0.34, -0.25), (-0.20, -0.09), (0.0, -0.045), (0.20, -0.09), (0.34, -0.25)],
                 "bottom": [(0.34, -0.25), (0.18, -0.245), (0.0, -0.20), (-0.18, -0.245), (-0.34, -0.25)]}},
    "mysterious": {
        "upper": [(-1.0, -0.28), (-0.82, -0.10), (-0.45, 0.05), (0.0, 0.13), (0.45, 0.16), (0.80, 0.10), (1.0, -0.02)],
        "lower": [(1.0, -0.02), (0.86, -0.23), (0.45, -0.43), (0.0, -0.50), (-0.45, -0.48), (-0.82, -0.40), (-1.0, -0.28)],
        "iris": (0.49, 0.49, -0.04), "wing": (0.27, 0.12), "shine": 0.75, "blush": 0.35,
        "brow": [(-0.80, 0.66), (-0.10, 0.84), (0.72, 0.94)],
        "line": (0.30, 0.07, 0.05)},
}
FACE = EXPRESSIONS[EXPRESSION]
if GIRL:      # the same moods with taller eyes, finer brows and a smaller mouth
    FACE = {**FACE, "brow_width": 0.62 * FACE.get("brow_width", 1.0), "brow": [(u, 0.64 + 0.72 * z) for u, z in FACE["brow"]],
            "iris": (FACE["iris"][0] * 1.05, FACE["iris"][1] * 1.12, FACE["iris"][2])}
    for edge in ("upper", "lower"):
        FACE[edge] = [(u, z * 1.16) for u, z in FACE[edge]]
    if EXPRESSION == "chibi":
        FACE["open"] = {"top": [(-0.56, 0.05), (-0.28, -0.015), (0.0, -0.03), (0.28, -0.015), (0.56, 0.05)],
                        "bottom": [(0.56, 0.05), (0.565, -0.14), (0.49, -0.40), (0.29, -0.61), (0.0, -0.68),
                                   (-0.29, -0.61), (-0.49, -0.40), (-0.565, -0.14), (-0.56, 0.05)], "tongue": -0.24, "teeth": True}

# --------------------------------------------------------------------------
# Scene and collections
# --------------------------------------------------------------------------
def remove_previous():
    """Delete only what an earlier run of this script created."""
    old = bpy.data.scenes.get(SCENE_NAME)
    if old:
        for ob in list(old.collection.all_objects):
            if ob.name.startswith(PREFIX):
                bpy.data.objects.remove(ob, do_unlink=True)
        if len(bpy.data.scenes) > 1:
            bpy.data.scenes.remove(old)
        else:
            old.name = SCENE_NAME + "_old"
    # collections twice: the parent goes first, which frees the ones it held
    for store in (bpy.data.collections, bpy.data.collections, bpy.data.meshes, bpy.data.materials,
                  bpy.data.lights, bpy.data.cameras, bpy.data.worlds):
        for block in list(store):
            if block.name.startswith(PREFIX) and block.users == 0:
                store.remove(block)


remove_previous()
scene = bpy.data.scenes.new(SCENE_NAME)
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 0.01
scene.unit_settings.length_unit = "CENTIMETERS"

root_col = bpy.data.collections.new(PREFIX + "Figurine")
scene.collection.children.link(root_col)
COL = {}
for label in ("Head", "Hair", *(("Bow",) if GIRL else ("Glasses",)), "Outfit", "Limbs", "Shoes"):
    COL[label] = bpy.data.collections.new(PREFIX + label)
    root_col.children.link(COL[label])
COL["Studio"] = bpy.data.collections.new(PREFIX + "Studio")
scene.collection.children.link(COL["Studio"])


# --------------------------------------------------------------------------
# Materials
# --------------------------------------------------------------------------
def rgba(hex_color):
    """'#RRGGBB' to the linear colour Blender expects."""
    h = hex_color.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def set_input(node, name, value):
    if name in node.inputs:
        node.inputs[name].default_value = value


LOOK = {}      # settings of every material by name, also read by chibi_rig.py


class Mat:
    """A soft painted material. The mesh attribute "Paint" carries the brushwork:
    x = shade (-1 shadow .. 1 light), y = shine (above 0 inside a highlight), z = blush."""

    def __init__(self, name, color, light=None, shade=(0.62, 0.55, 0.66), shine="#FFFFFF", rough=0.6,
                 spec=0.3, ao=0.45, lift=0.16, metal=0.0):
        LOOK[name] = dict(color=color, light=light, shade=shade, shine=shine, rough=rough, spec=spec, ao=ao, lift=lift)
        self.mat = bpy.data.materials.new(PREFIX + name)
        if self.mat.node_tree is None:
            self.mat.use_nodes = True
        self.tree = self.mat.node_tree
        self.tree.nodes.clear()
        self.out = self.node("ShaderNodeOutputMaterial")
        self.bsdf = self.node("ShaderNodeBsdfPrincipled")
        self.link(self.bsdf.outputs[0], self.out.inputs["Surface"])
        self.color = rgba(color)
        self.mat.diffuse_color = self.color
        set_input(self.bsdf, "Roughness", rough)
        set_input(self.bsdf, "Specular IOR Level", spec)
        set_input(self.bsdf, "Metallic", metal)
        self.bsdf.inputs["Emission Strength"].default_value = lift
        brush = self.node("ShaderNodeAttribute", attribute_name="Paint")
        xyz = self.node("ShaderNodeSeparateXYZ")
        self.link(brush.outputs["Vector"], xyz.inputs[0])
        self.brush = xyz.outputs
        base = self.base()
        dark = self.math("MINIMUM", self.math("MAXIMUM", self.math("MULTIPLY", xyz.outputs[0], -1.0), 0.0), 1.0)
        lit = self.math("MINIMUM", self.math("MAXIMUM", xyz.outputs[0], 0.0), 1.0)
        col = self.mix(dark, base, self.mix(1.0, base, (*shade, 1.0), "MULTIPLY"))
        col = self.mix(lit, col, rgba(light) if light else self.mix(1.0, base, (1.25, 1.25, 1.25, 1.0), "MULTIPLY"))
        col = self.mix(xyz.outputs[2], col, rgba(COLORS["blush"]))
        spot = self.math("SUBTRACT", 1.0, self.smooth(xyz.outputs[1], 0.0, 0.45))
        col = self.mix(self.math("MULTIPLY", spot, 0.92), col, rgba(shine))
        if ao > 0:       # darker where parts meet
            near = self.node("ShaderNodeAmbientOcclusion", samples=6)
            near.inputs["Distance"].default_value = 0.55
            grey = self.node("ShaderNodeSeparateColor")
            self.link(near.outputs["Color"], grey.inputs[0])
            gap = self.math("MULTIPLY", self.math("SUBTRACT", 1.0, grey.outputs[0]), ao)
            col = self.mix(gap, col, self.mix(1.0, col, (*[v * 0.45 for v in shade], 1.0), "MULTIPLY"))
        self.link(col, self.bsdf.inputs["Base Color"])
        self.link(col, self.bsdf.inputs["Emission Color"])

    def base(self):
        return self.color

    def node(self, kind, **props):
        n = self.tree.nodes.new(kind)
        for key, value in props.items():
            setattr(n, key, value)
        return n

    def link(self, a, b):
        self.tree.links.new(a, b)

    def mix(self, fac, a, b, blend="MIX"):
        """Colour mix. Each argument is a socket or a plain value."""
        n = self.node("ShaderNodeMix", data_type="RGBA", blend_type=blend)
        for sock, value in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
            if hasattr(value, "is_output"):
                self.link(value, sock)
            else:
                sock.default_value = value
        return n.outputs[2]

    def math(self, op, a, b=0.0):
        n = self.node("ShaderNodeMath", operation=op)
        for sock, value in ((n.inputs[0], a), (n.inputs[1], b)):
            if hasattr(value, "is_output"):
                self.link(value, sock)
            else:
                sock.default_value = value
        return n.outputs[0]

    def smooth(self, value, lo, hi):
        """1 at lo, fading to 0 at hi."""
        n = self.node("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP")
        self.link(value, n.inputs[0])
        n.inputs[1].default_value = lo
        n.inputs[2].default_value = hi
        n.inputs[3].default_value = 1.0
        n.inputs[4].default_value = 0.0
        return n.outputs[0]


class Drawn(Mat):
    """Flat face art: unlit, one colour or painted from the part's own coordinates."""

    def __init__(self, name, color, paint=None):
        LOOK[name] = dict(color=color)
        self.mat = bpy.data.materials.new(PREFIX + name)
        if self.mat.node_tree is None:
            self.mat.use_nodes = True
        self.tree = self.mat.node_tree
        self.tree.nodes.clear()
        self.color = rgba(color)
        self.mat.diffuse_color = self.color
        self.out = self.node("ShaderNodeOutputMaterial")
        flat = self.node("ShaderNodeEmission")
        flat.inputs[0].default_value = self.color
        self.link(flat.outputs[0], self.out.inputs["Surface"])
        if paint:
            uv = self.node("ShaderNodeUVMap")
            xyz = self.node("ShaderNodeSeparateXYZ")
            self.link(uv.outputs[0], xyz.inputs[0])
            self.link(paint(self, xyz.outputs[0], xyz.outputs[1]), flat.inputs[0])


def iris_paint(m, x, y):
    """Dark above, warm and lit below, inside a dark rim."""
    r = m.math("SQRT", m.math("ADD", m.math("MULTIPLY", x, x), m.math("MULTIPLY", y, y)))
    light = m.mix(m.smooth(y, -0.90, -0.30), rgba("#7E4636"), rgba("#E8A67E"))
    col = m.mix(m.smooth(y, -0.22, 0.30), rgba("#2B1D1D"), light)
    rim = m.math("SUBTRACT", 1.0, m.smooth(r, 0.86, 0.97))
    return m.mix(rim, col, rgba("#24130F"))


def white_paint(m, x, y):
    """White, with the soft shadow of the lid across the top."""
    return m.mix(m.smooth(y, 0.02, 0.42), rgba("#CFC4D6"), m.color)


def lash_paint(m, x, y):
    """Dark lash that warms to red-brown at the outer corner."""
    return m.mix(m.smooth(x, 0.62, 0.98), rgba("#6E342A"), m.color)


def lens_material():
    """Clear lens: see-through with a faint reflection, so the eyes stay readable."""
    m = Drawn("Lens", "#FFFFFF")
    clear = m.node("ShaderNodeBsdfTransparent")
    gloss = m.node("ShaderNodeBsdfAnisotropic")
    gloss.inputs["Roughness"].default_value = 0.06
    fres = m.node("ShaderNodeFresnel")
    fres.inputs[0].default_value = 1.25
    mix = m.node("ShaderNodeMixShader")
    m.link(fres.outputs[0], mix.inputs[0])
    m.link(clear.outputs[0], mix.inputs[1])
    m.link(gloss.outputs[0], mix.inputs[2])
    m.link(mix.outputs[0], m.out.inputs["Surface"])
    return m.mat


def outline_material(key, color):
    """Ink line: only the far side of a slightly larger shell shows, and it casts no shadow."""
    m = Drawn("Outline_" + key.title(), color)
    ink = m.out.inputs["Surface"].links[0].from_socket
    clear = m.node("ShaderNodeBsdfTransparent")
    side, path = m.node("ShaderNodeNewGeometry"), m.node("ShaderNodeLightPath")
    show = m.math("MULTIPLY", m.math("SUBTRACT", 1.0, side.outputs["Backfacing"]), path.outputs["Is Camera Ray"])
    mix = m.node("ShaderNodeMixShader")
    m.link(show, mix.inputs[0])
    m.link(clear.outputs[0], mix.inputs[1])
    m.link(ink, mix.inputs[2])
    m.link(mix.outputs[0], m.out.inputs["Surface"])
    return m.mat


SKIN = dict(light="#FFF8F2", shade=(0.93, 0.72, 0.62), rough=0.65, spec=0.2, ao=0.30, lift=0.42)
M = {
    "face": Mat("Skin_Face", COLORS["skin"], **SKIN).mat,
    "skin": Mat("Skin", COLORS["skin"], **SKIN).mat,
    "hair": Mat("Hair", COLORS["hair"], light=COLORS["hair_light"], shade=(0.36, 0.26, 0.32), shine=COLORS["hair_shine"],
                rough=0.48, spec=0.34, ao=0.75, lift=0.15).mat,
    "white": Drawn("Eye_White", "#FFFFFF", white_paint).mat,
    "iris": Drawn("Iris", "#8E5644", iris_paint).mat,
    "pupil": Drawn("Pupil", "#1F1212").mat,
    "glint": Drawn("Eye_Highlight", "#FFFFFF").mat,
    "glint_soft": Drawn("Eye_Glow", "#A08C86").mat,
    "teeth": Drawn("Teeth", "#FFFDFB").mat,
    "tear": Drawn("Tear", "#CFE6FA").mat,
    "mouth": Drawn("Mouth", COLORS["mouth"]).mat,
    "tongue": Drawn("Tongue", COLORS["tongue"]).mat,
    "crease": Drawn("Eyelid_Crease", "#D9A28E").mat,
    "hatch": Drawn("Blush_Line", "#F4A696").mat,
    "brow": Drawn("Eyebrow", "#2E1A18" if GIRL else "#4A2C2A").mat,
    "lip": Drawn("Lip_Line", "#7E302C").mat,
    "line": Drawn("Face_Line", COLORS["line"], lash_paint).mat,
    "shirt": Mat("Shirt", COLORS["shirt"], light="#FFFFFF", shade=(0.76, 0.70, 0.82), rough=0.8, spec=0.15, lift=0.24).mat,
    "shirt_line": Mat("Shirt_Stitch", COLORS["shirt_line"], ao=0.0).mat,
    "tie": Mat("Tie", COLORS["tie"], light="#4C8468", rough=0.5).mat,
    "trousers": Mat("Trousers", COLORS["trousers"], light="#5A6594", shade=(0.44, 0.42, 0.50), rough=0.6, spec=0.3).mat,
    "trousers_line": Mat("Trousers_Stitch", COLORS["trousers_line"], ao=0.0).mat,
    "belt": Mat("Belt_Leather", COLORS["belt"], rough=0.45).mat,
    "shoe": Mat("Shoe_Leather", COLORS["shoe"], light="#9A5A4C", shine="#F0B8A4", rough=0.35, spec=0.5).mat,
    "sole": Mat("Shoe_Sole", COLORS["sole"], light="#7A4238", rough=0.5).mat,
    "metal": Mat("Buckle_Metal", COLORS["metal"], rough=0.3, spec=0.6, ao=0.2).mat,
    "frame": Mat("Glasses_Frame", COLORS["frame"], light="#E9C8B8", rough=0.35, spec=0.5, ao=0.1).mat,
    "temple": Mat("Glasses_Temple", COLORS["temple"], rough=0.4, spec=0.5, ao=0.1).mat,
    "lens": lens_material(),
}
if GIRL:
    M.update({
        "skirt": Mat("Skirt", COLORS["skirt"], light="#6672A4", shade=(0.42, 0.40, 0.50), rough=0.6, spec=0.3).mat,
        "sock": Mat("Sock", COLORS["sock"], light="#FFFFFF", shade=(0.76, 0.70, 0.82), rough=0.8, spec=0.15, lift=0.42).mat,
        "ribbon": Mat("Ribbon", COLORS["ribbon"], light="#4F9474", shade=(0.40, 0.46, 0.48), rough=0.45, spec=0.35).mat})
back = Mat("Backdrop", "#5F566C", rough=1.0, spec=0.0, ao=0.0, lift=0.55)     # partly self-lit: one solid purple
back.tree.links.remove(back.bsdf.inputs["Emission Color"].links[0])
back.bsdf.inputs["Emission Color"].default_value = rgba(COLORS["backdrop"])
M["backdrop"] = back.mat

OUTLINED = {   # part of the figure: (outline colour, width)
    "face": ("#7A3F33", 0.022), "skin": ("#7A3F33", 0.022), "hair": ("#22100F", 0.016),
    "shirt": ("#5E4E62", 0.018), "tie": ("#0C261D", 0.018), "trousers": ("#10142C", 0.020),
    "belt": ("#120A09", 0.016), "shoe": ("#1C0C0A", 0.020), "sole": ("#1C0C0A", 0.018),
    "frame": ("#2E1614", 0.018), "temple": ("#1C0C0A", 0.012)}
if GIRL:
    OUTLINED.update({"skirt": ("#10142C", 0.018), "sock": ("#5E4E62", 0.016), "ribbon": ("#0A2219", 0.016)})
OUTLINE = {M[key].name: (outline_material(key, color), width) for key, (color, width) in OUTLINED.items()}


# --------------------------------------------------------------------------
# Geometry helpers. A "geo" is (verts, faces, uvs-per-vertex).
# --------------------------------------------------------------------------
def curve(points, n):
    """n samples along a Catmull-Rom curve through tuples of any length."""
    pts = [tuple(p) if hasattr(p, "__len__") else (p,) for p in points]
    ext = [tuple(2 * a - b for a, b in zip(pts[0], pts[1]))] + pts + \
          [tuple(2 * a - b for a, b in zip(pts[-1], pts[-2]))]
    out = []
    for i in range(n):
        t = i / (n - 1) * (len(pts) - 1)
        k = min(int(t), len(pts) - 2)
        t -= k
        p0, p1, p2, p3 = ext[k:k + 4]
        out.append(tuple(
            0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                   + (3 * b - a - 3 * c + d) * t ** 3)
            for a, b, c, d in zip(p0, p1, p2, p3)))
    return out


def scalars(values, n):
    return [p[0] for p in curve(values, n)]


def loft(rings, cap=True, closed=False):
    """Skin a list of equal-length rings of points."""
    n, m = len(rings[0]), len(rings)
    verts = [Vector(p) for r in rings for p in r]
    uvs = [(j / n, i / max(m - 1, 1)) for i in range(m) for j in range(n)]
    faces = []
    for i in range(m if closed else m - 1):
        a, b = i * n, ((i + 1) % m) * n
        for j in range(n):
            k = (j + 1) % n
            faces.append((a + j, a + k, b + k, b + j))
    if cap and not closed:
        for base, v in ((0, 0.0), ((m - 1) * n, 1.0)):
            verts.append(sum((verts[base + j] for j in range(n)), Vector()) / n)
            uvs.append((0.5, v))
            c = len(verts) - 1
            faces += [(c, base + j, base + (j + 1) % n) for j in range(n)]
    return verts, faces, uvs


def sgnpow(v, p):
    return math.copysign(abs(v) ** p, v)


def ellipse_ring(cx, cy, z, rx, ry, power=2.0, n=48, ripple=None):
    """Horizontal superellipse; ripple(angle) scales the radius for folds."""
    out = []
    for j in range(n):
        a = 2 * math.pi * j / n
        k = ripple(a) if ripple else 1.0
        out.append((cx + rx * k * sgnpow(math.cos(a), 2 / power),
                    cy + ry * k * sgnpow(math.sin(a), 2 / power), z))
    return out


def sweep(points, normals, widths, thicks, n=16, under=1.0, grooves=(), depth=0.0,
          cap=True, closed=False, power=2.0):
    """Sweep an oval along a path. 'grooves' lists where (-1..1) strand lines are engraved."""
    pts = [Vector(p) for p in points]
    rings, m = [], len(pts)
    for i, p in enumerate(pts):
        if closed:
            tan = pts[(i + 1) % m] - pts[i - 1]
        else:
            tan = pts[min(i + 1, m - 1)] - pts[max(i - 1, 0)]
        tan = tan.normalized() if tan.length > 1e-9 else Vector((0, 0, 1))
        nrm = Vector(normals[i] if isinstance(normals, list) else normals)
        nrm = nrm - tan * nrm.dot(tan)
        nrm = nrm.normalized() if nrm.length > 1e-6 else tan.orthogonal().normalized()
        side = tan.cross(nrm)
        ring = []
        for j in range(n):
            a = 2 * math.pi * j / n
            u, h = sgnpow(math.cos(a), 2 / power), sgnpow(math.sin(a), 2 / power)
            if h < 0:
                h *= under
            elif grooves:
                h *= 1.0 - depth * max(math.exp(-((u - g) / 0.12) ** 2) for g in grooves)
            ring.append(p + side * (widths[i] * u) + nrm * (thicks[i] * h))
        rings.append(ring)
    return loft(rings, cap=cap, closed=closed)


def tube(points, radius, normal=(0, -1, 0), closed=False, n=10):
    m = len(points)
    return sweep(points, normal, [radius] * m, [radius] * m, n=n, closed=closed)


def ball(center, radii, power=2.0, seg=32, rows=20):
    rings = []
    for i in range(1, rows):
        a = -math.pi / 2 + math.pi * i / rows
        c, s = sgnpow(math.cos(a), 2 / power), sgnpow(math.sin(a), 2 / power)
        rings.append(ellipse_ring(center[0], center[1], center[2] + radii[2] * s,
                                  radii[0] * c, radii[1] * c, power, seg))
    return loft(rings)


def moved(geo, matrix):
    return ([matrix @ Vector(v) for v in geo[0]], *geo[1:])


def make(name, geos, mat, col, parent=None, subsurf=1, solidify=0.0, remesh=0.0,
         smooth=0, sharp=0.0):
    """Turn one or more geos into a named object with live modifiers. A geo may carry a
    fourth list, the paint of each point. 'sharp' keeps edges steeper than that many degrees crisp."""
    if isinstance(geos, tuple):
        geos = [geos]
    verts, faces, uvs, paint = [], [], [], []
    for v, f, t, *extra in geos:
        base = len(verts)
        verts += [tuple(p) for p in v]
        faces += [tuple(base + i for i in face) for face in f]
        uvs += t
        paint += extra[0] if extra else [(0.0, -1.0, 0.0)] * len(v)
    me = bpy.data.meshes.new(PREFIX + name)
    me.from_pydata(verts, [], faces)
    layer = me.uv_layers.new(name="UVMap")
    layer.data.foreach_set("uv", [c for loop in me.loops for c in uvs[loop.vertex_index]])
    brush = me.attributes.new("Paint", "FLOAT_VECTOR", "POINT")
    brush.data.foreach_set("vector", [c for p in paint for c in p])
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if all(e.is_manifold for e in bm.edges) and bm.calc_volume(signed=True) < 0:      # it guesses wrong on some strongly bent locks
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if sharp:
        me.set_sharp_from_angle(angle=math.radians(sharp))
    me.materials.append(mat)
    ob = bpy.data.objects.new(PREFIX + name, me)
    COL[col].objects.link(ob)
    if parent:
        ob.parent = parent
    if solidify:
        md = ob.modifiers.new("Thickness", "SOLIDIFY")
        md.thickness = solidify
        md.offset = 0.0
    if remesh:
        md = ob.modifiers.new("Blend Parts", "REMESH")
        md.mode = "VOXEL"
        md.voxel_size = remesh
        md.use_smooth_shade = True
    if smooth:
        md = ob.modifiers.new("Soften", "SMOOTH")
        md.factor = 0.5
        md.iterations = smooth
    if subsurf:
        md = ob.modifiers.new("Subdivision", "SUBSURF")
        md.levels = 1
        md.render_levels = subsurf
    if mat.name in OUTLINE:
        ink, width = OUTLINE[mat.name]
        me.materials.append(ink)
        md = ob.modifiers.new("Outline", "SOLIDIFY")
        md.thickness = width
        md.offset = 1.0
        md.use_flip_normals = True
        md.use_rim = False
        md.material_offset = 1
        if subsurf:   # before Subdivision: same line, and the scene builds ten times faster
            ob.modifiers.move(len(ob.modifiers) - 1, len(ob.modifiers) - 2)
    return ob


def empty(name, location, col, parent=None):
    ob = bpy.data.objects.new(PREFIX + name, None)
    ob.empty_display_size = 0.6
    ob.location = location
    COL[col].objects.link(ob)
    ob.parent = parent
    return ob


# --------------------------------------------------------------------------
# Reference picture coordinates
# --------------------------------------------------------------------------
HEAD_PX = (535.0, 470.0)
TILT = math.radians(HEAD_TILT)


def world(px, py):
    """Picture pixel to body (x, z)."""
    return (px - 540.0) / 100.0, (1500.0 - py) / 100.0


def picture(x, z):
    """Head-local (x, z) to picture pixel."""
    c, s = math.cos(TILT), math.sin(TILT)
    return HEAD_PX[0] + 100 * (x * c - z * s), HEAD_PX[1] - 100 * (x * s + z * c)


def headxz(px, py):
    """Picture pixel to head-local (x, z), with the head tilt taken out."""
    dx, dz = (px - HEAD_PX[0]) / 100.0, (HEAD_PX[1] - py) / 100.0
    c, s = math.cos(TILT), math.sin(TILT)
    return dx * c + dz * s, -dx * s + dz * c


root = empty("Root", (0, 0, 0), "Outfit")
hx, hz = world(*HEAD_PX)
head = empty("Head_Control", (hx, 0, hz), "Head", root)
head.rotation_euler = (0, -TILT, 0)

# --------------------------------------------------------------------------
# Head: a ball on top, and a wide soft-cornered jaw traced from the reference
# --------------------------------------------------------------------------
HEAD_TOP, HEAD_BOTTOM = 2.9, -2.53
# height, half width, front depth, back depth (negative: the underside is already in front of the neck)
JAW = [
    (0.00, 2.48, 2.06, 2.34), (-0.30, 2.47, 1.98, 2.33), (-0.62, 2.43, 1.95, 2.28), (-0.90, 2.37, 2.03, 2.20),
    (-1.12, 2.31, 2.19, 2.13), (-1.36, 2.25, 2.33, 2.03), (-1.60, 2.20, 2.33, 1.91), (-1.82, 2.12, 2.28, 1.76),
    (-2.02, 1.98, 2.21, 1.56), (-2.18, 1.79, 2.12, 1.30), (-2.31, 1.52, 1.99, 0.88), (-2.41, 1.17, 1.86, 0.22),
    (-2.48, 0.80, 1.72, -0.55), (-2.52, 0.38, 1.58, -1.10), (HEAD_BOTTOM, 0.0, 1.45, -1.45)]

if GIRL:      # a rounder jaw that narrows to a small chin
    JAW = [
        (0.00, 2.48, 2.06, 2.34), (-0.30, 2.48, 2.00, 2.33), (-0.62, 2.46, 1.99, 2.28), (-0.90, 2.41, 2.06, 2.20),
        (-1.12, 2.34, 2.17, 2.12), (-1.36, 2.24, 2.26, 2.00), (-1.60, 2.10, 2.27, 1.85), (-1.82, 1.92, 2.22, 1.66),
        (-2.02, 1.70, 2.13, 1.42), (-2.18, 1.46, 2.02, 1.12), (-2.31, 1.18, 1.88, 0.70), (-2.41, 0.88, 1.74, 0.10),
        (-2.48, 0.58, 1.60, -0.60), (-2.52, 0.28, 1.48, -1.05), (HEAD_BOTTOM, 0.0, 1.38, -1.38)]


def bump(x, z, cx, cz, rx, rz):
    return math.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2))


def fade(v, lo, hi):
    """0 at lo, 1 at hi, smooth between."""
    t = min(max((v - lo) / (hi - lo), 0.0), 1.0)
    return t * t * (3 - 2 * t)


EYE_X, EYE_Z, EYE_W, IRIS_X = 1.40, -0.66, 0.80, 1.17
NOSE_Z, MOUTH_Z, MOUTH_DEPTH = -1.28, -1.55, 0.15
CHEEK_Z, SOCKET = -1.56, (0.93, 0.66)
if GIRL:      # eyes sit higher and stand taller
    EYE_X, EYE_Z, EYE_W, IRIS_X = 1.37, -0.45, 0.76, 1.24
    NOSE_Z, MOUTH_Z = -1.13, -1.42
    CHEEK_Z, SOCKET = -1.36, (0.90, 0.76)

MOUTH_W, MOUTH_DIP, MOUTH_LEAN = FACE.get("line", (0.36, 0.0, 0.0))


def smile(x):
    """Height of a closed mouth at x: a small upturned curve, optionally leaning."""
    return MOUTH_Z - MOUTH_DIP * (1 - min(abs(x) / MOUTH_W, 1.3) ** 2) + MOUTH_LEAN * x / MOUTH_W


MOUTH = []            # outline of an open mouth, as (x, z)
if "open" in FACE:
    for edge in ("top", "bottom"):
        MOUTH += [(x, MOUTH_Z + z) for x, z in curve(FACE["open"][edge], 40)[:-1]]
    MOUTH_MID = (0.0, (max(z for _, z in MOUTH) + min(z for _, z in MOUTH)) / 2)
    if max(x for x, _ in MOUTH) < 0.5:
        MOUTH_DEPTH = 0.0          # small mouths are drawn on the skin, only the big smile is hollow


def mouth_reach(x, z):
    """0 at the middle of an open mouth, 1 on its edge, more outside."""
    dx, dz = x - MOUTH_MID[0], z - MOUTH_MID[1]
    if abs(dx) > 1.0 or abs(dz) > 0.7:
        return 9.0
    for (x0, z0), (x1, z1) in zip(MOUTH, MOUTH[1:] + MOUTH[:1]):
        ax, az, bx, bz = x0 - MOUTH_MID[0], z0 - MOUTH_MID[1], x1 - MOUTH_MID[0], z1 - MOUTH_MID[1]
        det = ax * bz - az * bx
        if abs(det) < 1e-12:
            continue
        i, j = (dx * bz - dz * bx) / det, (ax * dz - az * dx) / det
        if i >= -1e-9 and j >= -1e-9:
            return i + j
    return 9.0


def relief(x, z):
    """Sculpted form of the face: how far the skin stands out from the plain ball."""
    ax = abs(x)
    nose = 0.18 * bump(x, z, 0, NOSE_Z, 0.12, 0.18 if z > NOSE_Z else 0.08)
    cheek = 0.09 * bump(ax, z, 1.40, -1.55, 0.70, 0.45)
    socket = -0.05 * (1 - fade(math.hypot((ax - EYE_X) / SOCKET[0], (z - EYE_Z) / SOCKET[1]), 0.74, 1.06))
    if MOUTH:
        mouth = -MOUTH_DEPTH * (1 - fade(mouth_reach(x, z), 0.80, 1.04))
    else:
        inside = 1 - fade(ax, MOUTH_W * 0.8, MOUTH_W * 1.25)
        mouth = inside * (0.02 * math.exp(-((z - smile(x) + 0.13) / 0.08) ** 2)
                          - 0.018 * math.exp(-((z - smile(x)) / 0.05) ** 2))
    return nose + cheek + socket + mouth


JAW_ROWS = [curve([(row[0], row[k]) for row in JAW], 500) for k in (1, 2, 3)]


def section(z):
    """Outline of the head at one height: half width, middle (front to back), half depth, squareness."""
    if z >= 0:
        k = max(1 - (z / HEAD_TOP) ** 2.45, 0.0) ** (1 / 2.45)
        w, front, back = JAW[0][1] * k, (JAW[0][2] + 0.28 * fade(z, 0.2, 1.8)) * k, JAW[0][3] * k
    else:
        z = max(z, HEAD_BOTTOM)
        w, front, back = [_at(row, z) for row in JAW_ROWS]
    return max(w, 1e-4), (back - front) / 2, max((back + front) / 2, 1e-4), 2.45 + 1.05 * fade(-z, 0.7, 2.0)


def _at(row, z):
    """Read a downward-running (height, value) table."""
    lo, hi = 0, len(row) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if row[mid][0] >= z:
            lo = mid
        else:
            hi = mid
    (z0, v0), (z1, v1) = row[lo], row[hi]
    return v0 + (v1 - v0) * min(max((z - z0) / (z1 - z0 or -1e-9), 0.0), 1.0)


def skull(angle, z, off=0.0):
    """A point on the head at one height. angle 0 = front, positive toward picture right."""
    w, mid, depth, n = section(z)
    if math.cos(angle) < 0:
        n += 1.6 * fade(-z, 1.2, 2.2)          # square corners under the ears
    return Vector(((w + off) * sgnpow(math.sin(angle), 2 / n), mid - (depth + off) * sgnpow(math.cos(angle), 2 / n), z))


def face_y(x, z, off=0.0):
    """Front surface of the face at head-local (x, z), pushed out by off."""
    w, mid, depth, n = section(z)
    y = mid - depth * max(1 - abs(x / w) ** n, 0.0) ** (1 / n)
    return y - relief(x, z) * fade(-y, 0.4, 1.2) - off


def on_face(x, z, off=0.0):
    return Vector((x, face_y(x, z, off), z))


def head_geo():
    rows, seg = 120, 180
    rings = []
    for i in range(1, rows):
        a = math.pi * i / rows - math.pi / 2
        z = math.sin(a) * (HEAD_TOP if a > 0 else -HEAD_BOTTOM)
        ring = []
        for j in range(seg):
            p = skull(2 * math.pi * j / seg, z)
            p.y -= relief(p.x, p.z) * fade(-p.y, 0.4, 1.2)
            ring.append(p)
        rings.append(ring)
    geo = loft(rings)
    paint = []
    for p in geo[0]:
        front = fade(-p.y, 0.2, 1.0)
        x, z = abs(p.x), p.z
        rosy = FACE.get("blush", 0.35) * front * bump(x, z, 1.52, CHEEK_Z, 0.62, 0.34)
        rosy += 0.16 * front * bump(x, z, 0, NOSE_Z - 0.04, 0.13, 0.08)
        shade = -0.30 * fade(-z, 1.95, 2.6) - 0.35 * fade(z, 0.1, 1.1) + 0.30 * front * bump(x, z, 0.9, -1.25, 0.9, 0.7)
        paint.append((shade, -1.0, min(rosy + 0.10 * fade(-z, 2.0, 2.6), 1.0)))
    return (*geo, paint)


make("Head", head_geo(), M["face"], "Head", head, subsurf=0)     # already fine enough


def decal(outline, center, off, rings=8, scale=None):
    """A thin patch that hugs the face. UVs run -1..1 across 'scale'."""
    cx, cz = center
    sx, sz = scale or (1.0, 1.0)
    verts, uvs, faces, n = [on_face(cx, cz, off)], [(0, 0)], [], len(outline)
    for r in range(1, rings + 1):
        k = r / rings
        for x, z in outline:
            px, pz = cx + (x - cx) * k, cz + (z - cz) * k
            verts.append(on_face(px, pz, off * (1 - 0.35 * k ** 6)))
            uvs.append(((px - cx) / sx, (pz - cz) / sz))
    for j in range(n):
        faces.append((0, 1 + j, 1 + (j + 1) % n))
        for r in range(rings - 1):
            a, b = 1 + r * n, 1 + (r + 1) * n
            faces.append((a + j, b + j, b + (j + 1) % n, a + (j + 1) % n))
    return verts, faces, uvs


def oval(cx, cz, rx, rz, n=48):
    return [(cx + rx * math.cos(2 * math.pi * j / n), cz + rz * math.sin(2 * math.pi * j / n))
            for j in range(n)]


def face_stroke(points, widths, off=0.016, thick=0.012, n=28):
    """A tapered line drawn on the face through (x, z) points."""
    path = [on_face(x, z, off) for x, z in curve(points, n)]
    w = scalars(widths, n)
    return sweep(path, (0, -1, 0), [max(v, 0.002) for v in w],
                 [min(thick, max(v, 0.002)) for v in w], n=10)


def strip(lower, upper, off, n=44, across=6):
    """A shaped band on the face between two edges, rounded like a sculpted lid."""
    lo, up = curve(lower, n), curve(upper, n)
    verts, faces, uvs = [], [], []
    for i in range(n):
        for j in range(across + 1):
            v = j / across
            x = lo[i][0] + (up[i][0] - lo[i][0]) * v
            z = lo[i][1] + (up[i][1] - lo[i][1]) * v
            verts.append(on_face(x, z, 0.012 + off * (1 - abs(2 * v - 1) ** 3)))
            uvs.append((i / (n - 1), v))
    for i in range(n - 1):
        for j in range(across):
            a = i * (across + 1) + j
            faces.append((a, a + 1, a + across + 2, a + across + 1))
    return verts, faces, uvs


# Eye outline as (u, height): u = -1 at the inner corner, 1 at the outer corner
UPPER, LOWER = FACE["upper"], FACE["lower"]


def lash_edges():
    """Lower and upper edge of the lash: thin at the nose, thick and turned down outside."""
    (iu, iz), (ou, oz) = UPPER[0], UPPER[-1]
    wu, wz = FACE.get("wing", (0.10, -0.06))
    low = [(iu - 0.06, iz - 0.05)] + [(u, z - 0.03) for u, z in UPPER[1:-1]] + \
          [(ou - 0.03, oz - 0.02), (ou + wu * 0.6, oz + wz - 0.12)]
    grow = [0.03 + 0.12 * fade(k / (len(UPPER) - 2), 0.0, 0.75) for k in range(1, len(UPPER) - 1)]
    top = [(iu - 0.07, iz - 0.03)] + [(u * 1.03, z + g) for (u, z), g in zip(UPPER[1:-1], grow)] + \
          [(ou + 0.09, oz + 0.10 + wz * 0.5), (ou + wu, oz + wz - 0.06)]
    return low, top


def lid(u):
    """Height of the upper lid at u."""
    pts = curve(UPPER, 60)
    for (u0, z0), (u1, z1) in zip(pts, pts[1:]):
        if u0 <= u <= u1:
            return z0 + (z1 - z0) * (u - u0) / max(u1 - u0, 1e-6)
    return pts[0][1] if u < 0 else pts[-1][1]


def ear_geo(side):
    """A round ear: thick rim, a deep hollow set toward the face, a full lobe, rosy inside."""
    prof = curve([(0.03, -0.36), (0.34, -0.33), (0.51, -0.17), (0.56, 0.02), (0.53, 0.13), (0.45, 0.165),
                  (0.37, 0.12), (0.31, 0.02), (0.22, -0.06), (0.12, -0.10), (0.02, -0.11)], 40)
    rings, paint, seg = [], [], 52
    for k, (r, h) in enumerate(prof):
        inside = fade(k / 39, 0.45, 0.85)
        ring = []
        for j in range(seg):
            a = 2 * math.pi * j / seg
            x, z = r * math.cos(a), r * math.sin(a)
            lobe = 1 + 0.10 * fade(-z, 0.15, 0.5) * (1 - inside)
            fold = 0.075 * inside * bump(x * side, z, 0.13, 0.06, 0.09, 0.20)      # the inner ridge
            ring.append((x * lobe - side * 0.07 * inside, -h - fold, z * 1.04 * lobe - 0.02 * inside))
            paint.append((-0.55 * bump(k, 0, 28, 0, 4, 1) + 0.25 * bump(k, 0, 19, 0, 4, 1), -1.0, 0.20 * inside))
        rings.append(ring)
    return (*loft(rings), paint + [paint[0], paint[-1]])


for side, tag in ((-1, "L"), (1, "R")):   # L and R as seen in the picture
    def at(points):
        return [(side * (EYE_X + EYE_W * u), EYE_Z + dz) for u, dz in points]

    white = at(curve(UPPER, 40)[:-1] + curve(LOWER, 40)[:-1])
    make(f"Eye_White_{tag}", decal(white, (side * EYE_X, EYE_Z), 0.012), M["white"], "Head", head)

    irx, irz, drop = FACE["iris"]
    ix, iz = side * IRIS_X, EYE_Z + drop
    shine = FACE.get("shine", 1.0)

    def under_lid(points, gap=0.005):
        return [(x, min(z, EYE_Z + lid((x * side - EYE_X) / EYE_W) - gap)) for x, z in points]

    def spot(dx, dz, r, gap=0.05):
        """A round highlight at a fraction of the iris size, kept below the lid."""
        x, z = under_lid([(ix + dx * irx, iz + dz * irz)], gap + r)[0]
        return oval(x, z, r, r * 1.28, 32), (x, z)

    iris_mid = (ix, min(iz, EYE_Z + lid((IRIS_X - EYE_X) / EYE_W) - 0.15))
    v, f, _ = decal(under_lid(oval(ix, iz, irx, irz, 72)), iris_mid, 0.026, 12)
    make(f"Iris_{tag}", (v, f, [((p.x - ix) / irx, (p.z - iz) / irz) for p in v]), M["iris"], "Head", head)
    make(f"Pupil_{tag}", decal(under_lid(oval(ix, iz + 0.02, irx * 0.36, irz * 0.34), 0.02), iris_mid, 0.034, 5),
         M["pupil"], "Head", head)
    make(f"Eye_Highlight_{tag}", decal(*spot(0.05, 0.42, 0.108 * shine), 0.046, 4), M["glint"], "Head", head)
    make(f"Eye_Glow_{tag}", decal(*spot(0.44, 0.47, 0.045 * shine), 0.044, 4), M["glint_soft"], "Head", head)

    make(f"Lash_{tag}", strip(at(lash_edges()[0]), at(lash_edges()[1]), 0.055), M["line"], "Head", head)
    if GIRL:                                      # three lashes that flick up at the outer corner
        make(f"Lash_Flick_{tag}",
             [face_stroke(at([(u, lid(min(u, 0.99)) + 0.04), (u + 0.10, lid(min(u, 0.99)) + 0.17), (u + reach, lid(min(u, 0.99)) + 0.25)]),
                          [0.045, 0.028, 0.003], 0.05, 0.03, 12) for u, reach in ((0.62, 0.13), (0.82, 0.17), (0.98, 0.18))],
             M["pupil"], "Head", head)
    top = max(z for _, z in UPPER)
    make(f"Eyelid_Fold_{tag}",
         face_stroke(at([(-0.62, top + 0.10), (-0.20, top + 0.20), (0.40, top + 0.17)]), [0.003, 0.014, 0.003]),
         M["crease"], "Head", head)
    bw = FACE.get("brow_width", 1.0)
    if not GIRL:                                  # hers are drawn over the fringe, once there is hair
        make(f"Eyebrow_{tag}", face_stroke(at(FACE["brow"]), [0.030 * bw, 0.052 * bw, 0.006], 0.02, 0.03),
             M["brow"], "Head", head)
    make(f"Blush_Lines_{tag}",
         [face_stroke([(side * 1.56 + dx - 0.045, CHEEK_Z - 0.16), (side * 1.56 + dx + 0.045, CHEEK_Z + 0.06)], [0.004, 0.013, 0.004], n=10)
          for dx in (-0.27, -0.09, 0.09, 0.27)], M["hatch"], "Head", head)
    if FACE.get("tears"):
        make(f"Tears_{tag}",
             [ball(on_face(*q, 0.05), size, 2, 24, 16) for q, size in
              zip(at([(0.62, -0.50), (-0.75, -0.42), (0.74, -0.78)]),
                  ((0.19, 0.08, 0.085), (0.13, 0.07, 0.07), (0.09, 0.07, 0.14)))], M["tear"], "Head", head)
    turn = Matrix.Translation((side * 2.60, -0.04, -1.22)) @ Matrix.Rotation(side * math.radians(46), 4, "Z")
    make(f"Ear_{tag}", moved(ear_geo(side), turn), M["skin"], "Head", head)

# Mouth: a big smile hollowed into the face, a small open mouth drawn on it, or a fine line
if MOUTH and not MOUTH_DEPTH:
    spec = FACE["open"]
    above, below = curve(spec["top"], 40), curve(spec["bottom"], 40)[::-1]      # both left to right

    def mouth_fill(lower, upper, off):
        """Fill between two edges, column by column, so nothing lands outside a curved mouth."""
        verts, faces, uvs, across = [], [], [], 6
        for (x0, z0), (x1, z1) in zip(lower, upper):
            for k in range(across + 1):
                v = k / across
                verts.append(on_face(x0 + (x1 - x0) * v, MOUTH_Z + z0 + (z1 - z0) * v, off))
                uvs.append((0.5, v))
        for c in range(len(lower) - 1):
            for k in range(across):
                a = c * (across + 1) + k
                faces.append((a, a + 1, a + across + 2, a + across + 1))
        return verts, faces, uvs

    make("Mouth", mouth_fill(below, above, 0.018), M["mouth"], "Head", head, subsurf=0)
    make("Mouth_Line", tube([on_face(x, z, 0.018) for x, z in MOUTH], 0.013, closed=True), M["lip"], "Head", head)
    if "tongue" in spec:
        wide = max(x for x, _ in MOUTH)
        lick = [(x0 + (x1 - x0) * 0.5, min(max(spec["tongue"] - 0.10 * (x0 / wide) ** 2, z0), z1 - 0.02))
                for (x0, z0), (x1, z1) in zip(below, above)]
        inside = [k for k in range(3, 37) if lick[k][1] - below[k][1] > 0.01]
        if len(inside) > 2:
            make("Tongue", mouth_fill([below[k] for k in inside], [lick[k] for k in inside], 0.026), M["tongue"], "Head", head, subsurf=0)
    if spec.get("teeth"):
        make("Teeth", mouth_fill([(x, z - 0.075) for x, z in above[4:36]], [(x, z - 0.012) for x, z in above[4:36]], 0.030),
             M["teeth"], "Head", head, subsurf=0)
elif MOUTH:
    spec = FACE["open"]

    def mouth_patch(outline, middle, lift, depth):
        """A bowl resting inside the hollow: skin height at the edge, 'depth' at the middle."""
        verts, faces, uvs = decal(outline, middle, 0.0, 12)
        out = []
        for p in verts:
            reach = mouth_reach(p.x, p.z)
            skin = p.y - MOUTH_DEPTH * (1 - fade(reach, 0.80, 1.04))      # undo the hollow in the head
            out.append(Vector((p.x, skin + depth * (1 - fade(reach, 0.45, 1.0)) - lift, p.z)))
        return out, faces, uvs

    make("Mouth", mouth_patch(MOUTH, MOUTH_MID, 0.014 + 0.09 * (0.15 - MOUTH_DEPTH), MOUTH_DEPTH * 0.55), M["mouth"], "Head", head)
    make("Mouth_Line", tube(mouth_patch(MOUTH, MOUTH_MID, 0.012, 0.0)[0][-len(MOUTH):], 0.018, closed=True), M["lip"], "Head", head)
    if "tongue" in spec:
        low = min(z for _, z in MOUTH)
        tip = MOUTH_Z + spec["tongue"]
        wide = max(x for x, _ in MOUTH)
        shape = [(x * 0.93, min(MOUTH_MID[1] + (z - MOUTH_MID[1]) * 0.95, tip - 0.16 * (x / wide) ** 2)) for x, z in MOUTH]
        make("Tongue", mouth_patch(shape, (0.0, (low + tip) / 2), 0.030, MOUTH_DEPTH * 0.5), M["tongue"], "Head", head)
    if spec.get("teeth"):
        edge = [(x * 0.88, MOUTH_Z + z - 0.025) for x, z in spec["top"]]
        make("Teeth", moved(strip([(x * 0.94, z - 0.075) for x, z in edge], edge, 0.02),
                            Matrix.Translation((0, -MOUTH_DEPTH * 0.72, 0))), M["teeth"], "Head", head)
else:
    make("Mouth_Line",
         face_stroke([(MOUTH_W * k, smile(MOUTH_W * k)) for k in (-1.08, -0.9, -0.5, 0.0, 0.5, 0.9, 1.08)],
                     [0.006, 0.028, 0.022, 0.018, 0.022, 0.028, 0.006], 0.022, 0.02, 44),
         M["lip"], "Head", head)

# --------------------------------------------------------------------------
# Glasses
# --------------------------------------------------------------------------
def glasses():
    """Rounded square frames that curve round the face."""
    LENS_X, LENS_Z, LENS_W, LENS_H = 1.29, -0.655, 0.95, 0.70


    def glass_y(x, z=None):
        """The lenses curve round the face and lean out at the top."""
        return -2.60 + 0.170 * x * x - 0.13 * ((LENS_Z if z is None else z) - LENS_Z)


    def rim(side, k=1.0, n=72):
        pts = []
        for j in range(n):
            a = 2 * math.pi * j / n
            s = sgnpow(math.sin(a), 2 / 4.0)
            x = side * LENS_X + LENS_W * k * (1 - 0.05 * (s < 0) * abs(s)) * sgnpow(math.cos(a), 2 / 4.0)
            z = LENS_Z + LENS_H * k * s
            pts.append(Vector((x, glass_y(x, z), z)))
        return pts


    for side, tag in ((-1, "L"), (1, "R")):
        ring = rim(side)
        frame = sweep(ring, (0, -1, 0), [0.050] * len(ring), [0.060] * len(ring), n=12, closed=True, power=3.0)
        make(f"Glasses_Rim_{tag}", (*frame, [(-0.25 if p.z > LENS_Z + 0.25 else 0.45, -1.0, 0.0) for p in frame[0]]),
             M["frame"], "Glasses", head)
        edge = rim(side, 0.99)
        c = Vector((side * LENS_X, glass_y(LENS_X), LENS_Z))
        lens_v, lens_f = [c], []
        for r in range(1, 7):
            for p in edge:
                q = c.lerp(p, r / 6)
                lens_v.append(Vector((q.x, glass_y(q.x, q.z), q.z)))
        ne = len(edge)
        for j in range(ne):
            lens_f.append((0, 1 + j, 1 + (j + 1) % ne))
            for r in range(5):
                a, b = 1 + r * ne, 1 + (r + 1) * ne
                lens_f.append((a + j, b + j, b + (j + 1) % ne, a + (j + 1) % ne))
        lens = make(f"Glasses_Lens_{tag}", (lens_v, lens_f, [(0, 0)] * len(lens_v)), M["lens"], "Glasses", head)
        lens.visible_shadow = False

        ox = side * (LENS_X + LENS_W)
        arm = curve([(ox - side * 0.02, glass_y(ox) - 0.02, LENS_Z + 0.34), (ox + side * 0.16, glass_y(ox) + 0.05, LENS_Z + 0.34),
                     (side * 2.58, -0.95, LENS_Z + 0.27), (side * 2.60, 0.15, LENS_Z + 0.16)], 30)
        make(f"Glasses_Temple_{tag}", sweep(arm, (side, 0, 0), [0.075] * 30, [0.045] * 30, n=12, power=3.0),
             M["temple"], "Glasses", head)
        make(f"Glasses_Nose_Pad_{tag}", ball((side * 0.31, -2.40, -0.84), (0.05, 0.13, 0.12), 2, 16, 10),
             M["frame"], "Glasses", head)
    make("Glasses_Bridge",
         tube(curve([(-(LENS_X - LENS_W), glass_y(0.2), LENS_Z + 0.36), (0, glass_y(0) - 0.05, LENS_Z + 0.46),
                     (LENS_X - LENS_W, glass_y(0.2), LENS_Z + 0.36)], 16), 0.05), M["temple"], "Glasses", head)


if not GIRL:
    glasses()

# --------------------------------------------------------------------------
# Hair: thick ridged blades, laid over each other like feathers
# --------------------------------------------------------------------------
HAIR_C = Vector((-0.05, 0.42, 0.50))
HAIR_R = Vector((3.34, 3.42, 3.42))
GLINTS = [  # painted highlights in the picture: x, y, half width, half height, lean in degrees
    (258, 200, 44, 15, -38), (311, 222, 16, 23, 25), (283, 210, 7, 15, 35), (352, 249, 10, 19, 28), (400, 264, 11, 20, 8),
    (416, 270, 7, 13, 0), (441, 272, 6, 18, -10), (524, 306, 11, 20, 5), (540, 312, 9, 14, 0), (558, 300, 6, 19, 0),
    (643, 300, 11, 14, 30), (668, 288, 11, 15, 35), (700, 270, 16, 21, -35), (726, 247, 9, 24, -32), (762, 226, 12, 19, -30),
    (771, 206, 7, 11, -30)]
if GIRL:
    HAIR_C, HAIR_R = Vector((0.0, 0.50, 0.62)), Vector((3.55, 3.55, 3.72))
    GLINTS = [
        (446, 326, 11, 30, 10), (470, 306, 7, 20, 6), (500, 330, 15, 34, 4), (528, 312, 7, 18, 0), (570, 330, 13, 36, -3),
        (596, 312, 8, 20, -6), (626, 328, 10, 28, -9), (356, 300, 16, 40, 38), (386, 268, 9, 22, 42), (322, 360, 9, 24, 25),
        (716, 292, 16, 40, -38), (690, 262, 9, 22, -44), (752, 350, 9, 26, -25)]


def hair_normal(p):
    d = p - HAIR_C
    if GIRL and d.z < 0:
        d.z *= 0.1                    # long hair hangs, so it faces outward and not down
    return Vector((d.x / HAIR_R.x ** 2, d.y / HAIR_R.y ** 2, d.z / HAIR_R.z ** 2)).normalized()


def hair_dir(az, el):
    """az 0 = front, 90 = picture right, 180 = back. el 90 = top."""
    a, e = math.radians(az), math.radians(el)
    return Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))


def on_hair(d, off=0.0):
    r = HAIR_R + Vector((off, off, off))
    k = 1 / math.sqrt((d.x / r.x) ** 2 + (d.y / r.y) ** 2 + (d.z / r.z) ** 2)
    return HAIR_C + d * k


def glint_at(p):
    """1 at the centre of a painted highlight, 0 on its edge, below 0 outside."""
    c, s = math.cos(TILT), math.sin(TILT)
    px, py = HEAD_PX[0] + 100 * (p.x * c - p.z * s), HEAD_PX[1] - 100 * (p.x * s + p.z * c)
    best = -1.0
    if p.y < 0.2:
        for gx, gy, rx, ry, lean in GLINTS:
            a = math.radians(lean)
            dx, dy = px - gx, py - gy
            u, v = dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a)
            best = max(best, 1 - math.hypot(u / rx, v / ry))
    return best


def cap_geo():
    """The dark mass of hair under the locks, open at the face."""
    seg, rows, rings = 96, 30, []
    keys = [(0, 43), (14, 36), (42, 14), (68, -4), (86, -13), (104, -22), (130, -16), (180, -14)]
    if GIRL:
        keys = [(0, 40), (18, 34), (30, 23), (38, 5), (46, -7), (60, -15), (92, -20), (180, -20)]
    if HAIR == "pigtails":
        keys = [(0, 48), (20, 42), (34, 30), (46, 14), (58, 2), (75, -4), (180, -4)]
    elif HAIR == "parted":
        keys = [(0, 58), (16, 46), (34, 28), (52, 8), (68, -6), (86, -14), (104, -22), (130, -16), (180, -14)]

    def hem(az):
        az = abs((az + 180) % 360 - 180)
        for (a0, e0), (a1, e1) in zip(keys, keys[1:]):
            if az <= a1:
                t = (az - a0) / (a1 - a0)
                return e0 + (e1 - e0) * t * t * (3 - 2 * t)
        return keys[-1][1]

    for i in range(1, rows + 1):
        t = i / rows
        rings.append([on_hair(hair_dir(360 * j / seg, 90 + (hem(360 * j / seg - 8) - 90) * t),
                              -0.24 - 0.25 * max(0, t - 0.8) / 0.2) for j in range(seg)])
    verts, faces, uvs = loft(rings, cap=False)
    verts.append(on_hair(Vector((0, 0, 1)), -0.24))
    uvs.append((0.5, 0.0))
    faces += [(len(verts) - 1, j, (j + 1) % seg) for j in range(seg)]
    return verts, faces, uvs, [(-0.6 if GIRL else -0.95, -1.0, 0.0)] * len(verts)


make("Hair_Base", cap_geo(), M["hair"], "Hair", head, subsurf=0, solidify=0.12)


def outside(p, gap):
    """Push a point out until it clears the head by gap, so no lock sinks into the skin."""
    w, mid, depth, n = section(max(p.z, -2.38))
    reach = (abs(p.x / (w + gap)) ** n + abs((p.y - mid) / (depth + gap)) ** n) ** (1 / n)
    if 1e-6 < reach < 1:
        p = Vector((p.x / reach, mid + (p.y - mid) / reach, p.z))
    return p


def blade(path, width, thick, ridge=0.1, root=0.4, belly=0.36, roll=0.0, shade=0.0, glow=0.0, deep=0.70, blunt=1.9, tip=0.62, facing=None):
    """One strand: two planes meeting in a ridge, with real side walls, tapering to a point.
    width is a number or a list along the path. glow lightens the upper part. A high 'blunt'
    cuts the end straight; 'tip' is how much the end darkens. A lock that curls away from the
    head needs 'facing', the direction its broad side looks."""
    m = len(path)
    pts = [Vector(p) for p in path]
    left = [-1 + (ridge + 1) * k / 6 for k in range(7)]
    right = [ridge + (1 - ridge) * k / 6 for k in range(1, 7)]
    rings, paint = [], []
    for i, p in enumerate(pts):
        s = i / (m - 1)
        grow = root + (1 - root) * fade(s, 0.0, belly)
        q = max(s - belly, 0) / (1 - belly)
        taper = max(1 - q ** blunt, 0.0) ** 0.9
        w = max((width[i] if isinstance(width, list) else width * grow) * taper, 0.004)
        t = max(thick * grow * taper ** 0.75, 0.004)
        tan = (pts[min(i + 1, m - 1)] - pts[max(i - 1, 0)]).normalized()
        nrm = Vector(facing[i] if isinstance(facing, list) else facing) if facing else hair_normal(p)
        nrm = (nrm - tan * nrm.dot(tan)).normalized()
        if roll:
            nrm = Matrix.Rotation(math.radians(roll), 3, tan) @ nrm
        side = tan.cross(nrm)
        along = -deep * (1 - fade(s, 0.0, 0.32)) - tip * fade(s, 0.55, 1.0) + 0.16 * bump(s, 0, 0.42, 0, 0.2, 1) + shade
        shine = glow * bump(s, 0, 0.36, 0, 0.20, 1)
        ring, tint = [p - side * w * 0.96 - nrm * t * 0.45], [(-0.95, -1.0, 0.0)]
        for u in left + right:
            high = 0.28 + 0.72 * max(1 - abs(u - ridge) / (1 + ridge if u < ridge else 1 - ridge), 0.0) ** 0.74
            ring.append(p + side * (w * u) + nrm * (t * high))
            edge = -0.45 if abs(u) > 0.99 else 0.0
            facet = 0.10 if u < ridge else -0.24
            tint.append((max(min(along + edge + facet + shine, 1.0), -1.0), glint_at(ring[-1]), 0.0))
        ring += [p + side * w * 0.96 - nrm * t * 0.45, p - nrm * t * 0.55]
        tint += [(-0.95, -1.0, 0.0)] * 2
        rings.append(ring)
        paint += tint
    geo = loft(rings)
    return (*geo, paint + [paint[0], paint[-1]])


def lock(name, path, width, thick=0.24, parts=1, split=0.35, seed=0, **kw):
    """A clump of one to four blades that share a root and part toward the tips."""
    m = len(path)
    dice = random.Random(f"{name}{seed}")
    geos = []
    for k in range(parts):
        c = 0.0 if parts == 1 else -1 + 2 * k / (parts - 1)
        reach = 1.0 if parts == 1 else (1.0 - 0.14 * abs(c) - dice.uniform(0.0, 0.10))
        sub = []
        for i, p in enumerate(path):
            s = i / (m - 1)
            tan = (path[min(i + 1, m - 1)] - path[max(i - 1, 0)]).normalized()
            side = tan.cross(hair_normal(p)).normalized()
            wide = width[i] if isinstance(width, list) else width
            open_ = 0.25 + 0.75 * fade(s, 0.0, 0.4)
            sub.append(p + side * (c * wide * (1 - 0.8 / parts) * open_ * (1 + split * s * s - 0.35 * fade(s, 0.6, 1)))
                       - hair_normal(p) * (0.05 * abs(c) + 0.03 * (k % 2)))
        n = max(int(m * reach), 8)
        sub = [Vector(q) for q in curve(sub[:n], m)]
        share = 1.0 if parts == 1 else 1.30 / parts
        w = [v * share for v in width] if isinstance(width, list) else width * share
        geos.append(blade(sub, w, thick * (1.0 if parts == 1 else 0.9), ridge=kw.pop("ridge", None) or dice.uniform(-0.35, 0.35),
                          roll=kw.get("roll", 0.0) + dice.uniform(-5, 5) + 7 * c, shade=kw.get("shade", 0.0) + dice.uniform(-0.05, 0.05),
                          root=kw.get("root", 0.4), belly=kw.get("belly", 0.36), glow=kw.get("glow", 0.0), deep=kw.get("deep", 0.70),
                          blunt=kw.get("blunt", 1.9), tip=kw.get("tip", 0.62), facing=kw.get("facing")))
    return make("Hair_" + name, geos, M["hair"], "Hair", head, subsurf=0, sharp=26)


def front_lock(name, px, width, off=0.05, thick=0.24, flick=0.0, dip=0.22, parts=1, **kw):
    """A lock traced over the picture (root to tip, in pixels), then wrapped onto the hair.
    The girl's locks are given as head-local (x, z) instead."""
    m = 52
    xz = curve(px, m) if GIRL else [headxz(*p) for p in curve(px, m)]
    ys = []
    for i, (x, z) in enumerate(xz):
        s = i / (m - 1)
        o = off - dip * max(0.0, 1 - s / 0.22) ** 2 + flick * s ** 2
        k = 1 - ((x - HAIR_C.x) / (HAIR_R.x + o)) ** 2 - ((z - HAIR_C.z) / (HAIR_R.z + o)) ** 2
        ys.append(HAIR_C.y - (HAIR_R.y + o) * math.sqrt(max(k, 0.0)))
    for _ in range(30):
        ys = [ys[0]] + [(ys[i - 1] + 2 * ys[i] + ys[i + 1]) / 4 for i in range(1, m - 1)] + \
             [(ys[-2] + ys[-1]) / 2]
    path = [Vector((x, y, z)) for (x, z), y in zip(xz, ys)]
    return lock(name, path, width / 200.0, thick, parts, **kw)


def side_lock(name, side, px, width, off=0.05, thick=0.26, flick=0.0, dip=0.15, parts=1, nudge=0.0, **kw):
    """A lock traced over the side picture (root to tip, in pixels), wrapped onto one side of the hair."""
    m, spots = 44, []
    for i, (px_, py_) in enumerate(curve(px, m)):
        s = i / (m - 1)
        o = off - dip * max(0.0, 1 - s / 0.22) ** 2 + flick * s ** 2.5
        y, z = (px_ - 350) / 88 + nudge * s, -1.22 + (650 - py_) / 92
        k = 1 - ((y - HAIR_C.y) / (HAIR_R.y + o)) ** 2 - ((z - HAIR_C.z) / (HAIR_R.z + o)) ** 2
        spots.append([(HAIR_R.x + o) * math.sqrt(max(k, 0.0)), y, z])
    for _ in range(18):
        inner = [(spots[i - 1][0] + 2 * spots[i][0] + spots[i + 1][0]) / 4 for i in range(1, m - 1)]
        for i, x in enumerate(inner):
            spots[i + 1][0] = x
    path = [outside(Vector((HAIR_C.x + side * x, y, z)), 0.10) for x, y, z in spots]
    return lock(name, path, width / 176.0, thick, parts, **kw)


def round_lock(name, start, end, width, off=0.05, thick=0.26, swirl=0.0, flick=0.0, dip=0.15, parts=1, **kw):
    """A lock that runs over the hair volume between two (az, el) directions."""
    a, b = hair_dir(*start), hair_dir(*end)
    path, m = [], 30
    for i in range(m):
        s = i / (m - 1)
        d = a.slerp(b, s)
        d = (d + a.cross(b).normalized() * swirl * math.sin(math.pi * s)).normalized()
        path.append(outside(on_hair(d, off - dip * max(0.0, 1 - s / 0.2) ** 2 + flick * s ** 3), 0.10))
    return lock(name, path, width / 200.0, thick, parts, **kw)


def boy_nape():
    """The short hair of the neck, which every boy's style shares."""
    # Nape: hair that hugs the neck down to the collar, then a row of points over it
    def on_skull(az, z, off=0.0):
        return skull(math.radians(az), z, off)

    def nape_low(az):
        """Where the hair ends at the back: lowest in the middle, rising toward the ears."""
        return -2.30 + 0.72 * (abs(az - 180) / 66) ** 2.2

    def nape_geo():
        rings, seg = [], 60
        for i in range(18):
            row = []
            for j in range(seg):
                az = 114 + 132 * j / (seg - 1)
                z = 0.2 + (nape_low(az) + 0.40 - 0.2) * i / 17
                row.append(on_skull(az, z, 0.05 + 0.66 * (1 - i / 17) ** 1.4 * (1 - (abs(az - 180) / 66) ** 3) - 0.04 * (i == 17)))
            rings.append(row)
        verts = [p for row in rings for p in row]
        faces = [(i * seg + j, i * seg + j + 1, (i + 1) * seg + j + 1, (i + 1) * seg + j) for i in range(17) for j in range(seg - 1)]
        return verts, faces, [(0, 0)] * len(verts), [(-0.75, -1.0, 0.0)] * len(verts)

    make("Hair_Nape_Base", nape_geo(), M["hair"], "Hair", head, subsurf=0, solidify=0.05)
    dice = random.Random(SEED)
    for row, count, first, start, out, rise, width, off, shade in (
            ("Nape", 10, 120, -0.55, 0.62, 0.0, 0.36, 0.12, -0.20), ("Neck", 9, 124, 0.15, 1.00, 0.42, 0.42, 0.28, -0.12),
            ("Neck_Top", 8, 128, 0.75, 1.12, 0.98, 0.48, 0.56, -0.05)):
        for i in range(count):      # each row starts out at the hair and slopes in toward the neck
            az = first + (360 - 2 * first) * i / (count - 1)
            low = nape_low(az) + rise + dice.uniform(-0.08, 0.08)
            top = on_skull(az, start, out)
            tuck = on_hair((top - HAIR_C).normalized(), -0.22)
            top = min(top, tuck, key=lambda q: (q - HAIR_C).length)          # roots stay under the hair above
            path = curve([top, on_skull(az, start + (low - start) * 0.55, off + (out - off) * 0.42),
                          on_skull(180 + (az - 180) * 0.95, low, off)], 30)
            lock(f"{row}_{i + 1:02d}", [Vector(q) for q in path], width, 0.24, root=0.8, belly=0.5, shade=shade)


def boy_hair():
    """Short layered hair that sweeps away from a side parting."""
    # Under layer: the fringe that hangs over the forehead, left to right in the picture
    FRINGE = [  # name, points, width, blades
        ("01", [(262, 330), (222, 420), (212, 510), (232, 574)], 58, 1), ("02", [(290, 330), (250, 440), (256, 530), (300, 594)], 70, 2),
        ("03", [(318, 310), (280, 420), (284, 505), (322, 566)], 52, 1), ("04", [(335, 300), (302, 400), (304, 470), (337, 506)], 42, 1),
        ("05", [(356, 290), (334, 390), (342, 455), (371, 492)], 46, 1), ("06", [(400, 280), (398, 380), (412, 446), (450, 488)], 44, 1),
        ("07", [(440, 280), (438, 390), (464, 462), (530, 512)], 92, 2), ("08", [(500, 270), (504, 380), (538, 446), (604, 482)], 92, 2),
        ("09", [(526, 250), (536, 360), (562, 412), (617, 453)], 46, 1), ("10", [(650, 250), (662, 340), (682, 405), (716, 454)], 38, 1),
        ("11", [(680, 270), (704, 370), (728, 430), (772, 470)], 84, 2), ("12", [(730, 290), (762, 400), (774, 490), (750, 582)], 62, 1),
        ("13", [(760, 280), (806, 390), (812, 470), (790, 536)], 60, 1)]
    for name, px, width, parts in FRINGE:
        front_lock("Fringe_" + name, px, width * 1.22, off=-0.02, thick=0.26, flick=-0.12, shade=-0.10, parts=parts, split=0.5, belly=0.24)

    # Over layer: the big sweeps and curls either side of the parting
    FRONT = [  # name, points, width, offset, flick, thickness, blades, options
        ("Hook_Left", [(372, 200), (290, 290), (252, 380), (290, 456)], 84, 0.08, 0.0, 0.24, 1, {}),
        ("Bang_Left", [(600, 176), (452, 200), (368, 310), (360, 430)], 84, 0.04, -0.04, 0.22, 2, dict(split=0.1)),
        ("Leaf_Left", [(592, 112), (450, 118), (322, 206), (180, 332)], 136, 0.34, 0.06, 0.34, 1, dict(ridge=-0.25, glow=0.30, belly=0.45)),
        ("Bang_Fill", [(606, 176), (520, 204), (446, 300), (436, 410)], 112, 0.02, -0.04, 0.22, 2, dict(split=0.05)),
        ("Bang_Mid", [(612, 184), (506, 214), (480, 330), (552, 436)], 118, 0.08, 0.0, 0.24, 2, dict(split=0.1)),
        ("Bang_Part", [(618, 188), (548, 222), (540, 326), (634, 421)], 74, 0.17, 0.0, 0.28, 1, dict(ridge=0.2)),
        ("Curl_Outer", [(612, 154), (476, 112), (398, 214), (428, 330), (532, 369)], 74, 0.30, 0.04, 0.26, 1, dict(ridge=-0.3)),
        ("Curl_Inner", [(618, 168), (516, 142), (446, 222), (466, 316), (550, 350)], 78, 0.27, 0.04, 0.26, 1, dict(ridge=-0.1)),
        ("Bang_Right_A", [(628, 206), (644, 292), (672, 384), (714, 454)], 44, 0.12, 0.0, 0.24, 1, {}),
        ("Bang_Right_B", [(634, 196), (690, 292), (730, 400), (788, 448)], 78, 0.06, 0.02, 0.24, 2, dict(split=0.1)),
        ("Sweep_Right_Low", [(640, 200), (720, 300), (770, 398), (834, 444)], 80, 0.10, 0.08, 0.24, 2, dict(split=0.1)),
        ("Curl_Right_Low", [(628, 212), (650, 280), (700, 344), (776, 380)], 60, 0.20, 0.06, 0.26, 1, {}),
        ("Curl_Right", [(630, 192), (704, 204), (750, 300), (820, 366)], 96, 0.30, 0.08, 0.32, 1, dict(ridge=0.15)),
        ("Flick_Left", [(470, 88), (370, 92), (286, 142), (204, 160)], 52, 0.36, 0.20, 0.20, 1, dict(glow=0.55)),
        ("Flick_Right", [(664, 146), (742, 126), (802, 150), (842, 204)], 36, 0.34, 0.20, 0.16, 1, dict(glow=0.6)),
    ]
    for name, px, width, off, flick, thick, parts, more in FRONT:
        front_lock(name, px, width, off, thick * 1.12, flick, dip=0.34, parts=parts, **{"root": 0.24, **more})

    # The loose curl on top: a thick band that loops up and back down
    hoop = [headxz(*p) for p in curve([(556, 74), (480, 34), (402, 40), (369, 98)], 34)]
    lock("Loose_Curl", [Vector((x, -0.55 - 0.30 * math.sin(math.pi * i / 33), z)) for i, (x, z) in enumerate(hoop)],
         0.17, 0.17, root=0.8, belly=0.5, glow=0.3)

    # The loaf behind the parting: broad bands that roll up and tuck in at the crown
    for name, start, end, width, off, more in (
            ("Crown_Right", (44, 50), (138, 52), 165, 0.26, dict(swirl=-0.12, ridge=0.2)),
            ("Crown_Left", (-24, 60), (-128, 48), 170, 0.28, dict(swirl=0.12, ridge=-0.2)),
            ("Crown_Mid", (24, 49), (168, 52), 160, 0.30, dict(ridge=-0.25))):
        round_lock(name, start, end, width, off, thick=0.38, flick=-0.25, dip=0.42, root=0.72, belly=0.5, glow=0.50, deep=0.15, **more)

    boy_nape()

    # Sides: traced from the side picture, lowest layer first
    SIDES = [  # name, points, width, offset, flick, thickness, blades, options
        ("Under_A", [(408, 520), (432, 640), (374, 750)], 58, -0.16, -0.10, 0.22, 1, dict(shade=-0.24)),
        ("Under_B", [(452, 540), (472, 655), (412, 756)], 56, -0.14, -0.10, 0.22, 1, dict(shade=-0.24)),
        ("Under_C", [(500, 560), (512, 670), (446, 756)], 56, -0.12, -0.06, 0.22, 1, dict(shade=-0.22)),
        ("Under_D", [(548, 570), (552, 670), (490, 744)], 56, -0.10, 0.00, 0.22, 1, dict(shade=-0.20)),
        ("Under_E", [(600, 550), (596, 660), (536, 722)], 54, -0.06, 0.06, 0.22, 1, dict(shade=-0.18)),
        ("Burn_A", [(246, 440), (276, 560), (262, 640)], 50, -0.14, -0.14, 0.20, 1, dict(shade=-0.16)),
        ("Burn_B", [(284, 450), (312, 540), (296, 622)], 54, -0.12, -0.14, 0.20, 1, dict(shade=-0.14)),
        ("Burn_C", [(326, 440), (356, 530), (340, 606)], 56, -0.10, -0.02, 0.20, 1, dict(shade=-0.12)),
        ("Burn_D", [(370, 440), (400, 540), (392, 640)], 56, -0.08, 0.02, 0.22, 1, dict(shade=-0.12)),
        ("Mid_A", [(196, 262), (226, 390), (246, 530)], 70, 0.06, 0.02, 0.26, 1, dict(ridge=0.2)),
        ("Mid_B", [(240, 330), (284, 460), (328, 566)], 66, 0.06, 0.04, 0.26, 1, {}),
        ("Mid_C", [(318, 360), (384, 470), (382, 588)], 76, 0.05, 0.08, 0.28, 1, {}),
        ("Mid_D", [(384, 370), (452, 500), (446, 606)], 74, 0.04, 0.10, 0.28, 1, {}),
        ("Mid_E", [(440, 360), (530, 495), (472, 614)], 90, 0.05, 0.12, 0.30, 1, dict(ridge=0.25)),
        ("Mid_F", [(510, 370), (590, 520), (524, 640)], 84, 0.04, 0.14, 0.30, 1, {}),
        ("Mid_G", [(560, 390), (634, 540), (598, 674)], 80, 0.04, 0.16, 0.30, 1, {}),
        ("Over_A", [(214, 262), (288, 400), (400, 524)], 84, 0.17, 0.10, 0.28, 1, dict(ridge=-0.2)),
        ("Over_C", [(292, 238), (402, 380), (500, 522)], 104, 0.18, 0.22, 0.36, 1, dict(glow=0.12, ridge=0.2)),
        ("Over_E", [(430, 250), (546, 400), (634, 548)], 96, 0.18, 0.30, 0.36, 1, dict(glow=0.12)),
        ("Over_F", [(500, 250), (630, 390), (690, 560)], 92, 0.16, 0.30, 0.36, 1, dict(glow=0.10)),
        ("Over_B", [(238, 238), (306, 356), (398, 420)], 80, 0.30, 0.12, 0.28, 1, dict(glow=0.18, ridge=-0.15)),
        ("Over_D", [(330, 220), (440, 316), (522, 438)], 100, 0.30, 0.24, 0.36, 1, dict(glow=0.28, ridge=0.15)),
        ("Top_A", [(392, 190), (548, 256), (654, 412)], 110, 0.30, 0.36, 0.38, 1, dict(glow=0.34)),
        ("Top_B", [(404, 172), (606, 232), (690, 394)], 100, 0.26, 0.36, 0.38, 1, dict(glow=0.34)),
        ("Wisp_A", [(362, 214), (424, 284), (504, 310)], 26, 0.46, 0.16, 0.12, 1, dict(glow=0.4, root=0.7)),
    ]
    for side, tag in ((-1, "L"), (1, "R")):
        dice = random.Random(SEED + side)
        for name, px, width, off, flick, thick, parts, more in SIDES:
            side_lock(f"{name}_{tag}", side, [(x + dice.uniform(-7, 7), y + dice.uniform(-7, 7)) for x, y in px],
                      width * dice.uniform(0.94, 1.06), off, thick, flick, parts=parts, **more)

    # Middle of the back: three rows, each lying over the one below
    dice = random.Random(SEED)
    for row, count, first, start_el, end_el, uneven, width, off, flick, thick, parts, glow, shade in (
            ("Low", 6, 138, 16, -37, 4, 118, -0.04, 0.06, 0.28, 2, 0.0, -0.10),
            ("Mid", 4, 146, 54, -13, 6, 134, 0.08, 0.22, 0.32, 2, 0.10, 0.0),
            ("Top", 3, 154, 84, 12, 8, 168, 0.20, 0.38, 0.40, 1, 0.36, 0.05)):
        for i in range(count):
            az = first + (360 - 2 * first) * i / (count - 1)
            side = 1 if az < 180 else -1
            round_lock(f"Back_{row}_{i + 1:02d}", (180 + (az - 180) * (0.86 if row != "Top" else 0.7), start_el),
                       (az + dice.uniform(-3, 3), end_el + (uneven if i % 2 else -uneven) * dice.uniform(0.6, 1.0)),
                       width, off + (0.05 if i % 2 else 0.0), thick, swirl=side * dice.uniform(0.03, 0.10), flick=flick,
                       parts=parts, split=0.12, glow=glow, shade=shade)


def glints_on(spots):
    """Painted highlights at (az, el, half width, half height, lean) on the hair, as GLINTS wants them."""
    return [(*picture(*on_hair(hair_dir(az, el), 0.2).xz), rx, ry, lean) for az, el, rx, ry, lean in spots]


def combed_lock(name, stops, width, off=0.05, thick=0.28, dip=0.20, parts=1, m=44, **kw):
    """A lock combed over the hair through (az, el, lift) stops from root to tip."""
    way = [(*hair_dir(az, el), lift) for az, el, lift in stops]
    path = []
    for i, (x, y, z, lift) in enumerate(curve(way, m)):
        s = i / (m - 1)
        path.append(outside(on_hair(Vector((x, y, z)).normalized(), off + lift - dip * max(0.0, 1 - s / 0.2) ** 2), 0.10))
    return lock(name, path, width / 200.0, thick, parts, **kw)


def traced_lock(name, points, width, thick=0.28, parts=1, m=44, **kw):
    """A lock along a smooth curve through points in space, root to tip."""
    return lock(name, [outside(Vector(p), 0.06) if i > m // 8 else Vector(p) for i, p in enumerate(curve(points, m))], width / 200.0, thick, parts, **kw)


def scalp(az, z, off=0.0):
    return skull(math.radians(az), z, off)


def over(az, el, lift=0.0):
    return on_hair(hair_dir(az, el), lift)


def parted_hair():
    """A centre parting: broad ridged locks that fall to both sides like curtains, and stop at the ears."""
    GLINTS[:] = glints_on([(side * az, el, rx, ry, -side * lean) for side in (-1, 1) for az, el, rx, ry, lean in (
        (17, 48, 7, 17, 46), (27, 46, 12, 26, 42), (38, 42, 7, 18, 36), (50, 38, 14, 28, 30), (62, 33, 8, 18, 22))])
    boy_nape()
    LOCKS = [  # name, stops from root to tip, width, offset, thickness, options. Lowest layer first
        ("Under_A", [(34, 40, 0), (48, 10, 0), (54, -12, 0.0), (52, -27, 0.04)], 78, -0.10, 0.22, dict(shade=-0.22)),
        ("Under_B", [(56, 40, 0), (70, 12, 0), (76, -6, 0.02), (75, -20, 0.08)], 84, -0.10, 0.22, dict(shade=-0.24)),
        ("Under_C", [(78, 40, 0), (92, 12, 0), (99, -8, 0.02), (98, -20, 0.02)], 84, -0.10, 0.22, dict(shade=-0.24)),
        ("Under_D", [(92, 40, 0), (102, 10, 0), (108, -14, -0.10), (112, -33, -0.20)], 96, -0.10, 0.24, dict(shade=-0.24)),
        ("Under_G", [(104, 40, 0), (117, 10, 0), (124, -14, 0.0), (124, -36, -0.10)], 92, -0.08, 0.24, dict(shade=-0.22)),
        ("Under_E", [(124, 40, 0), (136, 10, 0), (142, -18, 0.0), (141, -38, -0.04)], 92, -0.06, 0.24, dict(shade=-0.20)),
        ("Under_F", [(150, 40, 0), (160, 10, 0), (163, -18, 0.0), (162, -40, -0.06)], 92, -0.06, 0.24, dict(shade=-0.20)),
        ("Back_A", [(120, 84, 0), (148, 58, 0.10), (164, 20, 0.12), (166, -12, 0.10), (165, -28, 0.16)], 150, 0.10, 0.34, dict(ridge=0.15, glow=0.16)),
        ("Back_B", [(100, 82, 0), (128, 56, 0.10), (142, 20, 0.12), (145, -10, 0.12), (143, -27, 0.20)], 146, 0.13, 0.34, dict(ridge=-0.1, glow=0.18)),
        ("Side_A", [(80, 80, 0), (108, 54, 0.10), (121, 22, 0.12), (125, -6, 0.12), (123, -22, 0.22)], 142, 0.10, 0.34, dict(ridge=0.2, glow=0.18)),
        ("Side_B", [(56, 77, 0), (87, 54, 0.12), (102, 24, 0.12), (105, -2, 0.12), (103, -16, 0.24)], 138, 0.14, 0.34, dict(ridge=-0.15, glow=0.20)),
        ("Side_C", [(34, 74, 0), (66, 53, 0.12), (83, 26, 0.12), (87, 0, 0.12), (86, -14, 0.24)], 132, 0.11, 0.34, dict(ridge=0.1, glow=0.20)),
        ("Curtain_C", [(18, 70, 0), (46, 52, 0.14), (65, 27, 0.14), (71, 0, 0.12), (70, -20, 0.20)], 124, 0.15, 0.34, dict(ridge=-0.2, glow=0.22)),
        ("Curtain_B", [(9, 64, 0), (30, 50, 0.16), (49, 26, 0.16), (56, -2, 0.12), (56, -25, 0.16)], 108, 0.12, 0.32, dict(ridge=0.15, glow=0.22)),
        ("Curtain_A", [(4, 58, 0), (17, 47, 0.18), (34, 25, 0.18), (43, -2, 0.12), (45, -24, 0.10)], 84, 0.17, 0.30, dict(ridge=-0.1, glow=0.20)),
        ("Strand_A", [(5, 57, 0), (12, 44, 0.20), (24, 21, 0.20), (32, -1, 0.14), (36, -16, 0.10)], 34, 0.14, 0.18, dict(root=0.6)),
        ("Strand_B", [(26, 60, 0), (50, 42, 0.16), (63, 14, 0.18), (65, -10, 0.24), (62, -24, 0.34)], 30, 0.28, 0.16, dict(root=0.6, glow=0.2)),
    ]
    for side, tag in ((-1, "L"), (1, "R")):
        dice = random.Random(SEED + 10 * side)
        for name, stops, width, off, thick, more in LOCKS:
            more = dict(more)
            if side < 0 and "ridge" in more:
                more["ridge"] *= -1                          # the two sides mirror each other, a few degrees apart
            shift = dice.uniform(-2.5, 2.5)
            stops = [(side * (az + shift * min(i, 1)), el + (dice.uniform(-2.5, 2.5) if i == len(stops) - 1 else 0), lift)
                     for i, (az, el, lift) in enumerate(stops)]
            combed_lock(f"{name}_{tag}", stops, width * dice.uniform(0.96, 1.05), off, thick, **{"root": 0.30, "belly": 0.42, "deep": 0.5, **more})
        # Against the forehead: these start on the scalp, so the parting has no bare edge
        traced_lock(f"Hairline_A_{tag}", [over(side * 3, 66, -0.55), over(side * 12, 43, -0.50), over(side * 27, 20, -0.34), over(side * 38, -4, -0.22), over(side * 42, -18, -0.16)],
                    84, 0.20, root=0.16, belly=0.5, shade=-0.10, deep=0.3)
        traced_lock(f"Hairline_B_{tag}", [over(side * 2, 70, -0.30), over(side * 10, 53, -0.24), over(side * 26, 38, -0.12), over(side * 42, 12, -0.10), over(side * 50, -14, -0.06)],
                    96, 0.22, root=0.16, belly=0.5, shade=-0.05, deep=0.3)
    combed_lock("Back_Mid", [(180, 86, 0), (180, 58, 0.10), (181, 20, 0.12), (180, -12, 0.10), (181, -31, 0.14)], 150, 0.16, 0.34, root=0.4, belly=0.42, glow=0.18, ridge=0.1)
    combed_lock("Back_Low", [(180, 40, 0), (180, 10, 0), (180, -18, 0.0), (180, -41, -0.06)], 96, -0.05, 0.24, shade=-0.20)
    combed_lock("Stray", [(-8, 66, 0), (6, 56, 0.24), (22, 40, 0.34), (38, 18, 0.34), (44, 0, 0.30)], 24, 0.20, 0.14, root=0.7, glow=0.25)


def fluffy_hair():
    """Big soft clumps from the crown, one of them between the eyes, with a curled tuft and flicks at the sides."""
    GLINTS[:] = glints_on([(az, el, rx, ry, lean) for az, el, rx, ry, lean in (
        (-52, 40, 8, 20, 30), (-37, 44, 14, 30, 22), (-22, 43, 8, 20, 12), (-3, 46, 15, 32, 2), (12, 44, 8, 20, -6), (30, 45, 14, 30, -18), (45, 41, 8, 20, -26), (60, 36, 10, 22, -34))])
    boy_nape()
    dice = random.Random(SEED)
    UNDER = [  # az, height of the tip, width, lift of the tip. They fill the gaps between the clumps
        (-48, -12, 92, -0.08), (-28, -4, 88, -0.10), (-9, -5, 84, -0.12), (12, -5, 84, -0.12), (31, -4, 88, -0.10), (51, -12, 92, -0.08),
        (-72, -17, 90, 0.0), (74, -17, 90, 0.0), (-90, -14, 88, 0.02), (91, -14, 88, 0.02), (-108, -33, 98, -0.18), (109, -33, 98, -0.18),
        (-124, -37, 94, -0.10), (125, -37, 94, -0.10), (-143, -40, 98, -0.06), (143, -40, 98, -0.06), (-162, -41, 98, -0.06), (162, -41, 98, -0.06), (180, -42, 98, -0.06)]
    for i, (az, low, width, lift) in enumerate(UNDER):
        combed_lock(f"Under_{i + 1:02d}", [(az * 0.94, 42, 0), (az, 14, 0), (az, low * 0.45, lift * 0.5), (az * 1.01, low, lift)], width, -0.12, 0.24, shade=-0.22, root=0.4)
    CLUMPS = [  # az at the fringe, sideways lean of the tip, height of the tip, width, offset, lift of the tip
        (180, 6, -29, 168, 0.10, 0.26), (-154, -4, -25, 160, 0.13, 0.30), (153, 5, -26, 160, 0.13, 0.30), (-128, -5, -20, 154, 0.10, 0.34), (127, 5, -21, 154, 0.10, 0.34),
        (-103, 4, -9, 146, 0.14, 0.34), (102, -4, -9, 146, 0.14, 0.34), (-80, 6, -13, 140, 0.11, 0.24), (80, -6, -13, 140, 0.11, 0.24),
        (-59, -5, -23, 132, 0.15, 0.14), (60, 5, -23, 132, 0.15, 0.14), (-19, -7, -8, 128, 0.12, -0.04), (22, 8, -8, 130, 0.12, -0.04),
        (-39, -8, -14, 134, 0.18, 0.04), (42, 9, -14, 134, 0.18, 0.04), (1, 4, -21, 122, 0.20, -0.10)]
    for i, (az, lean, low, width, off, lift) in enumerate(CLUMPS):
        front = max(0.0, 1 - abs(az) / 90)
        twist = dice.uniform(3, 7)                           # the hair leaves the crown in a gentle swirl
        combed_lock(f"Clump_{i + 1:02d}", [(az * 0.55 + 75 * (az == 180), 88, 0.02), (az * 0.86 - twist + 22 * (az == 180), 60, 0.14), (az - 0.4 * lean, 30, 0.20), (az - 0.3 * lean, 6 - 5 * front, 0.12), (az + lean, low, lift)],
                    width * dice.uniform(0.97, 1.04), off, 0.38, dip=0.10, root=0.34, belly=0.46, deep=0.45, glow=0.22, ridge=dice.choice((-0.2, 0.2)), tip=0.5, blunt=2.3)
    for az in (-162, 164):                                   # over the roots at the back of the crown
        combed_lock(f"Crown_{'L' if az < 0 else 'R'}", [(az * 0.8, 84, 0.0), (az, 60, 0.20), (az, 34, 0.24), (az * 1.01, 10, 0.18)], 92, 0.16, 0.30, root=0.5, belly=0.4, deep=0.4, glow=0.2)
    # Curled ends, seen from the front as crescents: a tuft on the crown and flicks beside the ears
    CURLS = [  # name, points from root to tip, width, thickness, direction of the broad side
        ("Tuft", [(-1.05, 0.10, 3.05), (-1.95, 0.05, 3.42), (-2.62, 0.05, 3.52), (-3.02, 0.05, 3.86), (-3.02, 0.05, 4.22)], 122, 0.56, (0.3, -1, 0.3)),
        ("Flick_L", [(-3.02, -0.10, 1.70), (-3.40, -0.15, 0.62), (-3.58, -0.18, -0.10), (-3.98, -0.18, -0.46), (-4.42, -0.18, -0.30)], 94, 0.54, (-0.45, -1, 0)),
        ("Flick_R", [(2.95, -0.05, 1.50), (3.30, -0.10, 0.44), (3.46, -0.12, -0.24), (3.80, -0.12, -0.54), (4.18, -0.12, -0.40)], 86, 0.50, (0.45, -1, 0)),
        ("Neck_Flick_L", [(-2.45, 1.45, -0.20), (-2.66, 1.35, -1.20), (-2.86, 1.25, -1.72), (-3.18, 1.15, -1.94), (-3.52, 1.10, -1.80)], 80, 0.50, (-0.3, -1, 0)),
        ("Neck_Flick_R", [(2.40, 1.45, -0.20), (2.60, 1.35, -1.16), (2.78, 1.25, -1.66), (3.08, 1.15, -1.88), (3.40, 1.10, -1.76)], 76, 0.48, (0.3, -1, 0))]
    for i, (name, points, width, thick, facing) in enumerate(CURLS):
        traced_lock(name, points, width, thick, facing=facing, root=0.9, belly=0.3, blunt=1.5, glow=0.25, deep=0.45, tip=0.35, ridge=(-1) ** i * 0.2)


# The girl's long hair falls down this outline, fuller toward the ends: height, half width, half depth
DRAPE = [(0.62, 3.55, 3.55), (-0.6, 3.54, 3.53), (-1.8, 3.56, 3.52), (-3.0, 3.70, 3.62), (-4.2, 3.80, 3.70), (-5.2, 3.74, 3.62),
         (-6.4, 3.55, 3.40)]
if HAIR == "bob":          # turns in at the jaw
    DRAPE = [(0.62, 3.55, 3.55), (-0.3, 3.60, 3.57), (-1.0, 3.60, 3.54), (-1.7, 3.46, 3.38), (-2.2, 3.22, 3.10), (-2.7, 2.86, 2.70), (-3.2, 2.40, 2.20)]
DRAPE_ROWS = [curve([(row[0], row[k]) for row in DRAPE], 300) for k in (1, 2)]


def drape(az, z, off=0.0):
    """A point on the outline of long hair: over the crown, then down, even though the head leans."""
    a, lean = math.radians(az), min(z - HAIR_C.z, 0.0) * (math.tan(TILT) if HAIR == "curly" else 0.0)
    if z > HAIR_C.z:
        k = math.sqrt(max(1 - ((z - HAIR_C.z) / (HAIR_R.z + off)) ** 2, 0.0))
        rx, ry = (HAIR_R.x + off) * k, (HAIR_R.y + off) * k
    else:
        rx, ry = [_at(row, z) + off for row in DRAPE_ROWS]
    return Vector((HAIR_C.x + rx * math.sin(a) + lean, HAIR_C.y - ry * math.cos(a), z))


CURL_LENGTH = 2.45     # from one crest of a wave to the next
WAVY = 1.0 if HAIR == "curly" else 0.0


def swing(u, z, phase):
    """How strongly hair waves at height z (0 at the crown) and where in the wave it is."""
    drop = HAIR_C.z - z
    return WAVY * fade(drop, 0.7, 3.0), 2 * math.pi * drop / CURL_LENGTH + phase(u)


def strand(u, s, off, hem, phase, top=None):
    """A point on hair combed from the parting, smooth on the crown and wavy below. u runs round the
    head: -1 and 1 are the front edges, 0 is the middle of the back. s runs from root to tip.
    Neighbours wave together, so they never cross. With 'top' the strand only hangs, from that height."""
    def hang(az, z):
        size, turn = swing(u, z, phase)
        return drape(math.degrees(side * az + 0.36 * size * math.sin(turn) / HAIR_R.x), z, off + 0.26 * size * math.cos(turn))

    q, side = abs(u), -1 if u < 0 else 1
    az = math.radians(180 - 118 * q)
    if top is not None:
        return hang(az, top + (hem - top) * s)
    y = 1.30 - 3.35 * min(q, 1.0) ** 0.85                     # where it leaves the parting
    root = Vector((0.03 * min(q * 8, 1.0) / HAIR_R.x, (y - HAIR_C.y) / HAIR_R.y, 0))
    root.z = math.sqrt(1 - root.length_squared)
    end = Vector((math.sin(az), -math.cos(az), 0))
    angle = math.acos(max(min(root.dot(end), 1.0), -1.0))
    over = angle * 3.6                                        # length over the crown, then the fall
    d = s * (over + HAIR_C.z - hem)
    if d < over:
        a = angle * d / over
        way = (root * math.sin(angle - a) + end * math.sin(a)) / math.sin(angle)
        p = HAIR_C + Vector(((HAIR_R.x + off) * way.x, (HAIR_R.y + off) * way.y, (HAIR_R.z + off) * way.z))
    else:
        tan = (end * math.cos(angle) - root) / math.sin(angle)
        slant = (tan.x * math.cos(az) + tan.y * math.sin(az)) / max(-tan.z, 0.2)
        drop = d - over
        az += slant * 1.1 * (1 - math.exp(-drop / 1.1)) / HAIR_R.x     # the sideways sweep dies out
        return hang(az, HAIR_C.z - drop)
    return Vector((HAIR_C.x + side * (p.x - HAIR_C.x), p.y, p.z))


def at_curve(points, s):
    """One point of a smooth curve through the given points."""
    t = min(max(s, 0.0), 0.9999) * (len(points) - 1)
    k = int(t)
    t -= k
    ext = [tuple(2 * a - b for a, b in zip(points[0], points[1])), *points, tuple(2 * a - b for a, b in zip(points[-1], points[-2]))]
    return [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
            for a, b, c, d in zip(*ext[k:k + 4])]


def combs(dice):
    """The tools that comb long hair: one lock, how neighbours wave, and a row of locks."""
    def comb(name, u0, u1, place, long, off=0.0, thick=0.13, shade=0.0, shine=0.0, rooted=True, blunt=False, phase=None, curl=(0, 0), point=1.4):
        """One flat, smooth lock that fills the strands u0 to u1 and shares its edges with its neighbours.
        place(u, s, off) is the point s of the way down strand u; long is how long the lock is.
        'curl' bends the tip outward and sideways; the last 'point' of the length tapers."""
        m, n, rings, paint = 72, 14, [], []
        streak = [dice.uniform(-0.08, 0.08) for _ in range(n + 1)]
        for i in range(m):
            s = 1 - (1 - i / (m - 1)) ** 1.5                                  # more points toward the tip, for a round end
            left = (1 - s) * long                                             # what is left to the tip
            wide = 1 - 0.22 * (1 - min(left / 0.22, 1.0)) ** 2 if blunt else (0.40 + 0.60 * min(left / max(point, 0.01), 1.0) ** 0.9) * math.sqrt(min(left / max(0.42 * (point / 1.4), 0.001), 1.0) + 0.004)
            body = 0.35 + 0.65 * fade(s, 0.0, 0.22) if rooted else 1.0
            body *= 0.8 if blunt else (1 + 1.1 * fade(s, 0.35, 0.75)) * (0.15 + 0.85 * math.sqrt(min(left / 0.5, 1.0)))
            bend = max(0.0, 1 - left / 1.9) ** 2

            def at(c, high):
                p = place((u0 + u1) / 2 + (u1 - u0) / 2 * c * wide, s, off + high - tuck)
                if bend and any(curl):
                    out = Vector((p.x - HAIR_C.x, p.y - HAIR_C.y, 0)).normalized()
                    p += out * (curl[0] * bend) + Vector((-out.y, out.x, 0)) * (curl[1] * bend) + Vector((0, 0, 0.6 * abs(curl[0]) * bend ** 1.5))
                return p

            tuck = 0.16 * max(0.0, 1 - s / 0.05) ** 2 if rooted else 0.0
            ring, tint = [], []
            for j in range(n + 1):
                c = -1 + 2 * j / n
                p = at(c, thick * body * (1 - abs(c) ** 2.4))
                ring.append(p)
                halo = shine * math.exp(-((p.z - 2.55 - 0.16 * math.cos(3 * math.pi * c)) / 0.34) ** 2)
                along = -0.55 * (1 - fade(s, 0.0, 0.16)) - (0.12 if blunt else 0.30) * fade(s, 0.60, 1.0) + 0.10 * (1 - c * c)
                if phase:                                                     # crests catch the light, hollows are dark
                    size, turn = swing((u0 + u1) / 2, p.z, phase)
                    along += 0.34 * size * math.cos(turn)
                tint.append((max(min(along + streak[j] + halo + shade - (0.38 if abs(c) > 0.99 else 0.0), 1.0), -1.0),
                             glint_at(p) if blunt else -1.0, 0.0))
            for c in (0.97, 0.0, -0.97):                                      # the underside
                ring.append(at(c, -0.12))
                tint.append((-0.95, -1.0, 0.0))
            rings.append(ring)
            paint += tint
        geo = loft(rings)
        return make("Hair_" + name, (*geo, paint + [paint[0], paint[-1]]), M["hair"], "Hair", head, subsurf=0, sharp=40)

    def out_of_step(edges):
        """Each lock between these edges waves a little out of step with the next."""
        spots = [((a + b) / 2, dice.uniform(-1.0, 1.0)) for a, b in zip(edges, edges[1:])]

        def phase(u):
            if u <= spots[0][0]:
                return spots[0][1]
            for (a, x), (b, y) in zip(spots, spots[1:]):
                if u <= b:
                    return x + (y - x) * fade(u, a, b)
            return spots[-1][1]
        return phase

    def row(name, edges, hem, wild, phase, top=None, bend=None, **kw):
        """Side by side locks between the given edges; 'hem' is the height of the tips at the front and at the back."""
        for i, (a, b) in enumerate(zip(edges, edges[1:])):
            level = 3.2 * math.sin(math.radians(118 * (a + b) / 2)) * math.tan(TILT)       # keeps the hem level too
            end = hem[1] + (hem[0] - hem[1]) * ((a + b) / 2) ** 2 - level + dice.uniform(-wild, wild)
            curl = (dice.uniform(0.40, 0.65) * (1 if i % 3 else -0.8), dice.uniform(0.10, 0.30) * (-1) ** i)
            comb(f"{name}_{i + 1:02d}", a, b, lambda u, s, off: strand(u, s, off, end, phase, top), 4.4 - end if top is None else top - end,
                 rooted=top is None, phase=phase, curl=bend or curl, **kw)

    return comb, out_of_step, row


def under_curtain(top, hem, off):
    """A plain curtain under everything, so no gap ever shows through."""
    rings, seg = [], 72
    for i in range(30):
        z = top + (hem - top) * i / 29
        rings.append([drape(112 + 136 * j / (seg - 1), z, off) for j in range(seg)])
    faces = [(i * seg + j, i * seg + j + 1, (i + 1) * seg + j + 1, (i + 1) * seg + j) for i in range(29) for j in range(seg - 1)]
    verts = [p for ring in rings for p in ring]
    make("Hair_Curtain", (verts, faces, [(0, 0)] * len(verts), [(-0.85, -1.0, 0.0)] * len(verts)), M["hair"], "Hair", head,
         subsurf=0, solidify=0.10)


def brows_on_hair():
    """Eyebrows are drawn over the fringe, like in the picture."""
    fringe = [ob for ob in COL["Hair"].objects if "Fringe" in ob.name or "Cheek" in ob.name]
    verts, faces = [], []
    for ob in fringe:
        base = len(verts)
        verts += [v.co.copy() for v in ob.data.vertices]
        faces += [[base + i for i in p.vertices] for p in ob.data.polygons]
    tree = BVHTree.FromPolygons(verts, faces)
    bw = FACE["brow_width"]
    for side, tag in ((-1, "L"), (1, "R")):
        path = []
        for x, z in curve([(side * (EYE_X + EYE_W * u), EYE_Z + dz) for u, dz in FACE["brow"]], 28):
            hit = tree.ray_cast(Vector((x, -9, z)), Vector((0, 1, 0)))[0]
            path.append([x, min(face_y(x, z), hit.y if hit else 9.0), z])
        deep = [p[1] for p in path]              # bridge the narrow gaps between locks, but lie flat past the last one
        near = [min(deep[max(i - 4, 0):i + 5]) for i in range(28)]
        near = [max(near[max(i - 4, 0):i + 5] + deep[:1] * (i < 4) + deep[-1:] * (i > 23)) for i in range(28)]
        for i in range(28):
            path[i][1] = near[i]
        for _ in range(12):
            ys = [p[1] for p in path]
            for i in range(28):
                blend = (ys[max(i - 1, 0)] + 2 * ys[i] + ys[min(i + 1, 27)]) / 4
                path[i][1] = min(max(blend, near[i] - 0.05), near[i])
        width = scalars([0.034 * bw, 0.062 * bw, 0.008], 28)
        make(f"Eyebrow_{tag}", sweep([(x, y - 0.045, z) for x, y, z in path], (0, -1, 0), width, [min(0.03, w) for w in width], n=10),
             M["brow"], "Head", head)


def girl_hair():
    """Long fluffy hair with soft curls, a centre parting, a straight fringe and a bow."""
    dice = random.Random(SEED)
    comb, out_of_step, row = combs(dice)
    under_curtain(1.9, -4.4, -0.42)

    # Inside, behind the neck: seen from the front between the face and the outer locks
    edges = [-0.66 + 1.32 * i / 11 for i in range(12)]
    row("Inner", edges, (-5.00, -5.30), 0.20, out_of_step(edges), off=-1.05, shade=-0.32, top=-0.4)
    # On top: broad locks from the parting to the waist, smooth above and curly below. Under them
    # a row that fills the notches between the tips; both wave together, so it never pokes through
    half = [0.075, 0.21, 0.33, 0.47, 0.585, 0.72, 0.86, 1.0]
    edges = [-v for v in reversed(half)] + half
    phase = out_of_step(edges)
    row("Long", edges, (-5.40, -5.85), 0.18, phase, shine=0.85)
    row("Under", [-1.06, -0.93, -0.80, -0.66, -0.52, -0.38, -0.23, -0.08, 0.08, 0.23, 0.38, 0.52, 0.66, 0.80, 0.93, 1.06], (-5.60, -6.10), 0.12, phase,
        off=-0.20, shade=-0.22)

    for side, tag in ((-1, "L"), (1, "R")):
        # Temples: short locks that close the side of the head above the ear
        for i, (a, b, end) in enumerate(((1.02, 1.12, -1.05), (1.11, 1.22, -0.75), (1.21, 1.31, -0.45))):
            comb(f"Temple_{i + 1}_{tag}", side * a, side * b, lambda u, s, off: strand(u, s, off, end, lambda _: 0.0), 4.4 - end, off=-0.14, thick=0.11, shade=-0.12)

    # Beside the eyes: a pointed lock that curls in over the cheek
        front_lock(f"Cheek_A_{tag}", [(side * x, z) for x, z in ((0.10, 3.36), (1.25, 2.70), (2.08, 1.30), (2.44, 0.05), (2.36, -0.80), (2.56, -1.62))],
                   62, 0.04, 0.22, -0.10, dip=0.30, root=0.04, belly=0.55, deep=0.45, tip=0.45, glow=0.10)
        front_lock(f"Cheek_B_{tag}", [(side * x, z) for x, z in ((0.10, 3.36), (1.05, 2.58), (1.80, 1.35), (2.10, 0.35), (2.06, -0.22))],
                   48, 0.00, 0.22, -0.14, dip=0.30, root=0.04, belly=0.55, deep=0.45, tip=0.45)

        # Outer fringe: three pointed pieces that lean away from the middle
        for name, points, width in (("Fringe_Side_A", ((0.10, 3.36), (0.86, 2.40), (1.40, 1.30), (1.72, 0.42)), 50),
                                    ("Fringe_Side_B", ((0.08, 3.36), (0.66, 2.35), (1.08, 1.30), (1.34, 0.46)), 46)):
            front_lock(f"{name}_{tag}", [(side * x, z) for x, z in points], width, -0.02, 0.22, -0.10, dip=0.24, root=0.10, belly=0.62,
                       deep=0.40, tip=0.30, split=0.1)

    # Middle fringe: smooth and cut straight just above the eyes
    def fringe_strand(u, s, off):
        x, z = at_curve(((0.05 * u, 3.38), (0.52 * u, 2.45), (0.86 * u, 1.40), (u, 0.40 + 0.06 * abs(u))), s)
        k = 1 - ((x - HAIR_C.x) / (HAIR_R.x + off)) ** 2 - ((z - HAIR_C.z) / (HAIR_R.z + off)) ** 2
        return Vector((x, HAIR_C.y - (HAIR_R.y + off - 0.05 * s * s) * math.sqrt(max(k, 0.0)), z))

    edges = [-1.18, -0.86, -0.44, -0.10, 0.34, 0.76, 1.18]
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        comb(f"Fringe_{i + 1:02d}", a, b, fringe_strand, 3.4, off=0.03, thick=0.10, shade=0.04, blunt=True)

    brows_on_hair()
    bow()


def bob_hair():
    """A short smooth bob: a straight full fringe, and ends that turn in at the jaw."""
    dice = random.Random(SEED + 3)
    comb, out_of_step, row = combs(dice)
    under_curtain(1.9, -1.9, -0.36)
    half = [0.075, 0.21, 0.34, 0.47, 0.60, 0.73, 0.87, 1.0]
    edges = [-v for v in reversed(half)] + half
    phase = out_of_step(edges)
    inside = [-0.96 + 1.92 * i / 13 for i in range(14)]
    row("Inner", inside, (-2.20, -2.05), 0.06, phase, off=-0.62, shade=-0.34, top=0.2, bend=(0, 0), point=0.6)
    row("Long", edges, (-2.62, -2.36), 0.05, phase, shine=0.85, thick=0.15, bend=(-0.20, 0.03), point=0.7)
    row("Under", [-1.06, -0.93, -0.80, -0.66, -0.52, -0.38, -0.23, -0.08, 0.08, 0.23, 0.38, 0.52, 0.66, 0.80, 0.93, 1.06], (-2.62, -2.38), 0.04, phase,
        off=-0.18, shade=-0.20, bend=(-0.16, 0.0), point=0.6)
    for side, tag in ((-1, "L"), (1, "R")):
        # In front of the ears: the lock that frames the face, and the one behind it
        for i, (a, b, end, off) in enumerate(((0.96, 1.10, -2.50, -0.04), (1.08, 1.20, -2.30, -0.10), (1.18, 1.31, -0.55, -0.12))):
            comb(f"Temple_{i + 1}_{tag}", side * a, side * b, lambda u, s, o: strand(u, s, o, end, phase), 4.4 - end, off=off, thick=0.13,
                 shade=-0.05 * i, shine=0.6, curl=(-0.10, 0.0), point=0.8)
        front_lock(f"Cheek_A_{tag}", [(side * x, z) for x, z in ((0.10, 3.36), (1.22, 2.62), (2.00, 1.40), (2.38, 0.35), (2.50, -0.62))],
                   66, 0.07, 0.24, -0.08, dip=0.30, root=0.04, belly=0.55, deep=0.45, tip=0.30, glow=0.10)

    def fringe_strand(u, s, off):
        x, z = at_curve(((0.05 * u, 3.38), (0.50 * u, 2.45), (0.84 * u, 1.40), (u, 0.20 + 0.05 * u * u)), s)
        k = 1 - ((x - HAIR_C.x) / (HAIR_R.x + off)) ** 2 - ((z - HAIR_C.z) / (HAIR_R.z + off)) ** 2
        return Vector((x, HAIR_C.y - (HAIR_R.y + off - 0.10 * s * s) * math.sqrt(max(k, 0.0)), z))

    # Fringe: one full row, cut straight, over a darker one that fills the gaps between the tips
    low = [-1.80, -1.08, -0.40, 0.32, 1.06, 1.80]
    for i, (a, b) in enumerate(zip(low, low[1:])):
        comb(f"Fringe_Under_{i + 1:02d}", a, b, lambda u, s, o: fringe_strand(u, 0.35 + s * 0.63, o), 2.2, off=-0.17, thick=0.09, shade=-0.20, point=0.5)
    edges = [-2.12, -1.44, -0.74, -0.06, 0.68, 1.42, 2.12]
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        reach = 1.0 - (0.03 if i % 3 == 1 else 0.0)
        comb(f"Fringe_{i + 1:02d}", a, b, lambda u, s, o: fringe_strand(u, s * reach, o), 3.4, off=0.03, thick=0.08, shade=0.03, shine=0.5, point=0.50)
    brows_on_hair()


TAIL = [(3.05, 1.45, 0.42), (3.62, 1.42, 0.56), (4.10, 1.36, 0.10), (4.30, 1.28, -0.68), (4.24, 1.22, -1.45), (4.26, 1.16, -2.10)]     # the middle of a pigtail


def pigtail_hair():
    """Hair combed smoothly from a parting to two pigtails, tied with ribbons, and a fringe swept to one side."""
    GLINTS[:] = [(*picture(x, z), rx, ry, lean) for x, z, rx, ry, lean in (
        (-1.34, 1.70, 9, 24, 44), (-0.80, 1.62, 11, 28, 36), (-0.18, 1.60, 11, 28, 26), (0.44, 1.60, 9, 24, 12), (1.60, 1.70, 10, 26, -28))]
    dice = random.Random(SEED + 5)
    comb, _, _ = combs(dice)

    def snug(d, off):
        """The hair volume, but close to the scalp behind and under the ears, where it is pulled tight."""
        p = on_hair(d, off)
        if p.z < 0.6:
            q = skull(math.atan2(p.x - HAIR_C.x, HAIR_C.y - p.y), max(p.z, -2.3), 0.34 + off)
            p = p.lerp(Vector((q.x, q.y, p.z)), fade(-p.z, -0.6, 1.4))
        return p

    rings, seg = [], 80                                   # the dark layer under everything
    for i in range(24):
        el = 8 - 53 * i / 23
        near = 66 + 56 * fade(-el, 2, 20)                  # the edge goes round behind the ear
        rings.append([snug(hair_dir(near + (360 - 2 * near) * j / (seg - 1), el), -0.14) for j in range(seg)])
    faces = [(i * seg + j, i * seg + j + 1, (i + 1) * seg + j + 1, (i + 1) * seg + j) for i in range(23) for j in range(seg - 1)]
    verts = [p for ring in rings for p in ring]
    make("Hair_Under_Base", (verts, faces, [(0, 0)] * len(verts), [(-0.80, -1.0, 0.0)] * len(verts)), M["hair"], "Hair", head, subsurf=0, solidify=0.08)

    for side, tag in ((-1, "L"), (1, "R")):
        knot = (Vector((side * TAIL[0][0], TAIL[0][1], TAIL[0][2])) - HAIR_C)
        knot = Vector((knot.x / HAIR_R.x, knot.y / HAIR_R.y, knot.z / HAIR_R.z)).normalized()

        def combed(u, s, off):
            """Strand u leaves the parting between the forehead (0) and the nape (1), and ends at the ribbon."""
            a = math.radians(52 + (173 if u > 0 else 55) * u)
            root = Vector((0.16 * (1 - fade(u, 0.0, 0.35)) + side * 0.004, -math.cos(a), math.sin(a))).normalized()
            fan = (u - 0.48) * 0.34
            end = (knot + Vector((0, -math.cos(a), math.sin(a))) * 0.10 + Vector((0, 0.5 * fan, -0.4 * fan))).normalized()
            low = max(0.0, 1 - (u + 0.36) / 0.72) * 1.45 * math.sin(math.pi * s ** 0.85)      # the front ones dip over the temple
            way = root.slerp(end, s ** 0.92 * 0.985) + Vector((side * 0.10, -0.42, -0.52)) * low
            return snug(way.normalized(), off - 0.10 * s ** 6)

        edges = [-0.36, -0.18, -0.04, 0.10, 0.20, 0.31, 0.42, 0.53, 0.64, 0.75, 0.87, 1.0]
        for i, (a, b) in enumerate(zip(edges, edges[1:])):
            comb(f"Comb_{i + 1:02d}_{tag}", a, b, combed, 9.0, off=0.05 + 0.03 * (i % 2), thick=0.15, shade=0.02, shine=0.75, point=0.0)

        # The pigtail: blades round a full middle, each one with its broad side outward
        n = 40
        middle = [Vector((side * x, y, z)) for x, y, z in curve(TAIL, n)]
        lines, out1, out2 = [], [], []
        for i in range(n):
            tan = (middle[min(i + 1, n - 1)] - middle[max(i - 1, 0)]).normalized()
            e1 = (Vector((0, -1, 0)) + tan * tan.y).normalized()
            out1.append(e1)
            out2.append(tan.cross(e1) * side)
        full = scalars([0.18, 0.50, 0.76, 0.80, 0.66, 0.36], n)
        taper = lambda i: 1 - 0.95 * fade(i / (n - 1), 0.62, 0.90)
        core = sweep(middle, out1, [r * 0.86 * taper(i) for i, r in enumerate(full)], [r * 0.80 * taper(i) for i, r in enumerate(full)], n=20)
        make(f"Hair_Tail_Core_{tag}", (*core, [(-0.60, -1.0, 0.0)] * len(core[0])), M["hair"], "Hair", head, subsurf=0, sharp=40)
        count = 8
        for k in range(count):
            turn = 2 * math.pi * (k + 0.5) / count
            reach = 1.0 - (0.0, 0.07, 0.03, 0.09)[k % 4]
            path, face = [], []
            for i in range(n):
                s = i / (n - 1) * reach
                j = min(int(s * (n - 1)), n - 2)
                f = s * (n - 1) - j
                way = lambda rows: rows[j].lerp(rows[j + 1], f)
                r = (full[j] + (full[j + 1] - full[j]) * f) * 0.80
                radial = (way(out1) * math.cos(turn) + way(out2) * math.sin(turn)).normalized()
                flip = 0.42 * fade(s / reach, 0.72, 1.0) ** 1.5                 # the tips flick out
                path.append(way(middle) + radial * (r + flip * 0.7) + Vector((side * flip * 0.5, 0, 0)))
                face.append(radial)
            lock(f"Tail_{k + 1:02d}_{tag}", path, 0.60, 0.22, facing=face, root=0.36, belly=0.45, blunt=1.6, deep=0.55, tip=0.35, glow=0.30, shade=0.06, ridge=(-1) ** k * 0.2)

    # Fringe: swept from a parting on one side, lowest layer first
    FRINGE = [  # name, points from root to tip as head-local (x, z), width, offset, options
        ("Under_1", ((0.60, 3.30), (-0.55, 2.50), (-1.60, 1.40), (-2.12, 0.55), (-2.36, 0.02)), 110, -0.14, dict(shade=-0.24)),
        ("Under_2", ((0.60, 3.30), (0.05, 2.40), (-0.70, 1.40), (-1.05, 0.80), (-1.30, 0.50)), 120, -0.14, dict(shade=-0.24)),
        ("Under_3", ((0.64, 3.30), (0.60, 2.40), (0.35, 1.40), (0.12, 0.80), (0.00, 0.52)), 120, -0.14, dict(shade=-0.24)),
        ("Under_4", ((0.70, 3.30), (1.00, 2.40), (1.25, 1.40), (1.28, 0.85), (1.22, 0.52)), 110, -0.14, dict(shade=-0.24)),
        ("Under_5", ((0.70, 3.30), (1.45, 2.40), (2.00, 1.40), (2.28, 0.60), (2.40, 0.02)), 104, -0.14, dict(shade=-0.24)),
        ("R3", ((0.76, 3.28), (1.62, 2.52), (2.26, 1.40), (2.50, 0.35), (2.46, -0.52)), 92, -0.02, {}),
        ("L5", ((0.50, 3.32), (-0.75, 2.66), (-1.92, 1.50), (-2.42, 0.40), (-2.44, -0.52)), 96, -0.02, {}),
        ("R1", ((0.72, 3.28), (0.98, 2.35), (1.12, 1.45), (1.00, 0.80), (0.74, 0.36)), 92, 0.02, {}),
        ("R2", ((0.74, 3.28), (1.30, 2.45), (1.75, 1.45), (1.92, 0.72), (1.86, 0.20)), 96, 0.05, dict(glow=0.2)),
        ("L1", ((0.68, 3.28), (0.66, 2.35), (0.42, 1.42), (0.06, 0.78), (-0.26, 0.40)), 96, 0.06, dict(glow=0.2)),
        ("L4", ((0.52, 3.32), (-0.42, 2.62), (-1.42, 1.58), (-1.98, 0.68), (-2.20, 0.04)), 104, 0.05, dict(glow=0.2)),
        ("L2", ((0.64, 3.30), (0.32, 2.42), (-0.20, 1.50), (-0.72, 0.82), (-1.10, 0.40)), 106, 0.10, dict(glow=0.24)),
        ("L3", ((0.58, 3.30), (-0.05, 2.52), (-0.82, 1.56), (-1.40, 0.78), (-1.76, 0.24)), 108, 0.13, dict(glow=0.24)),
    ]
    for i, (name, points, width, off, more) in enumerate(FRINGE):
        front_lock(f"Fringe_{name}", points, width, off, 0.26, -0.12, dip=0.26, **{"root": 0.22, "belly": 0.50, "deep": 0.45, "tip": 0.32, "ridge": (-1) ** i * 0.2, **more})
    for side, tag in ((-1, "L"), (1, "R")):               # a wisp in front of each ear
        front_lock(f"Cheek_{tag}", [(side * x, z) for x, z in ((2.20, 1.30), (2.50, 0.40), (2.52, -0.50), (2.34, -1.25), (2.48, -1.78))], 40, -0.04, 0.18, -0.10,
                   root=0.5, belly=0.4, deep=0.4, tip=0.4)
    brows_on_hair()

    for side, tag in ((-1, "L"), (1, "R")):
        spot = Vector((side * 3.42, 1.42, 0.52))
        make(f"Bow_Band_{tag}", moved(sweep([(0.30 * math.cos(a), 0.30 * math.sin(a), 0) for a in [2 * math.pi * k / 28 for k in range(28)]], (0, 0, 1), [0.13] * 28, [0.15] * 28,
                                            n=12, closed=True), Matrix.Translation(spot) @ Vector((side, 0, 0.18)).to_track_quat("Z", "Y").to_matrix().to_4x4()), M["ribbon"], "Bow", head)
        out = Vector((side * 0.50, -1.0, 0.25)).normalized()
        across = Vector((side * 0.25, 0.1, 1)).cross(out).normalized()
        frame = Matrix.Translation(spot + out * 0.66 + Vector((side * 0.22, 0, 0.12))) @ Matrix((across, out.cross(across), out)).transposed().to_4x4() @ Matrix.Scale(0.74, 4)
        ribbon(f"Bow_{tag}_", frame, out, False)


def hair_tree():
    """All the hair so far, to lay things on."""
    verts, faces = [], []
    for ob in COL["Hair"].objects:
        base = len(verts)
        verts += [v.co.copy() for v in ob.data.vertices]
        faces += [[base + i for i in p.vertices] for p in ob.data.polygons]
    return BVHTree.FromPolygons(verts, faces)


def bow():
    """A ribbon tied at the side."""
    spot = drape(60, 1.95, 0.0)
    out = hair_normal(spot)
    spot = hair_tree().ray_cast(spot + out * 4, -out)[0] + out * 0.10
    across = Vector((0, 0, 1)).cross(out).normalized()
    up = out.cross(across)
    frame = Matrix.Translation(spot) @ Matrix((across, up, out)).transposed().to_4x4() @ Matrix.Rotation(math.radians(-8), 4, "Z")
    ribbon("Bow_", frame, out)


def ribbon(name, frame, out, resting=True):
    """Two full loops, a knot and two tails with a notch, which lie on the hair or hang free."""
    tree = hair_tree()
    for side, tag in ((-1, "L"), (1, "R")):
        rings, paint, seg = [], [], 40
        for i in range(26):
            s = i / 25
            high = 0.13 + 0.36 * fade(s, 0.0, 0.62) - 0.03 * fade(s, 0.7, 1.0)
            deep = (0.10 + 0.17 * fade(s, 0.0, 0.5)) * math.sqrt(max(1 - max(0.0, (s - 0.62) / 0.38) ** 2, 0.0)) + 0.02
            high *= math.sqrt(max(1 - max(0.0, (s - 0.80) / 0.20) ** 2, 0.0)) * 0.55 + 0.45
            ring = []
            for j in range(seg):
                a = 2 * math.pi * j / seg
                pleat = 0.05 * (1 - fade(s, 0.1, 0.75)) * math.cos(7 * a)
                ring.append(Vector((side * (0.08 + 0.92 * s), 0.16 * s + (high + pleat) * sgnpow(math.sin(a), 0.85),
                                    0.05 + 0.05 * s + (deep + pleat) * sgnpow(math.cos(a), 0.85))))
                paint.append((0.45 * bump(s, math.sin(a), 0.62, 0.5, 0.25, 0.35) - 0.8 * (1 - fade(s, 0.0, 0.35)) - 0.35 * fade(-math.sin(a), 0.2, 1.0), -1.0, 0.0))
            rings.append(ring)
        make(f"{name}Loop_{tag}", moved((*loft(rings), paint + [(0, -1.0, 0)] * 2), frame), M["ribbon"], "Bow", head, subsurf=0)

        verts, faces, uvs, paint, across_n, along = [], [], [], [], 10, 22
        for i in range(along):
            s = i / (along - 1)
            for j in range(across_n + 1):
                v = -1 + 2 * j / across_n
                notch = 0.20 * (1 - abs(v)) * fade(s, 0.55, 1.0)
                fold = 0.06 * math.sin(5 * v + 6 * s)
                verts.append(Vector((side * (0.10 + 0.40 * s) + v * (0.10 + 0.20 * s), -0.06 - (1.42 if side > 0 else 1.22) * s + notch,
                                     -0.02 + fold * fade(s, 0.0, 0.4) - 0.10 * s)))
                uvs.append((s, v))
                paint.append((0.35 * math.cos(5 * v + 6 * s) - 0.7 * (1 - fade(s, 0.0, 0.3)), -1.0, 0.0))
        for i in range(along - 1):
            for j in range(across_n):
                a = i * (across_n + 1) + j
                faces.append((a, a + 1, a + across_n + 2, a + across_n + 1))
        tail = [frame @ v for v in verts]
        for i in range(1, along if resting else 0):       # every row rests on the hair under it
            row = tail[i * (across_n + 1):(i + 1) * (across_n + 1)]
            hits = [tree.ray_cast(p + out * 3, -out)[0] for p in row]
            rise = max([0.0] + [(h - p).dot(out) + 0.05 for h, p in zip(hits, row) if h])
            tail[i * (across_n + 1):(i + 1) * (across_n + 1)] = [p + out * rise for p in row]
        make(f"{name}Tail_{tag}", (tail, faces, uvs, paint), M["ribbon"], "Bow", head, subsurf=1, solidify=0.05)
    make(f"{name}Knot", moved(ball((0, 0.02, 0.12), (0.17, 0.21, 0.19), 2.6, 28, 18), frame), M["ribbon"], "Bow", head)


{"messy": boy_hair, "parted": parted_hair, "fluffy": fluffy_hair, "curly": girl_hair, "bob": bob_hair, "pigtails": pigtail_hair}[HAIR]()

# --------------------------------------------------------------------------
# Shirt
# --------------------------------------------------------------------------
def creased(q, z, folds):
    """Cloth folds. Each is a ridge from one point to another, soft above and undercut below:
    (q0, z0, q1, z1, width, height). Returns how far the cloth stands out, and its shade."""
    high = shade = 0.0
    for q0, z0, q1, z1, wide, amp in folds:
        dq, dz = q1 - q0, z1 - z0
        size = math.hypot(dq, dz)
        t = ((q - q0) * dq + (z - z0) * dz) / size ** 2
        if not -0.15 < t < 1.15:
            continue
        d = (-(q - q0) * dz + (z - z0) * dq) / size * (1 if dq >= 0 else -1)
        ends = fade(t, -0.12, 0.25) * (1 - fade(t, 0.70, 1.12))
        if d >= 0:
            k = max(0.0, 1 - d / wide) ** 1.3 * ends
            high += amp * k
            shade += 0.55 * k
        else:
            high += amp * fade(d, -0.55 * wide, 0.0) * ends
            shade -= 1.0 * math.sin(math.pi * min(-d / (0.95 * wide), 1.0)) * ends
    return high, shade


SHIRT_FOLDS = [
    (-1.80, 4.45, -0.60, 5.35, 0.42, 0.080), (-1.10, 4.35, -0.30, 4.85, 0.30, 0.060), (1.75, 4.45, 0.65, 5.25, 0.42, 0.080),
    (1.10, 4.35, 0.35, 4.80, 0.30, 0.060), (-1.75, 6.35, -0.90, 5.55, 0.34, 0.050), (1.75, 6.30, 0.95, 5.45, 0.34, 0.050),
    (-3.95, 4.50, -3.00, 5.15, 0.38, 0.065), (3.90, 4.45, 2.95, 5.00, 0.36, 0.065), (-2.70, 4.38, -2.10, 5.00, 0.34, 0.060),
    (2.75, 4.38, 2.15, 5.05, 0.34, 0.060), (-3.6, 6.3, -2.5, 5.9, 0.34, 0.045), (3.5, 6.1, 2.4, 6.4, 0.34, 0.045)]
TORSO = [  # z, half width, half depth
    (4.28, 1.30, 0.98), (4.40, 1.45, 1.10), (4.62, 1.49, 1.13), (5.0, 1.42, 1.08), (5.6, 1.34, 1.02),
    (6.2, 1.31, 0.98), (6.7, 1.24, 0.92), (7.05, 1.06, 0.82), (7.3, 0.82, 0.70), (7.5, 0.55, 0.55)]
TORSO_N = 2.3
HEM, OVERHANG = 4.28, 4.60       # where the shirt ends, and where it hangs over the waistband
if GIRL:                         # tucked in higher, for the skirt
    HEM, OVERHANG = 4.72, 5.02
    TORSO = [(4.72, 1.06, 0.84), (4.84, 1.20, 0.94), (5.05, 1.25, 0.98), (5.4, 1.22, 0.96), (5.9, 1.20, 0.94),
             (6.3, 1.20, 0.92), (6.7, 1.15, 0.88), (7.05, 1.02, 0.80), (7.3, 0.82, 0.70), (7.5, 0.55, 0.55)]
    SHIRT_FOLDS = [
        (-1.50, 4.88, -0.55, 5.55, 0.34, 0.060), (-0.95, 4.85, -0.35, 5.25, 0.26, 0.050), (1.50, 4.88, 0.60, 5.50, 0.34, 0.060),
        (0.95, 4.85, 0.40, 5.20, 0.26, 0.050), (-1.70, 6.40, -0.90, 5.75, 0.30, 0.045), (1.70, 6.35, 0.95, 5.70, 0.30, 0.045),
        (-3.6, 5.0, -2.8, 5.55, 0.32, 0.050), (3.5, 4.95, 2.7, 5.50, 0.32, 0.050)]


def torso_at(z):
    if z <= TORSO[0][0]:
        return TORSO[0][1:]
    for (z0, a0, b0), (z1, a1, b1) in zip(TORSO, TORSO[1:]):
        if z <= z1:
            t = (z - z0) / (z1 - z0)
            return a0 + (a1 - a0) * t, b0 + (b1 - b0) * t
    return TORSO[-1][1:]


def on_torso(x, z, off=0.0):
    a, b = torso_at(z)
    k = max(1 - abs(x / a) ** TORSO_N, 0.0)
    return Vector((x, -b * k ** (1 / TORSO_N) - off, z))


def torso_geo():
    rings, paint, seg = [], [], 140
    for i in range(90):
        z = HEM + (7.5 - HEM) * i / 89
        a, b = torso_at(z)
        ring = []
        for j in range(seg):
            phi = -math.pi + 2 * math.pi * j / seg          # 0 at the front
            fold, shade = creased(phi * 1.3, z, SHIRT_FOLDS)
            fold *= fade(abs(phi), 0.15, 0.5)                # flat under the tie
            fold += (0.075 + 0.12 * fade(abs(phi), 1.4, 2.8)) * bump(z, 0, OVERHANG, 0, 0.34 if not GIRL else 0.22, 1)      # hangs over the belt
            ring.append(Vector(((a + fold) * sgnpow(math.sin(phi), 2 / TORSO_N), -(b + fold) * sgnpow(math.cos(phi), 2 / TORSO_N), z)))
            sides = 0.45 * bump(abs(phi), z, 1.45, 5.9, 0.35, 0.8)
            paint.append((max(min(0.8 * shade * fade(abs(phi), 0.15, 0.5) - sides, 1.0), -1.0), -1.0, 0.0))
        rings.append(ring)
    return (*loft(rings), paint + [(0.0, -1.0, 0.0)] * 2)


make("Shirt_Body", torso_geo(), M["shirt"], "Outfit", root, subsurf=0)

for side, tag in ((-1, "L"), (1, "R")):
    # Sleeve: flares to an open cuff
    if GIRL:
        axis = curve([(side * 0.68, 0, 6.94), (side * 1.13, 0, 6.48), (side * 1.48, -0.02, 6.03), (side * 1.78, -0.03, 5.62)], 18)
    else:
        axis = curve([(side * 0.72, 0, 6.93), (side * 1.22, 0, 6.42), (side * 1.60, -0.02, 5.90), (side * 1.93, -0.03, 5.40)], 18)
    wid = scalars([0.44, 0.60, 0.64, 0.70], 18)
    dep = scalars([0.50, 0.66, 0.68, 0.72], 18)
    if GIRL:
        wid, dep = [0.92 * w for w in wid], [0.92 * d for d in dep]
    inner_axis = [axis[-1], axis[-2], axis[-4], axis[-6]]
    path = axis + inner_axis
    wid += [0.62, 0.58, 0.52, 0.42]
    dep += [0.64, 0.60, 0.54, 0.44]
    rings = []
    direction = (Vector(axis[-1]) - Vector(axis[0])).normalized()
    across = Vector((0, -1, 0)).cross(direction).normalized()
    for p, w, d in zip(path, wid, dep):
        rings.append([Vector(p) + across * (w * math.cos(2 * math.pi * j / 40))
                      + Vector((0, d * math.sin(2 * math.pi * j / 40), 0)) for j in range(40)])
    make(f"Shirt_Sleeve_{tag}", loft(rings), M["shirt"], "Outfit", root)
    cuff = []         # a turned-up band at the end of the sleeve
    for k, grow in ((13.6, 0.0), (13.8, 0.045), (17.0, 0.050), (17.25, 0.0)):
        n0 = min(int(k), 16)
        p = Vector(axis[n0]).lerp(Vector(axis[n0 + 1]), k - n0)
        w0, d0 = wid[n0] + (wid[n0 + 1] - wid[n0]) * (k - n0) + grow, dep[n0] + (dep[n0 + 1] - dep[n0]) * (k - n0) + grow
        cuff.append([p + across * (w0 * math.cos(2 * math.pi * j / 56)) + Vector((0, d0 * math.sin(2 * math.pi * j / 56), 0))
                     for j in range(56)])
    make(f"Shirt_Cuff_{tag}", loft(cuff, cap=False), M["shirt"], "Outfit", root, subsurf=0, sharp=40)


def collar_geo():
    """Folded collar in one strip: front opening, round the back, to the front again."""
    f = lambda x, z, o: tuple(on_torso(x, z, o))
    top = [f(0.03, 7.14, 0.10), (0.30, -0.70, 7.52), (0.50, -0.42, 7.78), (0.60, 0.05, 7.86), (0.42, 0.46, 7.9), (0.0, 0.62, 7.92)]
    edge = [f(0.68, 6.70, 0.13), f(0.84, 6.98, 0.17), (0.98, -0.40, 7.26), (1.02, 0.08, 7.28), (0.72, 0.68, 7.26), (0.0, 0.92, 7.24)]
    top += [(-x, y, z) for x, y, z in reversed(top[:-1])]
    edge += [(-x, y, z) for x, y, z in reversed(edge[:-1])]
    nu, nv = 61, 9
    t, e = curve(top, nu), curve(edge, nu)
    verts, faces, uvs = [], [], []
    for i in range(nu):
        a, b = Vector(t[i]), Vector(e[i])
        out = Vector((a.x + b.x, a.y + b.y, 0))
        out = out.normalized() if out.length > 1e-6 else Vector((0, -1, 0))
        for j in range(nv):
            v = j / (nv - 1)
            verts.append(a.lerp(b, v) + (out * 0.09 + Vector((0, 0, 0.05))) * math.sin(math.pi * v))
            uvs.append((i / nu, v))
    for i in range(nu - 1):
        for j in range(nv - 1):
            a = i * nv + j
            faces.append((a, a + 1, a + nv + 1, a + nv))
    return verts, faces, uvs


make("Shirt_Collar", collar_geo(), M["shirt"], "Outfit", root, solidify=0.08)

def pocket():
    """Chest pocket with stitched edges."""
    # Chest pocket
    def pocket_point(u, v, off):
        x = 0.52 + 0.71 * u
        low = 5.50 - 0.15 * (1 - abs(2 * u - 1))
        return on_torso(x, 6.35 + (low - 6.35) * v, off)


    pv, pf, pu = [], [], []
    for i in range(13):
        for j in range(13):
            pv.append(pocket_point(i / 12, j / 12, 0.035))
            pu.append((i / 12, j / 12))
    for i in range(12):
        for j in range(12):
            a = i * 13 + j
            pf.append((a, a + 1, a + 14, a + 13))
    make("Shirt_Pocket", (pv, pf, pu), M["shirt"], "Outfit", root, solidify=0.05)
    border = [(0, v / 10) for v in range(11)] + [(u / 10, 1) for u in range(1, 10)] + [(1, 1 - v / 10) for v in range(11)] + \
             [(1 - u / 10, 0) for u in range(1, 10)]
    make("Shirt_Pocket_Edge", tube([pocket_point(u, v, 0.055) for u, v in border], 0.016, closed=True),
         M["shirt_line"], "Outfit", root)
    make("Shirt_Pocket_Fold", tube([pocket_point(u / 10, 0.19, 0.062) for u in range(11)], 0.012),
         M["shirt_line"], "Outfit", root)


# --------------------------------------------------------------------------
# Tie
# --------------------------------------------------------------------------
def tie_geo(rows, off, thick, power=3.0):
    rings = []
    for z, w in rows:
        y = on_torso(0, z).y - off
        rings.append([(w * sgnpow(math.cos(2 * math.pi * j / 32), 2 / power),
                       y + thick * sgnpow(math.sin(2 * math.pi * j / 32), 2 / power), z) for j in range(32)])
    return loft(rings)


blade = curve([(6.62, 0.17), (6.2, 0.21), (5.7, 0.28), (5.2, 0.35), (4.78, 0.41)], 20) + \
    [(4.72, 0.39), (4.62, 0.27), (4.52, 0.15), (4.43, 0.03)]
if GIRL:                         # ends at her waistband
    blade = [(6.62 + (z - 6.62) * 0.94, w * 0.95) for z, w in blade]
make("Tie_Blade", tie_geo(blade, 0.11, 0.075), M["tie"], "Outfit", root)
make("Tie_Knot", tie_geo([(6.52, 0.13), (6.56, 0.18), (6.68, 0.22), (6.86, 0.28), (7.02, 0.31), (7.08, 0.27), (7.12, 0.16)],
                         0.17, 0.15, 2.6), M["tie"], "Outfit", root)

# --------------------------------------------------------------------------
# Trousers and belt
# --------------------------------------------------------------------------
def trousers():
    """Creased trousers, belt, buckle and fly."""
    LEG_FOLDS = [  # q is the distance round the leg: 0 front, positive outside
        (-1.05, 3.45, 0.20, 2.62, 0.50, 0.075), (-1.00, 2.80, -0.15, 2.05, 0.46, 0.085), (1.05, 2.45, 0.10, 1.72, 0.48, 0.080),
        (-1.05, 2.02, -0.05, 1.38, 0.40, 0.095), (1.10, 1.62, 0.00, 1.10, 0.38, 0.105), (-1.05, 1.34, 0.10, 0.90, 0.32, 0.100),
        (1.10, 1.08, 0.15, 0.74, 0.28, 0.085), (0.15, 4.00, 1.00, 3.45, 0.32, 0.040),
        (1.35, 1.30, 2.25, 0.90, 0.36, 0.090), (2.35, 1.72, 1.55, 2.15, 0.40, 0.075), (-1.40, 1.15, -2.15, 0.82, 0.32, 0.080),
        (-1.35, 1.75, -2.20, 1.40, 0.36, 0.075), (2.30, 3.10, 1.45, 2.65, 0.40, 0.060), (-2.30, 2.95, -1.50, 2.45, 0.40, 0.060)]


    def leg_geo(side):
        """One trouser leg. Its top opens into half of the hips, so the two legs meet in a centre seam."""
        keys = [  # z, centre x, half width, half depth
            (4.32, 0.70, 0.70, 0.98), (4.0, 0.70, 0.76, 1.02), (3.7, 0.71, 0.80, 1.02), (3.2, 0.78, 0.79, 0.96), (2.6, 0.91, 0.735, 0.86),
            (2.0, 1.03, 0.71, 0.80), (1.55, 1.12, 0.72, 0.80), (1.12, 1.20, 0.75, 0.83), (0.78, 1.25, 0.78, 0.86),
            (0.52, 1.28, 0.79, 0.88), (0.44, 1.28, 0.74, 0.83), (0.46, 1.28, 0.60, 0.70)]
        hips = [(3.0, 1.44, 1.00), (3.7, 1.47, 1.03), (4.0, 1.45, 1.02), (4.32, 1.39, 0.98)]
        hip_rows = [curve([(h[0], h[k]) for h in reversed(hips)], 80) for k in (1, 2)]
        rings, paint, seg = [], [], 132
        for z, cx, rx, ry in curve(keys, 150):
            k = fade(z, 2.95, 3.55)
            hw, hd = [_at(row, z) for row in hip_rows]
            ring = []
            for j in range(seg):
                phi = -math.pi + 2 * math.pi * j / seg          # 0 at the front, positive toward the outside
                fold, shade = creased(phi * 0.78, z, LEG_FOLDS)
                press = max(0.0, 1 - abs(phi - 0.08) / 0.42) ** 1.25 * fade(z, 1.35, 1.95) * (1 - 0.6 * fade(z, 3.7, 4.2))
                fold += 0.055 * press                                   # the ironed crease down the front
                sx, sy = sgnpow(math.sin(phi), 2 / 2.4), sgnpow(math.cos(phi), 2 / 2.4)
                leg = Vector((cx + (rx + fold) * sx, -(ry + fold) * sy))
                hip = Vector(((hw + fold) * max(sx, 0.0) - 0.012 * (sx < 0), -(hd + fold) * sy))
                p = leg.lerp(hip, k)
                front = math.cos(phi)
                hang = (0.24 * max(front, 0) ** 2 - 0.16 * max(-front, 0)) * (1 - fade(z, 0.44, 1.7))   # rests on the shoe
                ring.append(Vector((side * p.x, 0.02 * (1 - k) + p.y, z + hang)))
                inner = 0.35 * fade(-math.sin(phi), 0.3, 1.0) * (1 - k)
                press = 0.40 * press ** 2 * (1 if phi > 0.08 else 0.5) - 0.22 * press * (phi < 0.0)
                paint.append((max(min(shade + press - inner, 1.0), -1.0), -1.0, 0.0))
            rings.append(ring)
        return (*loft(rings), paint + [(0.0, -1.0, 0.0)] * 2)


    for side, tag in ((-1, "L"), (1, "R")):
        make(f"Trousers_{tag}", leg_geo(side), M["trousers"], "Outfit", root, subsurf=0, sharp=48)


    def band(z0, z1, a, b, thick, power=2.35):
        """A closed strap with rounded edges."""
        prof = [(z0, 0), (z0, thick * 0.7), (z0 + 0.04, thick), (z1 - 0.04, thick), (z1, thick * 0.7), (z1, 0)]
        return loft([ellipse_ring(0, 0, z, a + t, b + t, power, 80) for z, t in prof], cap=False)


    make("Belt", band(4.09, 4.41, 1.40, 1.0, 0.11), M["belt"], "Outfit", root)


    def on_belt(x, z, off=0.0, a=1.51, b=1.11, power=2.35):
        return Vector((x, -b * max(1 - abs(x / a) ** power, 0) ** (1 / power) - off, z))


    buckle = []
    for j in range(48):
        t = 2 * math.pi * j / 48
        buckle.append(on_belt(0.01 + 0.27 * sgnpow(math.cos(t), 2 / 5), 4.25 + 0.155 * sgnpow(math.sin(t), 2 / 5), 0.05))
    make("Belt_Buckle", tube(buckle, 0.042, closed=True), M["metal"], "Outfit", root)
    make("Belt_Buckle_Plate", ball((0.01, on_belt(0, 4.25).y - 0.02, 4.25), (0.25, 0.04, 0.13), 5, 24, 14),
         M["belt"], "Outfit", root)
    for x, tag in ((-1.06, "L"), (1.06, "R")):
        p = on_belt(x, 4.25, 0.02)
        turn = Matrix.Translation(p) @ Matrix.Rotation(math.radians(38 if x > 0 else -38), 4, "Z")
        make(f"Belt_Loop_{tag}", moved(ball((0, 0, 0), (0.075, 0.045, 0.22), 5, 20, 14), turn), M["trousers"], "Outfit", root)


    def on_hips(x, z, off=0.0):
        return Vector((x, -1.02 * max(1 - abs(x / 1.46) ** 2.4, 0) ** (1 / 2.4) - off, z))


    fly = [on_hips(0.0, 4.05 - 0.6 * k / 8, 0.0) for k in range(9)]
    fly_stitch = [on_hips(x, z, 0.0) for x, z in curve([(0.19, 4.05), (0.19, 3.7), (0.15, 3.52), (0.0, 3.44)], 16)]
    make("Trousers_Fly", [tube(fly, 0.016), tube(fly_stitch, 0.012)], M["trousers_line"], "Outfit", root)


# --------------------------------------------------------------------------
# The girl's skirt and socks
# --------------------------------------------------------------------------
LEG_Y = 0.30                     # where the leg meets the shoe, measured on the shoe


def skirt():
    """A waistband and knife pleats that open toward the hem, closed underneath."""
    make("Skirt_Band", loft([ellipse_ring(0, 0, z, 1.14 + t, 0.91 + t, 2.3, 80) for z, t in
                             ((4.52, 0), (4.52, 0.08), (4.56, 0.12), (4.84, 0.12), (4.88, 0.08), (4.88, 0))], cap=False),
         M["skirt"], "Outfit", root)
    rows = curve([(4.60, 1.20, 0.97), (4.25, 1.40, 1.15), (3.70, 1.68, 1.42), (3.10, 1.95, 1.69), (2.60, 2.15, 1.90), (2.32, 2.25, 2.00)], 34)
    pleats, steps, rings, paint = 16, 7, [], []

    def rim_point(k, rx, ry, off):
        a = 2 * math.pi * k / pleats
        return Vector(((rx + off) * sgnpow(math.sin(a), 0.92), -(ry + off) * sgnpow(math.cos(a), 0.92), 0))

    for i, (z, rx, ry) in enumerate(rows):
        s = i / (len(rows) - 1)
        lift = 0.02 + 0.17 * fade(s, 0.0, 1.0)
        ring = []
        for k in range(pleats):          # the middle pleat lies on top; the others tuck under the one nearer the front
            low, high = -lift * 0.55, lift * 0.45
            first, last = (high, high) if k == 0 else (low, high) if k < pleats / 2 else (high, low) if k > pleats / 2 else (low, low)
            a, b = rim_point(k - 0.5, rx, ry, first), rim_point(k + 0.5, rx, ry, last)
            for j in range(steps):
                u = j / (steps - 1)
                p = a.lerp(b, u)
                hidden = min(u if first < 0 else 1.0, 1 - u if last < 0 else 1.0)
                crest = max(bump(u, s, 0.80, 0.62, 0.22, 0.42) * (last > 0), bump(u, s, 0.20, 0.62, 0.22, 0.42) * (first > 0))
                ring.append(Vector((p.x, p.y, z + 0.05 * s * math.sin(math.pi * u))))
                tuck = -0.95 * (1 - fade(hidden, 0.0, 0.42)) * fade(s, 0.0, 0.25)
                paint.append((max(min(tuck + 0.34 * crest - 0.35 * (1 - fade(s, 0.0, 0.22)), 1.0), -1.0), -1.0, 0.0))
        rings.append(ring)
    for z, k in ((2.36, 0.955), (2.60, 0.90), (2.95, 0.80)):         # the lining, closed at the top
        rings.append([Vector((p.x * k, p.y * k, z)) for p in rings[len(rows) - 1]])
        paint += [(-1.0, -1.0, 0.0)] * (pleats * steps)
    make("Skirt", (*loft(rings), paint + [(0.0, -1.0, 0.0), (-1.0, -1.0, 0.0)]), M["skirt"], "Outfit", root, subsurf=0, sharp=40)


def legs():
    """Two straight legs, socks to the middle of the calf, both feet on the ground."""
    for side, tag in ((-1, "L"), (1, "R")):
        foot = shoe_place(side) @ Vector((0, LEG_Y, 0))
        keys = [  # height, share of the way from hip to foot, half width, half depth, middle in y
            (3.10, 0.00, 0.60, 0.64, 0.00), (2.60, 0.15, 0.57, 0.60, 0.00), (2.10, 0.36, 0.50, 0.53, 0.01), (1.80, 0.50, 0.475, 0.50, 0.02),
            (1.45, 0.66, 0.465, 0.51, 0.06), (1.10, 0.82, 0.43, 0.47, 0.07), (0.78, 0.94, 0.37, 0.40, 0.03), (0.45, 1.00, 0.35, 0.37, 0.00)]
        rows = curve(keys, 60)

        def ring(row, off):
            z, k, rx, ry, dy = row
            x = side * 0.66 + (foot.x - side * 0.66) * k
            return [Vector((x + (rx + off) * math.sin(2 * math.pi * j / 48), foot.y * k + dy - (ry + off) * math.cos(2 * math.pi * j / 48), z)) for j in range(48)]

        paint = [(-0.55 * fade(z, 2.0, 2.7) + 0.12 * bump(z, math.cos(2 * math.pi * j / 48), 1.95, 1, 0.22, 0.5), -1.0,
                  0.30 * fade(z, 1.9, 2.5) + 0.22 * bump(z, math.cos(2 * math.pi * j / 48), 1.90, 1, 0.20, 0.5)) for z, *_ in rows for j in range(48)]
        make(f"Leg_{tag}", (*loft([ring(row, 0.0) for row in rows]), paint + [(0, -1.0, 0)] * 2), M["skin"], "Limbs", root, subsurf=0)

        sock = [row for row in rows if row[0] < 1.46]
        rings = [ring(sock[0], 0.0), ring((sock[0][0] + 0.02, *sock[0][1:]), 0.035), ring(sock[0], 0.060)]
        shades = [-0.6, 0.0, 0.1]
        for row in sock[1:]:
            crease = 0.022 * bump(row[0], 0, 0.90, 0, 0.07, 1)
            rings.append(ring(row, 0.050 + crease))
            shades.append(-0.35 * bump(row[0], 0, 0.82, 0, 0.06, 1) - 0.35 * fade(-row[0], -0.85, -0.6))
        make(f"Sock_{tag}", (*loft(rings), [(s, -1.0, 0.0) for s in shades for _ in range(48)] + [(0, -1.0, 0)] * 2), M["sock"], "Outfit", root, subsurf=0)


if GIRL:
    skirt()
else:
    pocket()
    trousers()

# --------------------------------------------------------------------------
# Neck, arms and hands
# --------------------------------------------------------------------------
make("Neck", loft([ellipse_ring(0, 0.0, z, r, r, 2, 40) for z, r in
                   [(6.95, 0.50), (7.2, 0.47), (7.6, 0.45), (8.1, 0.46), (8.4, 0.5)]]), M["skin"], "Limbs", root)

for side, tag in ((-1, "L"), (1, "R")):
    path = curve([(side * 1.62, 0, 5.85), (side * 1.76, -0.01, 5.25), (side * 1.88, -0.04, 4.75), (side * 1.98, -0.08, 4.25), (side * 2.02, -0.1, 3.95)], 26)
    rad = scalars([0.40, 0.40, 0.37, 0.30, 0.31], 26)
    arm = sweep(path, (0, -1, 0), rad, rad, n=32)
    palm = ball((side * 2.03, -0.12, 3.74), (0.40, 0.42, 0.42), 2.3)
    thumb = sweep(curve([(side * 1.84, -0.36, 4.02), (side * 1.76, -0.52, 3.82), (side * 1.80, -0.55, 3.62)], 12),
                  (0, -1, 0), scalars([0.12, 0.15, 0.13], 12), scalars([0.12, 0.15, 0.13], 12), n=20)
    tips = [ball((side * 1.84, -0.12 + 0.19 * k, 3.60 + 0.02 * abs(k)), (0.24, 0.125, 0.22), 2, 20, 14) for k in (-1, 0, 1)]
    pieces = [arm, palm, thumb] + tips
    if GIRL:                     # finer arms, held a little out to clear the skirt
        shoulder = Matrix.Translation((side * 1.50, 0, 6.20))
        pose = shoulder @ Matrix.Rotation(side * math.radians(-9), 4, "Y") @ Matrix.Scale(0.90, 4) @ shoulder.inverted()
        pieces = [moved(piece, pose) for piece in pieces]
    make(f"Arm_{tag}", pieces, M["skin"], "Limbs", root, subsurf=0, remesh=0.032, smooth=5)

# --------------------------------------------------------------------------
# Shoes
# --------------------------------------------------------------------------
def shoe_half(t):
    """Half width along the shoe, t = 0 heel .. 1 toe."""
    keys = [0.44, 0.60, 0.62, 0.70, 0.80, 0.82, 0.70]
    end = math.sqrt(max(0.0, 1 - max(0.0, (t - 0.80) / 0.20) ** 2)) * math.sqrt(max(0.0, 1 - max(0.0, (0.12 - t) / 0.12) ** 2))
    return max(scalars(keys, 101)[round(t * 100)] * end, 0.02)


SHOE_BACK, SHOE_LEN = 0.86, 2.36


def shoe_y(t):
    return SHOE_BACK - SHOE_LEN * t


def shoe_top(t):
    keys = [0.60, 0.82, 0.84, 0.74, 0.64, 0.59, 0.46]
    end = max(0.0, 1 - max(0.0, (t - 0.86) / 0.14) ** 2) ** 0.5
    return 0.28 + max((scalars(keys, 101)[round(t * 100)] - 0.14) * end, 0.02)


def shoe_over(x, y, off=0.0):
    """The point on top of the shoe above (x, y)."""
    t = min(max((SHOE_BACK - y) / SHOE_LEN, 0.02), 0.98)
    c = min(abs(x) / shoe_half(t), 0.999) ** (2.3 / 2)
    return Vector((x, y, 0.26 + (shoe_top(t) - 0.26) * (1 - c * c) ** (1 / 2.3) + off))


STEPS = [0.0, 0.01, 0.03, 0.06, 0.1] + [0.15 + 0.05 * k for k in range(14)] + [0.84, 0.88, 0.92, 0.95, 0.97, 0.99, 1.0]


def shoe_point(t, a, grow=0.0):
    """a = 0..180 degrees over the top of the shoe."""
    r = math.radians(a)
    return Vector(((shoe_half(t) + grow) * sgnpow(math.cos(r), 2 / 2.3), shoe_y(t),
                   0.26 + (shoe_top(t) - 0.26 + grow) * sgnpow(math.sin(r), 2 / 2.3)))


def upper_geo():
    rings, paint = [], []
    for t in STEPS:
        ring = [shoe_point(t, 180 * k / 24) for k in range(25)]
        for k in range(25):
            a = 180 * k / 24
            glint = 1 - min(math.hypot((t - 0.80) / 0.055, (a - 112) / 24), math.hypot((t - 0.84) / 0.03, (a - 72) / 12))
            paint.append((0.45 * bump(a, t, 95, 0.78, 45, 0.18) - 0.45 * fade(abs(a - 90), 55, 90), glint, 0.0))
        paint += [(-0.6, -1.0, 0.0)] * 7
        w = shoe_half(t)
        ring += [Vector((-w + 2 * w * k / 8, shoe_y(t), 0.24)) for k in range(1, 8)]
        rings.append(ring)
    return (*loft(rings), paint + [(0.0, -1.0, 0.0)] * 2)


def sole_geo():
    edge = [(shoe_half(t) + 0.05, shoe_y(t)) for t in STEPS]
    edge = edge + [(-x, y) for x, y in reversed(edge)]
    cx, cy = 0.0, shoe_y(0.5)
    rings = []
    for z, k in ((0.0, 0.95), (0.04, 1.0), (0.22, 1.02), (0.28, 1.0), (0.30, 0.94)):
        rings.append([(cx + (x - cx) * k, cy + (y - cy) * (1.0 + (k - 1) * 0.5) - (0.05 if y < cy else -0.05) * (k > 0.97), z)
                      for x, y in edge])
    return loft(rings)


def shoe_place(side):
    """Both feet flat on the ground, toes turned slightly out."""
    if GIRL:
        return Matrix.Translation((side * 0.80, 0.0, 0.0)) @ Matrix.Rotation(side * math.radians(11), 4, "Z") @ Matrix.Scale(0.84, 4)
    return Matrix.Translation((side * 1.36, 0.0, 0.0)) @ Matrix.Rotation(side * math.radians(13), 4, "Z")


upper, sole = upper_geo(), sole_geo()
strap = sweep([shoe_point(0.50, 4 + 172 * k / 30, 0.02) for k in range(31)],
              [(shoe_point(0.50, 4 + 172 * k / 30) - Vector((0, shoe_y(0.50), 0.2))) for k in range(31)],
              [0.17] * 31, [0.05] * 31, n=16, power=3.5)
seam_path = curve([(0.44, 40), (0.62, 38), (0.78, 44), (0.86, 62), (0.88, 90), (0.86, 118), (0.78, 136), (0.62, 142), (0.44, 140)], 50)
seam = tube([shoe_point(t, a, 0.008) for t, a in seam_path], 0.02, normal=(0, 0, 1))
for side, tag in ((-1, "L"), (1, "R")):
    place = shoe_place(side)
    make(f"Shoe_{tag}", moved(upper, place), M["shoe"], "Shoes", root)
    make(f"Shoe_Sole_{tag}", moved(sole, place), M["sole"], "Shoes", root)
    make(f"Shoe_Strap_{tag}", moved(strap, place), M["shoe"], "Shoes", root)
    make(f"Shoe_Seam_{tag}", moved(seam, place), M["sole"], "Shoes", root)
    if GIRL:                     # the opening her sock comes out of
        make(f"Shoe_Rim_{tag}", moved(tube([shoe_over(0.45 * math.cos(q), LEG_Y + 0.47 * math.sin(q), 0.015) for q in
                                            [2 * math.pi * k / 48 for k in range(48)]], 0.055, normal=(0, 0, 1), closed=True), place),
             M["shoe"], "Shoes", root)

if GIRL:
    legs()

# --------------------------------------------------------------------------
# Studio: backdrop, three lights, camera
# --------------------------------------------------------------------------
studio = empty("Studio_Control", (0, 0, 0), "Studio")
studio.rotation_euler = (0, 0, math.radians(CAMERA_ANGLE))   # lights and backdrop follow the camera

sweep_profile = [(-60, 0)] + [(16 + 14 * math.sin(a), 14 - 14 * math.cos(a)) for a in
                              [math.pi / 2 * k / 16 for k in range(17)]] + [(30, 70)]
bv, bf = [], []
for y, z in sweep_profile:
    bv += [Vector((-70, y, z)), Vector((70, y, z))]
for i in range(len(sweep_profile) - 1):
    bf.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
make("Backdrop", (bv, bf, [(0, 0)] * len(bv)), M["backdrop"], "Studio", studio, subsurf=0)


def aim(ob, target):
    ob.rotation_euler = (Vector(target) - ob.location).to_track_quat("-Z", "Y").to_euler()


def area(name, location, size, watts, color, target=(0, 0, 8)):
    data = bpy.data.lights.new(PREFIX + name, "AREA")
    data.shape = "DISK"
    data.size = size
    data.energy = watts
    data.color = color
    ob = bpy.data.objects.new(PREFIX + name, data)
    COL["Studio"].objects.link(ob)
    ob.location = location
    aim(ob, target)
    ob.parent = studio
    return ob


area("Light_Key", (-11, -21, 23), 7, 6200, (1.0, 0.965, 0.92))
area("Light_Fill", (18, -17, 9), 16, 2400, (1.0, 0.95, 0.94))
area("Light_Rim", (11, 15, 16), 10, 700, (1.0, 0.90, 0.88))

world_data = bpy.data.worlds.new(PREFIX + "World")
if world_data.node_tree is None:
    world_data.use_nodes = True
background = next((n for n in world_data.node_tree.nodes if n.type == "BACKGROUND"), None)
if background is None:
    background = world_data.node_tree.nodes.new("ShaderNodeBackground")
    output = world_data.node_tree.nodes.new("ShaderNodeOutputWorld")
    world_data.node_tree.links.new(background.outputs[0], output.inputs[0])
background.inputs[0].default_value = rgba("#E2D3D6")
background.inputs[1].default_value = 0.42
scene.world = world_data


def camera(name, angle, height, scale):
    data = bpy.data.cameras.new(PREFIX + name)
    data.type = "ORTHO"
    data.ortho_scale = scale
    data.clip_end = 300
    ob = bpy.data.objects.new(PREFIX + name, data)
    COL["Studio"].objects.link(ob)
    a, e = math.radians(angle), math.radians(height)
    target = Vector((0, 0, 7.35))
    ob.location = target + 45 * Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    aim(ob, target)
    return ob


scene.camera = camera("Camera", CAMERA_ANGLE, CAMERA_HEIGHT, CAMERA_SCALE)
camera("Camera_Front", 0, 3, CAMERA_SCALE)   # same view as the reference picture

# --------------------------------------------------------------------------
# Render settings
# --------------------------------------------------------------------------
scene.render.engine = "CYCLES"
scene.render.resolution_x = scene.render.resolution_y = RESOLUTION
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = RENDER_PATH
cy = scene.cycles
cy.samples = SAMPLES
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.01
cy.use_denoising = True
cy.max_bounces = 8
cy.transparent_max_bounces = 96     # outlines stack up behind the hair
cy.caustics_reflective = cy.caustics_refractive = False
cycles_addon = bpy.context.preferences.addons.get("cycles")
if cycles_addon and cycles_addon.preferences.compute_device_type != "NONE":
    cy.device = "GPU"   # uses the GPU already chosen in Preferences > System
scene.view_settings.view_transform = "Standard"

if bpy.context.window:
    bpy.context.window.scene = scene
    for area_ui in bpy.context.window.screen.areas:
        if area_ui.type == "VIEW_3D":
            area_ui.spaces.active.clip_end = 1000
            area_ui.spaces.active.region_3d.view_perspective = "CAMERA"

print(f"{SCENE_NAME}: {len(scene.collection.all_objects)} objects ready. Press F12 to render.")
if RENDER_NOW:
    bpy.ops.render.render(write_still=True, scene=SCENE_NAME)
