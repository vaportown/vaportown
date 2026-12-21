# Copyright 2026 XTE Industries LLC
# SPDX-License-Identifier: FSL-1.1-MIT
#
# uv run scripts/npc-portraits.py DIR
# DIR holds the archives below. The sources and the derived skin
# assets retain CC BY 4.0, separate from the code. HSRD-100 by Digital
# Reality Lab, https://huggingface.co/datasets/digitalrealitylab/HSRD-100
# https://creativecommons.org/licenses/by/4.0/
# Archives live under data/HSRnnnn/HSRnnnn-Body-nnn/scans/. The builder
# validates each download, aligns surface landmarks to the MPFB rig,
# removes low-frequency lighting, estimates relief, and blends eight
# face surfaces and multiple samples of each limb. All temporary geometry
# stays on this machine. --limbs-only uses the four limb archives.
# --hands-only uses the three archives in knuckles.
# Requires a C11 compiler.
#
# /// script
# requires-python = ">=3.12"
# dependencies = [
#   "numpy==2.5.5",
#   "opencv-python-headless==4.14.0.94",
#   "pillow==13.0.0",
#   "scipy==1.18.1",
# ]
# ///

import argparse
import ctypes as ct
import gzip
import hashlib
import json
import os
import struct
import subprocess
import time
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory

import cv2 as cv
import numpy as np
from PIL import Image
from scipy.interpolate import PchipInterpolator, RBFInterpolator
from scipy.spatial.transform import Rotation

script = Path(__file__).resolve().parent
assets = script.parent / "apps/web/public/npc"
archives = {
    "HSR0040-Body-086-Scan-LOD0.zip": "547ceb0085aa3f577bcdb4a90e46b2868f562848ef16de0a9889a3b4971efbea",
    "HSR0015-Body-087-Scan-LOD0.zip": "dc2a2972f4fefcf50e657b256cbe020a9783dc7dfc563bffaf92f6a1e13c82c1",
    "HSR0081-Body-074-Scan-LOD0.zip": "1c55bc0cec23583c1fb9dff9a6f449e6ccd582d6d5503a6dddc5aa868c8f45cd",
    "HSR0015-Body-054-Scan-LOD0.zip": "14573f7a832dfe4d3b60b96b0fd3b1c469c3fd1abf81761370ab9d9d08cbf1ea",
    "HSR0023-Body-054-Scan-LOD0.zip": "3a13ae29ef1763f44008288cd8fe5b8f4caab9f232e1bf087498a287d6986620",
    "HSR0028-Body-058-Scan.zip": "59a962111815b502a022541f11559d491da3b9327ad65501fba7b511c84d39c6",
    "HSR0040-Body-037-Scan.zip": "fbdcd05fa9c41015f0931bb1d782ace1a0383dc553e8737b4cfafb42b09acd55",
    "HSR0042-Body-018-Scan-LOD0.zip": "bd0fdfe6f30beef79542de5a4f6702257cf52d8db85b58a44b959f45e146c8a8",
    "HSR0102-Body-052-Scan-LOD0.zip": "b24e0d3bb5255d96f622eba3379ed8b59efd98cdabc0c47da47cca3a54d3b7a5",
    "HSR0112-Body-044-Scan-LOD0.zip": "a9f77daa69087eca8493b243134a9dacac9cd39ebe36576daf310565672c885c",
    "HSR0161-Body-015-Scan-LOD0.zip": "d8d3f108fedbcd9c3e3a04c12fe99c9529de809ee84d1bcd7fc0f48f357d11f2",
}
files = {}


def verify(directory, required):
    for name, expected in archives.items():
        if name[3:7] + name[13:16] not in required:
            continue
        file = directory / name
        with file.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256")
        if digest.hexdigest() != expected:
            raise ValueError("Mismatched scan " + name)
        files[name[3:7] + name[13:16]] = file


def src(key):
    return files[key]


def head(key):
    return Path("cache", key + ".npz")


