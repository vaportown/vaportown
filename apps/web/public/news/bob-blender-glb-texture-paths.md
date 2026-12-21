# Bob 1.0.1 saves texture paths in GLB files for Blender

> You can leave the .pipe file behind for photo textures. Keep it if you want Blender to recreate Bob’s sky or ground.

- Canonical URL: https://vapor.town/news/bob-blender-glb-texture-paths
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-21T00:46:58.586Z
- Discovery channels: X feed
- Reading time: 1 min

---

Bob 1.0.1 stores paths to texture images in a `.glb` file. The images stay separate. When you send a 3D scene to someone using Bob’s Blender add-on, include the images and preserve the folder structure for relative paths.

[Bob on GitHub release](https://github.com/Bndrwe/bob/releases/tag/v1.0.1) · [How the GLB export changed in version 1.0.1](https://github.com/Bndrwe/bob/pull/92) · [Bob on GitHub documentation](https://github.com/Bndrwe/bob/blob/v1.0.1/tools/blender/README.md)

## How to send the whole scene

By default, `bob eval --out` saves only the last part in a script. Add `--scene` to export every part. In Blender, choose Bob scene from the File menu’s Import list.

With version 1.0, the add-on needed the `.pipe` source file to recover photo textures. It can now read the paths for color, roughness, and bump maps from the GLB’s material data.

[How the GLB export changed in version 1.0.1](https://github.com/Bndrwe/bob/pull/92) · [Bob on GitHub documentation](https://github.com/Bndrwe/bob/blob/v1.0.1/tools/blender/README.md)

## Where Blender looks for the images

Bob’s importer test uses `oak.hdr` for color, `oak_rough.hdr` for roughness, and `oak_bump.hdr` for bumps. For those filenames, putting all three images beside the GLB lets the add-on find them without a `.pipe` file.

[Bob on GitHub documentation](https://github.com/Bndrwe/bob/blob/v1.0.1/tools/blender/README.md) · [A material with three image paths](https://github.com/Bndrwe/bob/blob/v1.0.1/tools/blender/test_import.py) · [How the add-on locates and loads texture files](https://github.com/Bndrwe/bob/blob/v1.0.1/tools/blender/bob_import.py)

## Limits

Keep the matching `.pipe` file beside the GLB if you want the add-on to recreate Bob’s world, ground plane, or render settings.

## Primary sources

- [Bob v1.0.1 release notes](https://github.com/Bndrwe/bob/releases/tag/v1.0.1) · Bob on GitHub · 2026-12-20
- [How the GLB export changed in version 1.0.1](https://github.com/Bndrwe/bob/pull/92) · Bob on GitHub
- [What the Blender add-on reads from each file](https://github.com/Bndrwe/bob/blob/v1.0.1/tools/blender/README.md) · Bob on GitHub
- [A material with three image paths](https://github.com/Bndrwe/bob/blob/v1.0.1/tools/blender/test_import.py) · Bob on GitHub
- [How the add-on locates and loads texture files](https://github.com/Bndrwe/bob/blob/v1.0.1/tools/blender/bob_import.py) · Bob on GitHub

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-21.
