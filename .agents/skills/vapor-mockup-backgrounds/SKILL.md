---
name: vapor-mockup-backgrounds
description: Generate engraved backgrounds for Vapor product mockups with Codex and check window contrast, crops, and download size on vapor.town. Use for the artwork behind the Mac, Rex, Browser, and blog previews.
---

# Vapor mockup backgrounds

Use Codex’s built-in `image_gen` for Vapor artwork. If another harness is working on the page, give the artwork brief and approved references to Codex. Keep generation separate from the site build. Use an external provider only with the person’s permission.

## Capture the starting point

Work from the root of the `vaportown/vaportown` checkout with its pinned Chromium installed. Before replacing any artwork, run the preview and keep the directory it prints. Each run saves a separate set of captures.

```sh
node apps/site/build.mjs
node .agents/skills/vapor-mockup-backgrounds/scripts/preview.mjs
```

## Compose for the visible margins

Open the target page in both themes. Inspect the reference with `view_image` and supply it to Codex as a style reference. If the person gives no reference, use the closest print in `apps/site/public/`. Decode a temporary PNG with Sharp if the tool needs one. Keep private references out of the repository.

Start with this prompt and adapt the crop and light distribution to the window.

> Make a wide 16:9 full-bleed abstract print at the largest native size. Use broken parallel lines of a scientific engraving that split into dashes and curl around irregular pools of ink. Let translucent cobalt, turquoise, and Prussian blue bleed slightly across black hatching and warm ivory paper. Add a few copper threads. Sweep asymmetrical forms into the top and bottom edges. Keep the center quiet and the outer 10% interesting. Preserve the marks at phone size. One opaque print with no text, symbols, faces, scenery, frames, devices, or interface.

- For `eddy.avif`, let a pale plume cross the upper right. Put blue and black pools on the bottom and left. The Browser and blog windows keep dark frames in both themes.
- For `ink.avif`, ask Codex to edit that print. Move the detailed curls to the outer 12% and the left edge. Turn the pale plume blue and leave about two thirds smooth midnight ink. The Mac and Rex windows cover most of the middle.

## Fit the artwork to the page

Keep the original PNGs. From the site root, put working copies named `ink.png` and `eddy.png` in the ignored `apps/site/shots/` folder. Encode the prints you need with the site's Sharp dependency. Check the output sizes after each generation.

```sh
node --input-type=module - <<'JS'
import sharp from 'sharp';
for (const [name, width, quality] of [['ink', 1672, 18], ['eddy', 1376, 23]]) {
  const path = 'apps/site/shots/' + name;
  const info = await sharp(path + '.png').resize({ width, withoutEnlargement: true })
    .avif({ quality, effort: 6, chromaSubsampling: '4:2:0' }).toFile(path + '-preview.avif');
  console.log(name, info.width, info.height, info.size);
}
JS
```

Copy each selected print to the path the site loads. Drop the `-preview` suffix.

```sh
cp apps/site/shots/ink-preview.avif apps/site/public/ink.avif
cp apps/site/shots/eddy-preview.avif apps/site/public/eddy.avif
```

In `apps/site/figures/stage.mjs`, use `cover` and position a distinctive curl inside the narrow crop. Adjust the color under the image with `background-blend-mode: screen` to lift dark ink behind dark windows. Keep the product UI in HTML. Give the menu bar enough opacity for its white icons over the palest ink.

## Check the result

Repeat the build and preview commands above, then run `npm run test:site`.

Compare the PNGs before and after at 390 and 1440 CSS pixels in both themes. The script reports median luminance contrast across each window edge, including shadows. Use 3:1 as a visual target for each median. Inspect individual bright patches too. Check text and icons separately at 4.5:1 or better.

Inspect the 2× captures at full size for smeared lines, ringing, and moiré. If the crop looks soft, try a larger native generation or move detail into the visible margins. Consider upscaling only if a comparison at display size shows more detail without halos. Keep each first visit under 200 kB.

Switch between Window and Menu bar, swipe the phone preview, and block the image request once. Confirm the controls and text stay legible. Report the prompt, selected files, pixel dimensions, bytes, and any weak edges.