def surface_of_rig():
    # Read only the neutral vertices, triangle order and first shape
    # channel of the same rig used by the browser. The GLB position
    # attribute is interleaved with the other vertex attributes.
    glb = (assets / "athlete.glb").read_bytes()
    size = struct.unpack_from("<I", glb, 12)[0]
    meta = json.loads(glb[20 : 20 + size])
    skin = next(
        p
        for mesh in meta["meshes"]
        for p in mesh["primitives"]
        if meta["materials"][p["material"]]["name"].endswith(".body")
    )

    def array(index, dtype, width):
        a = meta["accessors"][index]
        view = meta["bufferViews"][a["bufferView"]]
        stride = np.dtype(dtype).itemsize
        start = 28 + size + view.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.ndarray(
            (a["count"], width), dtype, glb, start, (view.get("byteStride", width * stride), stride)
        )

    p = array(skin["attributes"]["POSITION"], "<f4", 3).astype(float)
    faces = array(skin["indices"], "<u2", 1).reshape(-1, 3)
    b = gzip.decompress((assets / "training.bin").read_bytes())
    size = struct.unpack_from("<I", b, 4)[0]
    h = json.loads(b[8 : 8 + size])
    block = next(k for k in h["blocks"] if k["name"] == "skinMorph")
    if len(p) != h["skin"] or block["length"] != 9 * len(p) or block["type"] != "Int16Array":
        raise ValueError("Mismatched rig")
    start = 8 + 4 * ((size + 3) // 4) + block["offset"]
    delta = np.frombuffer(b, dtype="<i2", count=block["length"], offset=start).reshape(-1, 9)[:, :3] / h["unit"]
    return p * 1000 - [0, 1652, 63], {"faces": faces, "offsets": delta * 1000}


def prep(key, hand=False, body=False):
    archive = zipfile.ZipFile(src(key))
    start = time.time()
    data = archive.read(next(n for n in archive.namelist() if n.endswith(".obj")))
    parts = []
    # Handle chunks that start a new UV table in the middle of the faces,
    # and both OBJ conventions used for vertex colours and corner normals.
    for name in (b"v", b"vt", b"f"):
        token = b"\n" + name + b" "
        a = data.find(token)
        other = [b"\n" + k + b" " for k in (b"v", b"vn", b"vt", b"f", b"usemtl", b"g", b"s") if k != name]
        while a != -1:
            b = len(data)
            for t in other:
                j = data.find(t, a, b)
                if j != -1:
                    b = j
            parts.append((name, data[a + len(token) : b]))
            a = data.find(token, b)
    del data

    def group(name, typ):
        token = b"\n" + name + b" "
        buf = b" ".join(d for k, d in parts if k == name).replace(token, b" ")
        if name == b"f":
            buf = buf.replace(b"/", b" ")
        row = next(d for k, d in parts if k == name)
        n = len(row[: row.find(b"\n")].replace(b"/", b" ").split())
        arr = np.fromstring(buf, dtype=typ, sep=" ").reshape(-1, n)
        print(key, name, arr.shape, round(time.time() - start, 2), flush=True)
        return arr

    v = group(b"v", np.float32)[:, :3]
    uv = group(b"vt", np.float32)[:, :2]
    f = group(b"f", np.int32)
    f = f.reshape(len(f), 3, -1)[:, :, :2]
    parts.clear()
    f -= 1
    y = int(np.ptp(v[:, 2]) > np.ptp(v[:, 1])) + 1
    if y == 2:
        v = v[:, [0, 2, 1]] * [1, 1, -1]
    if body:
        m = v[:, 1] > 0
    elif hand:
        m = (v[:, 1] > 0.47) & (v[:, 1] < 1.32)
    else:
        m = v[:, 1] > v[:, 1].max() - 0.37
    f = f[np.all(m[f[:, :, 0]], axis=1)]
    ids, ix = np.unique(f[:, :, 0].ravel(), return_inverse=True)
    ids2, iu = np.unique(f[:, :, 1].ravel(), return_inverse=True)
    print(key, len(ids), len(f), v[ids].min(0), v[ids].max(0), flush=True)
    np.savez(
        head(key),
        points=v[ids],
        uv=uv[ids2],
        faces=ix.astype(np.int32).reshape(-1, 3),
        ft=iu.astype(np.int32).reshape(-1, 3),
    )


def diffuse(key):
    archive = zipfile.ZipFile(src(key))
    entry = next(n for n in archive.namelist() if n.endswith(".png"))
    return cv.imdecode(np.frombuffer(archive.read(entry), dtype=np.uint8), cv.IMREAD_COLOR)[:, :, ::-1]


def kernel():
    subprocess.run(
        [
            "cc",
            "-std=c11",
            "-O3",
            "-fPIC",
            "-shared",
            str(script / "npc-portrait-raster.c"),
            "-o",
            "cache/raster.so",
        ],
        check=True,
    )
    _raster = ct.CDLL("./cache/raster.so").raster
    _raster.argtypes = [ct.c_int, ct.c_void_p, ct.c_void_p, ct.c_int, ct.c_int, ct.c_void_p, ct.c_void_p]
    _raster.restype = None
    return _raster


def raster(i, points, w, h):
    i = np.ascontiguousarray(i, np.int32)
    v = np.ascontiguousarray(points, np.float32)
    if i.ndim != 2 or v.ndim != 2 or i.shape[1] != 3 or v.shape[1] != 3 or i.min() < 0 or i.max() >= len(v):
        raise ValueError("Invalid triangle table")
    if not np.isfinite(v).all() or np.max(np.abs(v)) > 1e7 or max(w, h) > 4096:
        raise ValueError("Invalid screen coordinates")
    ids = np.full((h, w), -1, np.int32)
    out = np.zeros((h, w, 3), np.float32)
    _raster(len(i), i.ctypes.data, v.ctypes.data, w, h, ids.ctypes.data, out.ctypes.data)
    return ids, out


def interp(ids, out, ft, values):
    a, b, c = (values[ft[ids, i]] for i in range(3))
    return (a + (b - a) * out[:, :, 0:1] + (c - a) * out[:, :, 1:2]).astype(np.float32)


def colors(ids, out, ft, uv, tex):
    uv = interp(ids, out, ft, uv)
    uv[:, :, 1] = 1 - uv[:, :, 1]
    h, w = tex.shape[:2]
    uv[:] = uv * [w, h] - 0.5
    rgb = cv.remap(tex, uv, None, cv.INTER_LINEAR)
    rgb[ids == -1] = 0
    return rgb


def pose(key, data=None):
    data = np.load(head(key)) if data is None else data
    xyz = data["points"] * 1e3
    top = xyz[:, 1].max()
    x0, _y0, z0 = xyz[xyz[:, 1] > top - 175].mean(0)
    xyz -= np.array((round(x0), round(top - 117), round(z0)))
    return xyz, data


# pivot near visual axis x y z, then head pitch yaw roll and uniform scale.
poses = {
    "0028058": ([-3.4, 6.1, 105.0], [4.2, 5.5, -3.2], 1.045),
    "0040037": ([2.4, -31.5, 102.5], [-2.8, 0.0, -1.5], 0.96),
}
R = 105
back = 22
half = 104
top = 78


def polar(xyz):
    x, y, z = xyz.T
    return np.column_stack([np.arctan2(x, z + back) * R, y, np.hypot(x, z + back)])


poses.update(
    {
        "0023054": ([-8.9, -5.0, 102.4], [4.8, 3.0, 2.4], 1.002),
        "0112044": ([-2.0, -20.0, 84.8], [-1.0, 6.2, -6.9], 1.01),
        "0161015": ([-1.4, -12.0, 72.3], [9.0, -0.6, 2.9], 0.938),
        "0015054": ([-5.2, -11.8, 102.6], [-8.1, 1.8, 2.3], 1.02),
        "0042018": ([4.7, -42.0, 130.4], [6.3, -1.4, 1.3], 0.936),
        "0102052": ([-8.7, -21.0, 133.2], [3.1, -0.6, -1.7], 0.99),
    }
)


def surface(key):
    if key in poses:
        points, d = pose(key)
        points[:, ::2] *= -1
        origin, angles, scale = poses[key]
        points = (points - origin) @ Rotation.from_euler("xyz", angles, degrees=True).as_matrix().T * scale + [
            0,
            -1.6,
            82.3,
        ]
    else:
        points, d = surface_of_rig()
    return points, d


def chart(key, n=1664):
    points, d = surface(key)
    v = polar(points)
    v[:, :2] = v[:, :2] * [1, -1] + [half, top]
    v[:, :2] *= n / (2 * half)
    faces = d["faces"]
    ok = np.all(np.abs(v[faces, 0] - n * 0.5) < n * 0.64, axis=1)
    ids, b = raster(faces[ok], v, n, n)
    np.save("cache/" + key + "-radius.npy", b[:, :, 2])
    if key in poses:
        out = colors(ids, b, d["ft"][ok], d["uv"], diffuse(key))
        cv.imwrite("cache/" + key + "-color.png", out[:, :, ::-1])


# Registered cylindrical landmark coordinates at 3 pixels/mm.
# Rows mark the upper and lower lid margins, eyebrows, tip and alar wings
# of the nose, mouth line, upper lip, lower lip, and chin.
controls = {
    "xyz": [
        [168, 239, 181, 230, 202, 224, 227, 226, 246, 244, 234, 249, 210, 253, 188, 250],
        [378, 244, 397, 226, 422, 224, 443, 230, 456, 239, 436, 250, 414, 253, 390, 249],
        [137, 196, 163, 186, 194, 181, 224, 185, 263, 196, 361, 196, 400, 185, 430, 181, 461, 186, 487, 196],
        [311, 343, 264, 352, 269, 373, 286, 364, 297, 368, 312, 378, 327, 368, 338, 364, 355, 373, 360, 352],
        [243, 451, 260, 448, 283, 446, 312, 448, 341, 446, 364, 448, 381, 451],
        [266, 435, 290, 420, 312, 422, 334, 420, 358, 435],
        [266, 470, 293, 482, 312, 484, 331, 482, 358, 470],
        [275, 508, 312, 509, 349, 508, 268, 567, 312, 581, 356, 567],
    ],
    "0028058": [
        [177, 240, 194, 228, 218, 221, 243, 227, 260, 253, 244, 256, 218, 258, 193, 253],
        [364, 253, 378, 231, 400, 219, 423, 224, 445, 237, 427, 250, 402, 255, 380, 255],
        [131, 196, 159, 183, 196, 176, 233, 179, 269, 191, 350, 188, 386, 176, 421, 171, 458, 176, 487, 193],
        [310, 341, 268, 347, 275, 375, 289, 366, 299, 371, 309, 383, 320, 371, 332, 366, 346, 376, 356, 349],
        [247, 446, 264, 442, 288, 439, 312, 444, 333, 443, 353, 447, 373, 452],
        [267, 432, 293, 419, 311, 422, 331, 422, 354, 438],
        [265, 463, 292, 473, 313, 476, 336, 474, 355, 468],
        [277, 508, 312, 510, 347, 508, 267, 560, 314, 570, 362, 563],
    ],
    "0040037": [
        [176, 240, 197, 230, 226, 221, 251, 228, 271, 250, 255, 253, 221, 257, 195, 251],
        [353, 251, 372, 228, 396, 221, 423, 230, 448, 240, 426, 253, 403, 257, 377, 253],
        [129, 212, 164, 198, 198, 190, 232, 194, 281, 207, 347, 205, 387, 194, 423, 187, 468, 197, 501, 209],
        [310, 337, 259, 346, 272, 380, 289, 365, 299, 367, 310, 380, 323, 367, 334, 365, 348, 380, 361, 346],
        [222, 475, 244, 472, 278, 467, 308, 467, 341, 468, 366, 472, 390, 477],
        [249, 464, 286, 448, 307, 451, 334, 449, 368, 464],
        [246, 480, 275, 491, 305, 492, 332, 490, 362, 481],
        [274, 529, 304, 523, 344, 528, 258, 605, 308, 618, 357, 604],
    ],
}

controls.update(
    {
        "0015054": [
            [173, 238, 195, 224, 224, 218, 248, 226, 263, 246, 248, 251, 222, 254, 195, 249],
            [362, 247, 378, 228, 400, 221, 430, 228, 453, 241, 430, 252, 405, 256, 379, 252],
            [
                141,
                199,
                178,
                178,
                207,
                171,
                246,
                174,
                280,
                184,
                350,
                183,
                386,
                172,
                418,
                170,
                458,
                181,
                490,
                208,
            ],
            [
                308,
                343,
                267,
                346,
                277,
                370,
                284,
                363,
                296,
                369,
                308,
                379,
                320,
                369,
                331,
                365,
                340,
                370,
                350,
                349,
            ],
            [236, 440, 254, 443, 277, 444, 309, 448, 339, 445, 363, 442, 382, 438],
            [260, 433, 289, 426, 306, 432, 324, 426, 354, 435],
            [255, 458, 284, 472, 308, 476, 333, 472, 363, 451],
            [274, 508, 308, 510, 344, 506, 262, 554, 309, 567, 352, 558],
        ],
        "0042018": [
            [174, 240, 194, 234, 226, 228, 245, 234, 260, 252, 246, 250, 216, 255, 195, 250],
            [367, 251, 379, 233, 401, 227, 424, 232, 453, 237, 433, 249, 409, 253, 384, 249],
            [
                135,
                186,
                164,
                178,
                194,
                175,
                225,
                176,
                270,
                181,
                354,
                181,
                393,
                173,
                423,
                175,
                463,
                179,
                495,
                191,
            ],
            [
                311,
                329,
                252,
                338,
                261,
                370,
                284,
                352,
                299,
                355,
                313,
                365,
                328,
                353,
                343,
                349,
                360,
                368,
                371,
                334,
            ],
            [239, 453, 259, 449, 283, 445, 315, 447, 346, 443, 373, 445, 392, 448],
            [257, 429, 288, 405, 313, 410, 343, 403, 372, 432],
            [262, 473, 289, 487, 316, 490, 344, 486, 371, 471],
            [279, 516, 315, 515, 348, 512, 270, 586, 315, 598, 356, 585],
        ],
        "0102052": [
            [166, 242, 187, 229, 214, 220, 237, 227, 256, 253, 238, 256, 209, 260, 184, 254],
            [362, 253, 380, 230, 404, 220, 428, 228, 455, 240, 431, 253, 401, 258, 378, 256],
            [
                132,
                193,
                156,
                171,
                179,
                164,
                212,
                169,
                255,
                181,
                364,
                181,
                405,
                169,
                434,
                159,
                471,
                173,
                496,
                191,
            ],
            [
                305,
                340,
                246,
                348,
                260,
                375,
                268,
                369,
                283,
                373,
                308,
                387,
                330,
                372,
                348,
                368,
                359,
                375,
                369,
                348,
            ],
            [219, 446, 240, 450, 270, 452, 307, 457, 341, 453, 375, 449, 399, 444],
            [248, 437, 285, 421, 308, 428, 335, 423, 373, 437],
            [245, 477, 275, 495, 308, 499, 336, 495, 372, 475],
            [266, 520, 306, 526, 344, 519, 262, 582, 307, 591, 352, 582],
        ],
    }
)
controls.update(
    {
        "0023054": [
            [177, 238, 198, 228, 225, 222, 247, 225, 264, 245, 241, 250, 220, 252, 199, 249],
            [358, 247, 371, 232, 391, 227, 419, 230, 441, 239, 427, 250, 403, 256, 378, 253],
            [
                125,
                218,
                164,
                203,
                191,
                198,
                226,
                203,
                264,
                214,
                360,
                216,
                394,
                208,
                426,
                200,
                456,
                204,
                492,
                216,
            ],
            [
                308,
                332,
                253,
                340,
                265,
                369,
                284,
                359,
                294,
                361,
                309,
                373,
                322,
                361,
                333,
                358,
                352,
                370,
                365,
                339,
            ],
            [224, 449, 248, 444, 281, 439, 311, 439, 342, 438, 371, 443, 395, 448],
            [252, 431, 288, 418, 311, 422, 332, 418, 367, 433],
            [250, 457, 280, 464, 310, 466, 339, 464, 372, 457],
            [273, 489, 311, 490, 348, 487, 256, 569, 309, 578, 360, 562],
        ],
        "0112044": [
            [186, 238, 203, 228, 226, 221, 247, 227, 268, 249, 247, 252, 223, 254, 200, 250],
            [357, 249, 371, 229, 390, 223, 411, 228, 434, 238, 421, 249, 396, 255, 376, 252],
            [
                143,
                220,
                188,
                204,
                218,
                195,
                247,
                195,
                279,
                205,
                345,
                197,
                377,
                187,
                407,
                186,
                437,
                196,
                467,
                215,
            ],
            [
                310,
                347,
                266,
                357,
                274,
                379,
                282,
                373,
                292,
                378,
                310,
                387,
                331,
                377,
                341,
                373,
                349,
                379,
                357,
                354,
            ],
            [223, 476, 244, 461, 276, 456, 310, 457, 342, 455, 371, 460, 395, 475],
            [248, 455, 287, 448, 312, 452, 335, 448, 371, 453],
            [245, 467, 278, 474, 311, 476, 343, 474, 378, 467],
            [270, 497, 311, 498, 346, 495, 257, 565, 311, 572, 358, 565],
        ],
        "0161015": [
            [177, 239, 193, 234, 225, 229, 241, 232, 258, 242, 247, 246, 218, 252, 196, 248],
            [369, 244, 388, 234, 411, 230, 432, 235, 450, 243, 430, 250, 412, 255, 388, 249],
            [
                134,
                193,
                162,
                179,
                192,
                174,
                224,
                176,
                272,
                185,
                355,
                191,
                386,
                180,
                418,
                176,
                454,
                184,
                474,
                199,
            ],
            [
                309,
                329,
                251,
                333,
                258,
                353,
                277,
                348,
                297,
                355,
                313,
                369,
                330,
                357,
                348,
                352,
                362,
                360,
                373,
                337,
            ],
            [235, 447, 261, 446, 284, 445, 310, 446, 344, 448, 366, 451, 389, 454],
            [255, 429, 288, 417, 311, 420, 334, 420, 370, 436],
            [260, 467, 283, 473, 312, 474, 345, 480, 370, 474],
            [273, 500, 305, 505, 344, 509, 249, 583, 301, 598, 365, 595],
        ],
    }
)
# Keep thin lips thin in the transfer. Extra room above and below the seam
# prevents a compressed upper lip when the jaw opens.
controls["0112044"][5] = [248, 448, 282, 432, 310, 433, 339, 432, 373, 446]
controls["0112044"][6] = [246, 485, 279, 489, 310, 490, 342, 488, 379, 484]
controls["0112044"][7][:6] = [271, 510, 311, 509, 348, 508]


def sheet(key):
    return np.array([point for group in controls[key] for point in group], dtype=float).reshape(-1, 2)


def rbf(key, stiffness=4):
    a, b = sheet("xyz"), sheet(key)
    margin = np.array(
        [
            [0, 0],
            [0, 170],
            [0, 360],
            [0, 530],
            [0, 620],
            [134, 0],
            [278, 0],
            [438, 0],
            [624, 0],
            [624, 175],
            [624, 360],
            [624, 530],
            [624, 620],
            [117, 120],
            [499, 120],
            [118, 343],
            [506, 343],
        ]
    )
    m = len(a)
    weights = np.full(m, stiffness, dtype=float)
    weights[16:26] = 20 * stiffness
    weights[-8:] = 30 * stiffness
    return RBFInterpolator(
        np.vstack([a, margin]), np.vstack([b, margin]), smoothing=np.r_[weights, np.full(len(margin), 1800)]
    )


def grid(n):
    y, x = np.mgrid[:n, :n]
    return np.stack([x, y], 2).astype(np.float32)


def warp(key, n, stiffness=4):
    # Compute a coarse regular lattice and bicubically reconstruct the residual.
    g = grid(313) * 2
    dg = (rbf(key, stiffness)(g.reshape(-1, 2)).reshape(g.shape) - g).astype(np.float32)
    samples = grid(n)
    return samples + cv.remap(dg, samples * (312 / n), None, cv.INTER_CUBIC, borderMode=cv.BORDER_REPLICATE) * (
        n / 624
    )


def read(key):
    return cv.imread("cache/" + key + "-color.png")[:, :, ::-1], np.load("cache/" + key + "-radius.npy")


def project(key):
    c, z = read(key)
    uv = warp(key, len(c))
    return cv.remap(c, uv, None, cv.INTER_LANCZOS4), cv.remap(z, uv, None, cv.INTER_LINEAR)


# Identity order is fixed by the packed atlas. Every tile combines observations
# from multiple sources, independently of the selected body and pigmentation.
sources = ["0028058", "0015054", "0102052", "0112044", "0042018", "0040037", "0023054", "0161015"]
# Composite character bases in the landmark-aligned domain.
blends = [
    [0.66, 0.12, 0.22, 0, 0, 0, 0, 0],
    [0.26, 0.64, 0.10, 0, 0, 0, 0, 0],
    [0.12, 0.17, 0.66, 0, 0.05, 0, 0, 0],
    [0.05, 0, 0.07, 0.63, 0, 0.11, 0.14, 0],
    [0.09, 0, 0.13, 0, 0.63, 0.10, 0.05, 0],
    [0, 0, 0, 0.05, 0.22, 0.58, 0.10, 0.05],
    [0, 0.04, 0.04, 0.12, 0.07, 0.19, 0.54, 0],
    [0, 0, 0, 0.10, 0.10, 0.09, 0.14, 0.57],
]


def smooth(x, low, high):
    a = np.clip((x - low) / (high - low), 0, 1)
    return a * a * (3 - 2 * a)


def bell(x, w):
    return np.exp(-((x / w) ** 2))


def blur(data, sigma):
    if sigma >= 5:
        d = max(2, int(sigma * 0.33))
        h, w = data.shape[:2]
        coarse = cv.resize(data, ((w + d - 1) // d, (h + d - 1) // d), interpolation=cv.INTER_AREA)
        return cv.resize(cv.GaussianBlur(coarse, (0, 0), sigma / d), (w, h), interpolation=cv.INTER_CUBIC)
    return cv.GaussianBlur(data, (0, 0), sigma)


def uv(n):
    s = n / (half * 2)
    x, y = np.meshgrid(np.arange(n, dtype=np.float32) / s - half, top - np.arange(n, dtype=np.float32) / s)
    return x, y, s


def useful(key, x, y):
    # Per-capture hair, wardrobe and recording occlusions. Taper smoothly
    # into the shared skin, so the boundary cannot appear at a temple.
    ax = np.abs(x)
    row = sources.index(key)
    l, r, t = [
        (60, 81, 56),
        (73, 52, 51),
        (76, 76, 51),
        (70, 70, 39),
        (76, 79, 50),
        (82, 82, 34),
        (74, 74, 53),
        (72, 73, 26),
    ][row]
    side = 1 - smooth(x, r - 8, r + 7)
    side *= smooth(x, -l - 7, -l + 8)
    side *= 1 - smooth(y + 0.006 * np.maximum(0.0, ax - 20) ** 2, t - 8, t + 6)
    side *= smooth(y - 0.006 * (ax**2), -122, -103)
    if key == "0028058":
        side *= 1 - 0.96 * bell(x - 42, 10) * smooth(y, 28, 50)
    if key == "0015054":
        side *= 1 - smooth(x, 47, 62) * smooth(y, -22, 3)
    if key == "0161015":
        side *= 1 - smooth(y + 0.004 * ax**2, 17, 32)
    if key == "0028058":
        side *= 1 - smooth(-x, 39, 53) * smooth(y, 5, 25)
        side *= 1 - smooth(x, 34, 45) * smooth(y, 10, 35)
        side *= 1 - 0.98 * bell(x - 46 + (0.32 * y), 2.9) * smooth(y, 7, 17)
    if key == "0015054":
        side *= 1 - smooth(ax, 38, 57) * smooth(y, 4, 32)
    if key == "0102052":
        side *= 1 - smooth(ax, 32, 63) * smooth(y, 8, 31)
    return side


def blank(x, y):
    # Empty the captured eye openings and lipstick gap. The rig will draw its
    # own iris, tear line, lid fold, eyelashes and oral cavity inside the margins.
    ax = np.abs(x)
    cx = (ax - 34.8) / 15.6
    cy = y + 1.7 - 0.66 * cx
    depth = np.where(cy > 0, 6.95, 6.8)
    eye = 1 - smooth(cx**2 + (cy / depth) ** 2, 0.77, 1.32)
    return eye.astype("f")


def neutralize(c, z, v, x, y, s):
    # Robustly fit smooth lighting as a function of surface orientation.
    # Limit the correction near openings and retain local albedo and redness.
    r = blur(z, 2.36 * s)
    t = x / R
    dy, dx = np.gradient(r)
    tx = -np.clip(dx * s * R / np.maximum(71, r), -1.6, 1.6)
    ty = np.clip(dy * s, -1.6, 1.6)
    normaliser = 1.0 / np.sqrt(1 + tx * tx + ty * ty)
    nx = normaliser * (np.sin(t) + np.cos(t) * tx)
    ny = normaliser * ty
    nz = normaliser * (np.cos(t) - np.sin(t) * tx)
    ax = np.abs(x)
    shade = np.log2((c.astype(np.float32) + 14) / 200) * 2.34
    valid = (v > 0.62) & (
        ((y > -60) & (y < -16) & (ax > 22))
        | ((y > 26) & (y < 49))
        | ((y < -88) & (y > -101) & (ax < 42))
        | ((ax > 57) & (y < 20) & (y > -60))
    )
    patch = (ax > 31) & (ax < 53) & (y > -43) & (y < -19)
    luma = (shade[:, :, 0] + 2 * shade[:, :, 1] + shade[:, :, 2]) * 0.25
    m = np.median(luma[patch])
    mask = valid & (abs(luma - m) < 0.8)
    sel = np.flatnonzero(mask.ravel())[::36]
    a = [nx, ny, nz - 1, x / 72, y / 80]
    A = np.column_stack([v.ravel()[sel] for v in a] + [np.ones(len(sel))])
    b = luma.ravel()[sel] - m
    weights = np.ones_like(b)
    for _ in range(4):
        coeff = np.linalg.solve(
            A.T @ (A * weights[:, None]) + np.diag([0.03, 0.04, 0.04, 0.095, 0.09, 0.01]) * len(sel),
            A.T @ (b * weights),
        )
        weights = 1 / (1 + ((A @ coeff - b) / 0.21) ** 2)
    light = sum(np.float32(k) * v for k, v in zip(coeff, a))
    light = np.clip(light, -0.38, 0.31)
    shade -= light[:, :, None] * 0.87
    reference = np.median(shade[patch], axis=0)
    shade -= reference
    return shade


def register(key, n=1024):
    color, z = project(key)
    c = cv.resize(color, (n, n), interpolation=cv.INTER_AREA)
    z = cv.resize(z, (n, n), interpolation=cv.INTER_AREA)
    x, y, s = uv(n)
    ax = abs(x)
    v = useful(key, x, y)
    sh = neutralize(c, z, v, x, y, s)
    eye = blank(x, y)
    sealed = bell(y + 70.98 + 0.62 * np.cos(x * 0.175), 1.32) * (1 - smooth(ax, 13, 22))
    if key == "0028058":
        sealed = np.maximum(sealed, 0.96 * bell(y + 71, 1.86) * bell(x, 12))
    if key == "0015054":
        # Remove the lateral eyeliner wing.
        wing = np.maximum(0, smooth(ax, 43, 48) - smooth(ax, 54, 59)) * bell(y - 1.5, 3.8)
        eye = np.maximum(eye, wing * 0.99)
    hair = bell(y - 15.1 + 0.0084 * (ax - 37) ** 2, 4.3) * (1 - smooth(ax, 48, 61)) * smooth(ax, 8, 18)
    fold = bell(y + 2, 12) * bell(ax - 34.5, 17.2)
    verm = bell(y + 71, 9.6) * bell(x, 19)
    naris = bell(y + 44, 3.3) * bell(ax - 9, 4.4)
    water = bell(y + 71, 2.3) * bell(x, 17.2)
    luminance = np.mean(sh, axis=2)
    mid = blur(luminance, 2.25 * s)
    fine = blur(luminance, 0.46 * s)
    grain = luminance - fine
    # Estimate surface height in millimetres from a spatial band of scan
    # relief and achromatic residuals. Use little of the latter at dark
    # spots or in a shadow. The samples do not contain measured roughness.
    avg = blur(z, 0.48 * s)
    coarse = blur(z, 1.62 * s)
    relief = np.clip(avg - coarse, -0.39, 0.39)
    detail = np.clip(fine - mid, -0.54, 0.42)
    height = 0.20 * relief + 0.20 * np.clip(grain, -0.20, 0.20) + 0.10 * detail
    height *= 1 - np.maximum.reduce((eye, water, 0.8 * hair, naris))
    height *= v
    oil = 0.24 * bell(x, 14) * bell(y + 20, 41) + 0.14 * bell(x, 37) * bell(y - 35, 30) + 0.36 * verm
    gloss = 0.41 + 0.42 * np.clip(grain * 2, -0.3, 0.4) + 0.24 * detail + 0.82 * oil - 0.16 * fold
    # Normalize coarse reflectance before lifting the frequency band that
    # survives the area filter and mip chain at human viewing distance.
    sh = np.clip(sh, -2.5, 1.22)
    sh += np.clip(grain * 1.35 + detail * 0.19, -0.22, 0.21)[:, :, None]
    # Attenuate broad cast shading while retaining local coloration.
    macro = blur(sh, 10 * s)
    gray = macro.mean(axis=2)
    sh -= 0.57 * gray[:, :, None] + 0.19 * (macro - gray[:, :, None])
    if key in ["0102052", "0161015", "0042018"]:
        sh -= 0.17 * gray[:, :, None]
    sh *= 1.0 - 0.27 * fold[:, :, None]
    sh *= 1.0 - 0.5 * hair[:, :, None]
    sh *= 1.0 - 0.37 * verm[:, :, None]
    sh *= 1.0 - 0.28 * naris[:, :, None]
    if key == "0015054":
        sh *= 1.0 - 0.39 * verm[:, :, None]
    noeye = 1 - smooth(((ax - 34.8) / 15.55) ** 2 + ((y + 1.68) / 7.0) ** 2, 0.82, 1.60)
    eye = np.maximum(noeye, eye)
    eye_tint = np.float32([-0.36, -0.51, -0.58]) * fold[:, :, None]
    sh = sh * (1.0 - eye[:, :, None]) + eye_tint * eye[:, :, None]
    sh = (
        sh * (1.0 - 0.75 * sealed[:, :, None])
        + np.array([-0.47, -0.76, -0.71], np.float32) * 0.75 * sealed[:, :, None]
    )
    # Limit dark lip corners to the lips. Zero in log space is neutral.
    sh *= v[:, :, None]
    return np.dstack([sh, height, gloss]).astype(np.float32)


def write(name, array, quality):
    path = assets / (name + ".webp")
    mat = np.clip(np.rint(array), 0, 255).astype(np.uint8)
    Image.fromarray(mat).save(path, method=5, quality=quality)
    dec = cv.imread(str(path))[:, :, ::-1].astype(np.float32)
    print(
        name,
        array.shape,
        path.stat().st_size,
        "RMS",
        np.mean((dec - mat.astype(np.float32)) ** 2, axis=(0, 1)) ** 0.5,
        flush=True,
    )


def pack(n=1024):
    c = np.zeros((n * 2, n * 4, 3), dtype=np.float32)
    detail = c.copy()
    refs = [np.load(f"cache/{key}-mat.npy") for key in sources]
    for i, weights in enumerate(blends):
        assert abs(sum(weights) - 1) < 1.0e-7
        v = sum(data * w for data, w in zip(refs, weights) if w)
        # Recover the energy of fine wrinkles and pores after mixing faces.
        f = (sum(w * w for w in weights)) ** (-0.5)
        v[:, :, :3] += (v[:, :, :3] - blur(v[:, :, :3], 4)) * (f - 0.86)
        v[:, :, 3] *= f
        v = cv.resize(v, (n, n), interpolation=cv.INTER_AREA) if n != 1024 else v
        y, x = (i // 4) * n, (i % 4) * n
        im = c[y : y + n, x : x + n]
        im[:] = 128 + 57 * v[:, :, :3]
        # Green carries the height at +-0.28mm, duplicated into red and
        # blue so chroma decimation cannot destroy millimetre-scale detail.
        layer = detail[y : y + n, x : x + n]
        h = v[:, :, 3] * 457
        g = (v[:, :, 4] - 0.42) * 152
        layer[:, :, 0] = 127 + h - 0.4 * g
        layer[:, :, 1] = 127 + h - 0.4 * g
        layer[:, :, 2] = 127 + h + 0.6 * g
    write("portraits", c, 93)
    write("portraits-detail", detail, 87)


# Sample the scan at each landmark-aligned point on the bind surface.
# Index by the same surface points on both body types and all expressions.
n = 624


def aligned(key):
    g = grid(n)
    ij = warp(key, n) if key != "xyz" else g
    sx = ij[:, :, 0] / 3 - half
    sy = top - ij[:, :, 1] / 3
    r = np.load("cache/" + key + "-radius.npy")
    z = cv.remap(r, ij * (len(r) / n), None, cv.INTER_LINEAR)
    return np.dstack((np.sin(sx / R) * z, sy, np.cos(sx / R) * z - back))


def gender_diffs():
    rest, data = surface_of_rig()
    f = data["faces"]
    v = polar(rest)
    v[:, :2] = (v[:, :2] * [1, -1] + [half, top]) * 3
    ok = np.all(np.abs(v[f, 0] - n * 0.5) < n * 0.64, axis=1)
    i, b = raster(f[ok], v, n, n)
    same = data["offsets"]
    return interp(i, b, f[ok], same)


def shift_fields():
    base = aligned("xyz")
    male = gender_diffs()
    x, y, s = uv(n)
    ax = np.abs(x)
    shifts = []
    for k in sources:
        o = aligned(k)
        diff = o - base
        conf = useful(k, x, y) * smooth(base[:, :, 2], 38, 64) * smooth(o[:, :, 2], 38, 67)
        diff *= conf[:, :, None]
        shifts.append(diff)
    # Average positions in the same frame. Suppress depth jumps at eye
    # openings and nostrils where the capture and live meshes have
    # different topology.
    for i, weights in enumerate(blends):
        diff = sum(w * delta for w, delta in zip(weights, shifts) if w)
        if i >= 4:
            diff -= male
        clip = np.array([7.0, 8.0, 7.0], dtype=np.float32)
        diff = np.tanh(diff / clip) * clip
        eye = 1 - smooth(((ax - 34) / 18.5) ** 2 + ((y + 2) / 10.1) ** 2, 0.68, 2.98)
        rim = 1 - smooth(((ax - 34) / 25.2) ** 2 + ((y + 2) / 15.4) ** 2, 0.80, 2.8)
        lips = 1 - smooth((x / 22.0) ** 2 + ((y + 71) / 12.0) ** 2, 0.6, 2.53)
        seam = bell(y + 71, 4.5) * bell(x, 18)
        nose = 1 - smooth((x / 20) ** 2 + ((y + 31) / 20) ** 2, 0.74, 1.24)
        # Normalized splatting skips discontinuities inside the eye, mouth,
        # and nose but keeps the original surface on their boundaries.
        pores = bell(y + 44, 3.2) * bell(ax - 8, 5.1)
        precision = (1.0 - eye) * (1.0 - 0.85 * pores) * (1.0 - 0.92 * seam)

        def soft(sigma, diff=diff, precision=precision):
            return (
                blur(diff * precision[:, :, None], sigma * s)
                / np.maximum(0.01, blur(precision, sigma * s))[:, :, None]
            )

        broad = soft(5.4)
        fine = soft(1.95)
        depth = (0.44 + 0.34 * nose - 0.29 * rim - 0.28 * lips)[:, :, None]
        delta = broad * (1.0 - depth) + fine * depth
        delta *= np.array([0.87, 0.78, 0.88], dtype=np.float32)
        delta *= (1.0 - eye)[:, :, None]
        delta *= (1.0 - rim * 0.34)[:, :, None]
        delta[:, :, 0] *= 1.0 - 0.37 * lips
        delta[:, :, 1] *= 1.0 - 0.68 * lips
        delta[:, :, 2] *= 1.0 - 0.72 * lips
        # Finish outside the active skin. No influence at the ear shell,
        # neck insertion or hair cap.
        cut = (1.0 - smooth(ax, 68, 96)) * (1.0 - smooth(y, 24, 52)) * smooth(y, -126, -95)
        delta *= cut[:, :, None]
        yield delta


def forms():
    v, _ = surface_of_rig()
    uvw = polar(v)
    xy = np.float32((uvw[:, :2] * [1, -1] + [half, top]) * 3).reshape(-1, 1, 2)
    mask = (smooth(v[:, 2], 40, 65) * smooth(v[:, 1], -129, -105)).astype("f")
    for field in shift_fields():
        offset = cv.remap(field, xy, None, cv.INTER_LINEAR)[:, 0]
        offset *= mask[:, None]
        yield offset


def store(path, forms):
    offsets, b = [], bytearray()
    for k, delta in enumerate(forms):
        vals = np.round(delta * 100).astype(np.int16)
        ids = np.flatnonzero((vals != 0).any(1))
        assert ids.max() < 32768
        rows = np.column_stack([ids, vals[ids]]).astype("<i2")
        assert abs(rows[:, 1:]).max() < 1000
        offsets.append(
            {"name": "surface:" + str(k), "type": "Int16Array", "length": rows.size, "offset": len(b)}
        )
        b.extend(rows.tobytes())
        print(k, len(ids), delta.min(0).round(2), delta.max(0).round(2), flush=True)
    _, d = surface_of_rig()
    header = json.dumps(
        {
            "format": "npc-portraits-1",
            "unit": 100000,
            "vertices": len(d["faces"]),
            "skin": len(vals),
            "blocks": offsets,
        },
        separators=(",", ":"),
    ).encode()
    data = b"NPCB" + struct.pack("<I", len(header)) + header + b"\0" * (-len(header) % 4) + b
    path.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))


# Projection centres in metres, rotation around the vertical in degrees.
knuckles = {
    "0040037": (-0.245, 0.900, -0.219236, 123),
    "0015054": (-0.152, 0.810, -0.140865, 105),
    "0112044": (-0.166, 0.825, 0.034410, 0),
}


def back_of_hand(key, side=920):
    x, y, z, azimuth = knuckles[key]
    prep(key, hand=True)
    data = np.load(head(key))
    relative = data["points"] - [x, y, z]
    faces = data["faces"]
    keep = np.all((np.linalg.norm(relative, axis=1) < 0.128)[faces], axis=1)
    indices, local = np.unique(faces[keep].ravel(), return_inverse=True)
    model = Rotation.from_euler("y", azimuth, degrees=True).apply(relative[indices])
    model[:, :2] = model[:, :2] * [side / 0.212, -side / 0.212] + side / 2
    ids, hits = raster(local.reshape(-1, 3), model, side, side)
    patch = colors(ids, hits, data["ft"][keep], data["uv"], diffuse(key))
    return patch, hits[:, :, 2] * 1000, ids != -1


# Palmar creases and fingerprints are procedural. The scan channels come
# from the backs of clothed adults' hands, excluding cuffs and objects.
# Rows in the wrist frame give radial-to-ulnar landmarks in millimetres.
back_points = [
    (-32, 9),
    (-11, 9),
    (11, 9),
    (32, 9),
    (-35, 53),
    (-12, 53),
    (12, 53),
    (35, 53),
    (-26.3, 104),
    (0, 103),
    (19.5, 97.3),
    (38.2, 87.8),
    (-28.2, 118),
    (2.3, 119),
    (24, 111),
    (42.5, 97),
]
hand_points = {
    "0040037": [
        (169, 97),
        (217, 112),
        (267, 132),
        (318, 146),
        (134, 165),
        (187, 181),
        (245, 199),
        (301, 204),
        (121, 252),
        (167, 254),
        (220, 258),
        (266, 266),
        (113, 304),
        (166, 307),
        (217, 301),
        (262, 299),
    ],
    "0015054": [
        (210, 17),
        (240, 38),
        (275, 54),
        (309, 71),
        (171, 98),
        (214, 110),
        (261, 118),
        (311, 126),
        (171, 191),
        (220, 197),
        (262, 193),
        (297, 184),
        (171, 231),
        (215, 237),
        (259, 228),
        (294, 212),
    ],
    "0112044": [
        (224, 116),
        (273, 124),
        (316, 133),
        (352, 139),
        (182, 192),
        (228, 203),
        (280, 217),
        (329, 220),
        (178, 261),
        (226, 266),
        (266, 267),
        (306, 267),
        (164, 296),
        (219, 308),
        (263, 305),
        (302, 301),
    ],
}
# Centre and projected longitudinal axis of the proximal knuckles.
fold_points = {
    "0040037": [(109, 349, -0.01, 16), (159, 374, -0.07, 17), (210, 351, -0.09, 16), (259, 339, -0.24, 14)],
    "0015054": [(172, 278, 0.04, 15), (211, 284, -0.04, 16), (254, 276, -0.05, 14), (291, 258, -0.2, 11)],
}


def back_map(key, scan, n=512):
    points = np.array(hand_points[key], float) * 2 + [60, 80]
    # Interpolate slowly varying warp coefficients on a coarse lattice,
    # then resample the full resolution scan once.
    projector = RBFInterpolator(back_points, points, smoothing=7)
    lattice = grid(65) * 2 - [56, 0]
    coords = projector(lattice.reshape(-1, 2)).reshape(lattice.shape).astype(np.float32)
    q = (grid(n) + 0.5) * (128 / n)
    pixels = cv.remap(coords, q * 0.5, None, cv.INTER_CUBIC, borderMode=cv.BORDER_REPLICATE)
    back = grain_map(scan, pixels, n / 128)
    folds = None
    if key in fold_points:
        w = n // 2
        u, v = np.moveaxis(((grid(w) + 0.5) / w - 0.5) * 24, 2, 0)
        tiles = []
        for x, y, slope, width in fold_points[key]:
            scale = width / 7.5
            px = x + (u + slope * v) * scale
            py = y + (v - slope * u) * scale
            points = np.stack([px * 2 + 60, py * 2 + 80], 2).astype(np.float32)
            tiles.append(grain_map(scan, points, w / 24, True))
        folds = np.hstack(tiles)
    return back, folds


def grain_map(scan, pixels, density, joint=False):
    c, z, valid = scan
    color = cv.remap(c, pixels, None, cv.INTER_LINEAR).astype(np.float32)
    r, g, b = np.moveaxis(color, 2, 0)
    depth = cv.remap(z, pixels, None, cv.INTER_LINEAR)
    skin = (r > 122) & (r > 1.105 * b) & (r > 1.024 * g)
    skin &= cv.remap(valid.astype(np.uint8), pixels, None, cv.INTER_NEAREST) != 0
    # A fold or occluding corner in the depth map should not become a
    # bump on someone else's finger. Reject the neighbourhood of each.
    edge = np.hypot(*np.gradient(depth)) * density
    mask = (skin & (edge < 1.58)).astype(np.float32)

    def filtered(a, sigma):
        radius = density * sigma
        return blur(a * mask, radius) / np.maximum(0.001, blur(mask, radius))

    distance = cv.distanceTransform(mask.astype(np.uint8), cv.DIST_L2, 5)
    fade = smooth(distance / density, 0.7, 2.3 if joint else 4.4)
    lum = np.log(np.maximum(1, 0.23 * r + 0.61 * g + 0.16 * b))
    red = np.log(np.maximum(1, r)) - np.log(np.maximum(1, g))
    blotch = filtered(red, 0.59) - filtered(red, 3.4 if joint else 8.6)
    fine = lum - filtered(lum, 0.9)
    contrast = lum - filtered(lum, 3.45 if joint else 8.4)
    relief = filtered(depth, 0.57) - filtered(depth, 1.74 if joint else 3)
    relief = np.clip(relief, -0.66, 0.66) + np.clip(fine * 2.07, -0.17, 0.17)
    return np.stack([blotch, 0.76 * fine + 0.72 * contrast, relief], 2) * fade[:, :, None]


def pack_hands(render):
    backs, folds = [], []
    for key in knuckles:
        b, joints = back_map(key, render(key))
        backs.append(b)
        if joints is not None:
            folds.append(joints)
    a, b, c = backs
    # Composite in the same wrist frame. The shader interpolates variants
    # with age and uses the four lower panels for individual knuckles.
    upper = np.hstack([0.27 * a + 0.70 * b + 0.24 * c, 0.83 * a + 0.21 * b + 0.33 * c])
    lower = 0.69 * folds[0] + 0.43 * folds[1]
    fields = np.vstack([upper, lower])
    write("knuckles", 128 + fields * [1110, 671, 139], 95)


# Axis knots in measured millimetres. Columns are height, lateral centre,
# depth centre, nominal radius. Camera longitude starts at the joint front.
legs = {
    "light": (
        "0015087",
        158,
        1,
        [
            [105, 265, 91, 34],
            [190, 247, 95, 40],
            [320, 209, 107, 61],
            [430, 193, 105, 56],
            [500, 185, 86, 63],
            [575, 181, 78, 69],
            [665, 169, 74, 82],
            [722, 163, 64, 90],
        ],
    ),
    "tan": (
        "0015087",
        202,
        -1,
        [
            [100, -179, 87, 37],
            [190, -157, 79, 41],
            [320, -125, 76, 58],
            [430, -77, 39, 62],
            [500, -45, 26, 66],
            [575, -14, -4, 76],
            [665, 12, -21, 87],
            [715, 22, -36, 90],
        ],
    ),
    "deep": (
        "0102052",
        171,
        1,
        [
            [104, 55, 108, 31],
            [190, 68, 111, 39],
            [320, 86, 109, 55],
            [430, 100, 119, 58],
            [500, 90, 91, 63],
            [575, 100, 84, 69],
            [665, 88, 61, 91],
            [770, 69, 63, 99],
        ],
    ),
    "warm": (
        "0102052",
        185,
        -1,
        [
            [104, -174, -95, 34],
            [190, -153, -107, 40],
            [320, -128, -111, 54],
            [430, -105, -118, 61],
            [500, -73, -130, 65],
            [575, -52, -111, 76],
            [665, -54, -67, 88],
            [780, -75, -59, 98],
        ],
    ),
}


def wrap(data, tex, pos, mask, w, h):
    # Reject triangles belonging to an adjacent limb and the seam of
    # the cylinder. Duplicate the seam triangles across the wrap.
    f = data["faces"]
    valid = mask[f].all(axis=1)
    faces = f[valid]
    texid = data["ft"][valid]
    mapped = pos[faces].copy()
    edge = np.ptp(mapped[:, :, 0], axis=1) > 0.5
    other = mapped[edge].copy()
    other[:, :, 0] += other[:, :, 0] < 0.5
    mapped[edge] = other
    other[:, :, 0] -= 1
    vertices = np.concatenate((mapped, other), axis=0).reshape(-1, 3)
    ft = np.concatenate((texid, texid[edge]), axis=0)
    vertices[:, :2] = vertices[:, :2] * [w, h] - 0.5
    ids, out = raster(np.arange(len(vertices), dtype=np.int32).reshape(-1, 3), vertices, w, h)
    return colors(ids, out, ft, data["uv"], tex), np.where(ids >= 0, out[:, :, 2], np.nan)


def leg_coords(points, angle, side, knots, lo=100, hi=760):
    x, y, z = points.T * 1e3
    knots = np.array(knots, float)
    cx, cz, r = PchipInterpolator(knots[:, 0], knots[:, 1:])(np.clip(y, knots[0, 0], knots[-1, 0])).T
    d = np.hypot(x - cx, z - cz)
    a = side * (np.arctan2(x - cx, z - cz) - np.radians(angle))
    mask = (y > lo - 20) & (y < hi + 20) & (d < r * 1.38) & (d > r * 0.55)
    return np.stack([(0.5 + a / (2 * np.pi)) % 1, (hi - y) / (hi - lo), -d], axis=-1), mask


# Shoulder, elbow and wrist in object space. The final landmark defines
# the direction of the bend for arms scanned close to full extension.
arms = {
    "lean": ("0081074", 1, [[128, 1391, 154], [308, 1193, 218], [141, 1047, 161]]),
    "slim": ("0081074", -1, [[-244, 1390, 97], [-424, 1209, 125], [-239, 1069, 80]]),
    "sun": ("0040086", 1, [[255, 1490, 98], [313, 1203, 141], [413, 941, 202]], [0.12, 0, -1]),
    "shade": ("0040086", -1, [[-172, 1490, -23], [-207, 1201, -29], [-183, 926, -117]], [0.25, 0, -1]),
}


def unit(v):
    return v / np.maximum(1e-5, np.linalg.norm(v, axis=-1, keepdims=True))


def arm_axes(knots, front=None):
    a, o, b = np.array(knots, float)
    u, v = unit(o - a), unit(b - o)
    axis = unit(u + v)
    up = unit(v - u) if front is None else unit(front)
    lateral = unit(np.cross(axis, up))
    return o, u, v, axis, lateral, 255 / np.linalg.norm(o - a), 250 / np.linalg.norm(b - o)


def arm_coords(points, side, knots, front=None):
    o, u, v, axis, lateral, top, bottom = arm_axes(knots, front)
    q = points * 1e3 - o
    h = q @ axis
    t = smooth(h, -79, 79)
    along = (1 - t) * (q @ u) + t * (q @ v)
    offset = q - np.where((h < 0)[:, None], u, v) * along[:, None]
    dx = np.sum(offset * lateral, axis=-1) * side
    dz = np.sum(offset * np.cross(lateral, unit(u + (v - u) * t[:, None])), axis=-1)
    distance = along * np.where(h < 0, top, bottom)
    if front is None:
        dz += np.interp(
            distance,
            [-225, -85, -38, 39, 85, 145, 221],
            [0, 0, 0, 6, 17, 21, 14] if side > 0 else [3, 16, 18, 15, 19, 20, 16],
        )
        dx -= np.interp(distance, [-225, -74, 60, 208], [1, -2, 3, 4] if side > 0 else [7, 0, -6, -10])
    r = np.hypot(dx, dz)
    w = 54 + 8 * smooth(-distance, 100, 219) - 23 * smooth(distance, 87, 229)
    a = 0.5 + np.arctan2(dx, dz) / (2 * np.pi)
    mask = (distance > -268) & (distance < 275) & (r < 1.44 * w) & (r > 0.42 * w)
    return np.stack([a, (distance + 255) / 510, -r], axis=-1), mask


waists = {
    "ribs": (
        "0015087",
        122,
        1,
        [
            [922, 91, 2, 149],
            [980, 109, -7, 122],
            [1020, 109, -23, 115],
            [1060, 97, -34, 108],
            [1100, 85, -34, 112],
            [1140, 76, -38, 122],
            [1180, 72, -37, 124],
            [1220, 64, -42, 137],
        ],
    ),
    "belt": (
        "0081074",
        192,
        1,
        [
            [970, -66, 96, 125],
            [1020, -62, 80, 122],
            [1060, -56, 74, 116],
            [1100, -47, 75, 117],
            [1140, -42, 72, 112],
            [1180, -42, 90, 124],
            [1220, -43, 101, 130],
            [1260, -45, 88, 132],
        ],
    ),
}


def limb_charts():
    # Read each high resolution scan once, producing only local
    # cylindrical patches. Store source radial distances in millimetres.
    charts = [
        (legs, leg_coords, 1024, 1600, {}),
        (arms, arm_coords, 840, 1280, {}),
        (waists, leg_coords, 2304, 814, {"lo": 946, "hi": 1236}),
    ]
    for key in limb_keys():
        prep(key, body=True)
        with np.load(head(key)) as scan:
            data = dict(scan)
        tex = diffuse(key)
        for table, coords, w, h, kw in charts:
            for name, (subject, *params) in table.items():
                if key != subject:
                    continue
                pos, mask = coords(data["points"], *params, **kw)
                rgb, r = wrap(data, tex, pos, mask, w, h)
                np.savez(Path("cache", name + ".npz"), rgb=rgb, r=-r)
        del data, tex


def limb_keys():
    return sorted({value[0] for chart in (legs, arms, waists) for value in chart.values()})


def limb_chart(name):
    with np.load(Path("cache", name + ".npz")) as chart:
        return chart["rgb"], chart["r"]


def field_of(c, r, pixels, weight):
    # Filter across the back seam. Reduce weight near holes, hard scan
    # boundaries and high-contrast features outside the skin envelope.
    pad = 152

    def extend(a):
        return np.concatenate((a[:, -pad:], a, a[:, :pad]), axis=1)

    y = np.log(np.maximum(c.astype(np.float32), 20))
    luminance = y.mean(axis=2)
    red = y[:, :, 0] - 0.76 * y[:, :, 1] - 0.24 * y[:, :, 2]
    valid = (c[:, :, 0].astype(float) > c[:, :, 2] * 1.05) & np.isfinite(r) & (c.min(axis=2) > 29)
    gate = extend((valid & (weight > 0.025)).astype(np.uint8))
    density = cv.distanceTransform(gate, cv.DIST_L2, 5)
    go = gate.astype(np.float32)

    def low(a, width):
        b = blur(extend(np.nan_to_num(a)) * go, width * pixels)
        return (b / np.maximum(0.011, blur(go, width * pixels)))[:, pad:-pad]

    fade = weight * smooth(density[:, pad:-pad], 0.51 * pixels, 7 * pixels)
    rosy = low(red, 0.75) - low(red, 24)
    fine = luminance - low(luminance, 1.26)
    broad = low(luminance, 0.61) - low(luminance, 12)
    radius = low(r, 0.83)
    relief = 0.68 * (radius - low(r, 4.3)) + 0.15 * (radius - low(r, 13))
    relief = np.clip(relief, -1.5, 1.5)
    grain = np.clip(fine, -0.095, 0.097) + 0.72 * np.clip(broad, -0.119, 0.123)
    data = np.stack([np.clip(rosy, -0.065, 0.061), grain, relief], axis=-1)
    return (data * fade[:, :, None]).astype(np.float32)


def chart_grid(w, h):
    return np.meshgrid((np.arange(w, dtype="f") + 0.5) / w, (np.arange(h, dtype="f") + 0.5) / h)


def place_chart(data, u, v):
    h, w = data.shape[:2]
    xy = np.stack([(u % 1) * w - 0.5, v * h - 0.5], axis=-1).astype(np.float32)
    return cv.remap(data, xy, None, cv.INTER_CUBIC, borderMode=cv.BORDER_WRAP)


def around(a, center, width):
    return np.exp(-((((a - center + 0.5) % 1 - 0.5) / width) ** 2))


def leg_tile(name):
    rgb, r = limb_chart(name)
    level, xshift, factor, limit = {
        "light": (470, -0.051, 0.92, 673),
        "tan": (438, 0.079, 0.889, 653),
        "deep": (476, 0.026, 0.937, 648),
        "warm": (484, -0.023, 0.978, 674),
    }[name]
    u, v = chart_grid(1024, 1600)
    y = 760 - v * 660
    weight = smooth(y, 164, 201) * (1 - smooth(y, limit - 43, limit))
    if name == "deep":
        # Exclude the small reflective mark above the right kneecap.
        weight *= 1 - around(u, 0.522, 0.031) * np.exp(-(((y - 514) / 23) ** 2))
        weight *= 1 - 0.7 * around(u, 0.514, 0.016) * smooth(y, 201, 365)
    if name == "warm":
        weight *= 1 - 0.84 * around(u, 0.466, 0.022) * smooth(y, 184, 221)
    values = field_of(rgb, r, 2.48, weight)
    u, v = chart_grid(1024, 1024)
    at = level + factor * (718 - 535 * v - 514)
    return place_chart(values, u + xshift, (760 - at) / 660)


def arm_tile(name):
    rgb, r = limb_chart(name)
    u, v = chart_grid(840, 1280)
    bent = name in ("lean", "slim")
    weight = smooth(v, 0.033, 0.122) * (1 - smooth(v, 0.866, 0.966))
    if name == "slim":
        # Mask a mark, a projection boundary and the band at the wrist.
        weight *= 1 - smooth(v, 0.863, 0.929)
        weight *= smooth(np.hypot((u - 0.321) / 0.146, (v - 0.291) / 0.147), 1.0, 1.33)
    if not bent:
        # Omit sleeves and the overlap near the side of the chest.
        weight *= smooth(v, 0.36, 0.445)
        weight *= 1 - 0.9 * around(u, 0.233, 0.141) * (1 - smooth(v, 0.41, 0.66))
    if bent:
        # Mask ambiguous pixels on the concave side of the sharp bend
        # and the transition to the shoulder.
        weight *= 1 - 0.95 * around(u, 0.5, 0.13) * (1 - smooth(v, 0.18, 0.27))
        weight *= 1 - (1 - around(u, 0.5, 0.137)) * np.exp(-(((v - 0.5) / 0.032) ** 2))
        weight *= 1 - 0.65 * around(u, 0.5, 0.049) * (1 - smooth(v, 0.32, 0.47))
    values = field_of(rgb, r, 2.52, weight)
    u, v = chart_grid(1024, 720)
    shift = {"lean": 0.012, "slim": -0.021, "sun": 0.006, "shade": 0.009}[name]
    return place_chart(values, u + shift, v)


def waist_tile(name):
    rgb, r = limb_chart(name)
    # The source tops and waistbands curve around two different poses.
    # Trace the available skin before resampling into the common interval.
    if name == "ribs":
        upper = [
            166,
            165,
            164,
            159,
            148,
            131,
            116,
            109,
            109,
            111,
            116,
            125,
            136,
            146,
            157,
            168,
            174,
            175,
            172,
            167,
            166,
        ]
        lower = [
            226,
            218,
            211,
            198,
            190,
            189,
            199,
            216,
            230,
            243,
            252,
            262,
            267,
            266,
            255,
            247,
            242,
            238,
            236,
            233,
            226,
        ]
    else:
        upper = [78, 80, 78, 76, 75, 71, 65, 59, 55, 55, 58, 62, 68, 72, 74, 75, 77, 80, 83, 81, 78]
        lower = [
            145,
            148,
            150,
            153,
            155,
            157,
            160,
            164,
            163,
            158,
            152,
            144,
            134,
            122,
            117,
            116,
            118,
            124,
            134,
            140,
            145,
        ]

    def limits(x):
        return tuple(np.interp(x, np.linspace(0, 1, len(row)), row) / 303 for row in (upper, lower))

    u, v = chart_grid(2304, 814)
    lo, hi = limits(u)
    fade = smooth(v - lo, 0.009, 0.04) * smooth(hi - v, 0.008, 0.036)
    if name == "ribs":
        # The rig supplies the depth and occlusion of the navel.
        fade *= smooth(np.hypot((u - 0.487) / 0.021, (v - 0.764) / 0.043), 0.83, 1.53)
    data = field_of(rgb, r, 2.78, fade)
    # Keep the underlying abdominal form and limit residual relief to
    # local changes. A waist twist belongs to the rig, not the texture.
    data[:, :, 2] -= blur(data[:, :, 2], 16)
    u, v = chart_grid(2048, 304)
    u = (u + (-0.012 if name == "ribs" else 0.069)) % 1
    lo, hi = limits(u)
    return place_chart(data, u, lo + (hi - lo) * (0.041 + 0.921 * v))


# Leave 16 wrapped texels either side of each longitude range so
# bilinear and mip filtering read the opposite side of the same limb.
def gutter(data):
    h, w = data.shape[:2]
    v = cv.resize(data, (w - 32, h), interpolation=cv.INTER_AREA)
    return np.concatenate((v[:, -16:], v, v[:, :16]), axis=1)


def pack_limbs():
    a, b, c, d = [leg_tile(k) for k in ("light", "tan", "deep", "warm")]
    legs = np.hstack(
        (gutter(0.74 * a + 0.39 * b + 0.14 * d), gutter(0.34 * a + 0.21 * b + 0.55 * c + 0.43 * d))
    )
    e, f, g, h = [arm_tile(k) for k in ("lean", "slim", "sun", "shade")]
    arms = np.hstack(
        (gutter(0.72 * e + 0.41 * f + 0.19 * g), gutter(0.43 * e + 0.52 * f + 0.36 * g + 0.54 * h))
    )
    mid = gutter(0.73 * waist_tile("ribs") + 0.52 * waist_tile("belt"))
    for name, chart in (("legs", legs), ("arms", arms), ("mid", mid)):
        print(name, np.round(chart.std(axis=(0, 1)), 5), flush=True)
    fields = np.vstack([legs, arms, mid])
    # R, G and B store local redness, log luminance, and signed
    # millimetres of radial relief. The renderer decodes before use.
    write("limbs", 128 + np.clip(fields * [1820, 642, 69], -126, 126), 87)


def build(scans, hands_only=False, limbs_only=False):
    global _raster
    required = set(knuckles) if hands_only else set(limb_keys())
    if not hands_only and not limbs_only:
        required.update(knuckles)
        required.update(sources)
    verify(scans, required)
    with TemporaryDirectory() as work:
        old = Path.cwd()
        try:
            os.chdir(work)
            Path("cache").mkdir()
            _raster = kernel()
            if not hands_only:
                limb_charts()
                pack_limbs()
                if limbs_only:
                    return
            pack_hands(back_of_hand)
            if hands_only:
                return
            chart("xyz")
            for scan in sources:
                prep(scan)
                chart(scan)
                np.save("cache/" + scan + "-mat.npy", register(scan))
            pack()
            store(assets / "portraits.bin", forms())
        finally:
            os.chdir(old)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    selected = parser.add_mutually_exclusive_group()
    selected.add_argument("--hands-only", action="store_true")
    selected.add_argument("--limbs-only", action="store_true")
    args = parser.parse_args()
    build(args.directory.resolve(), args.hands_only, args.limbs_only)
