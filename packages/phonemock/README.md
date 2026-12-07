# Phonemock

Phonemock draws iPhone hardware, a status bar and home indicator, a configurable Home Screen, and notifications with app artwork. It also frames real simulator captures in CSS. It has no runtime dependencies.

The frame, display and status bar follow the iPhone 17 Pro measurements used in Textmock. The Home Screen uses Apple’s full-color iOS 26 layout reference, with locally bundled app artwork, Weather and Calendar widgets and a translucent Dock. App events and controls belong to the caller. [Apple’s iOS 26 Home Screen reference](https://www.apple.com/newsroom/2025/06/apple-elevates-the-iphone-experience-with-ios-26/)

## Use it in another project

Build a tarball with `npm ci && npm run build && npm pack` from the standalone repository, then install it with `npm install /path/to/vaportown-phonemock-0.3.0.tgz`. Vapor Town keeps a copy of the source in its npm workspace so public builds can run without private repository credentials.

## Draw a phone

Size the canvas to `PHONE_WIDTH` by `PHONE_HEIGHT` and let CSS scale it to fit. For high-density export, multiply the backing dimensions and scale the drawing context by the same factor.

```ts
import { drawIPhone, getPhoneArtwork, getPhoneWallpaper, PHONE_HEIGHT, PHONE_WIDTH } from "@vaportown/phonemock";

const canvas = document.querySelector("canvas")!;
canvas.width = PHONE_WIDTH;
canvas.height = PHONE_HEIGHT;
const ctx = canvas.getContext("2d")!;

// Paint immediately, then refresh a still canvas when the local images finish decoding.
const paint = () => drawIPhone(ctx, {
  time: "9:41",
  homePage: 0,
  notification: {
    app: "Vapor",
    title: "Your task needs you",
    body: "Sign in on your Mac to continue.",
  },
});
paint();
await Promise.allSettled([getPhoneArtwork()?.decode(), getPhoneWallpaper()?.decode()]);
paint();
```

The default Home Screen includes Weather and Calendar widgets, a dock with Phone, Safari, Messages and Music, and the Vapor app alongside iPhone apps. `homePage` selects a zero-based page. Iterate over `HOME_SCREEN_PAGES` to show all 50 apps. One 1344 × 1008 WebP holds 47 Apple app icons. Clock, Calendar and Vapor use local vector artwork. The Clock hands follow `time`, and Calendar shows the fourth of December on a Friday to match the widget. While either image is loading, or if it fails, the renderer paints the corresponding vector fallback. Animated canvases pick up the artwork on the next frame.

Use `drawAppIcon(ctx, "vapor", x, y, size)` to draw Vapor’s Euler spiral app tile by itself. The package includes the full-bleed 1024 × 1024 RGB artwork at `@vaportown/phonemock/vapor-app-icon.png`. To render a different export size, pass `{ mask: false }` as the sixth argument. Every icon ID and display name is available in `APP_ICONS`. Supply `homeApps` to arrange a custom grid. Use `{ name: "Vapor", icon: "vapor" }` for catalog art or `{ name, symbol, color }` for a custom tile.

Pass `drawApp(ctx)` for custom content in the 402 × 874 point display. Keep content below the 62-point status area and above the bottom gesture indicator. Custom app views show the gesture bar by default. Use `homeIndicatorY` to animate its top edge or pass `null` to hide it. The stock Home Screen displays the Dock at the bottom of the glass. Clear the canvas before drawing the next state so transparent space around the outer frame stays clear.

Use `drawNotification(ctx, message, x, y, width)` to reuse the notification on a Mac desktop or other canvas. Pass an optional `icon` ID on the message to add the corresponding artwork. Vapor notifications use the Vapor icon automatically. The optional final scale adjusts text and height for the target display.

## Artwork sources

The icon sheet combines Apple’s published application icons and the larger iPhone artwork from its US App Store listings. The pinned manifest records the original URL and SHA-256 for every tile. The generator normalizes the opaque tile bounds and writes the sprite coordinates used by the renderer. [Apps by Apple](https://www.apple.com/apps/) · [Source manifest](artwork/sources.txt)

The 804 × 1748 wallpaper is a local WebP of the light blue stock image distributed with iOS 26. The production canvas and Dock sample the same bitmap. [9to5Mac’s original wallpaper download](https://9to5mac.com/2025/06/09/download-the-new-ios-26-wallpapers-now/) · [Wallpaper source and SHA-256](artwork/wallpaper.txt)

Run `python3 artwork/build.py` from the package directory with Pillow installed to verify the source hashes and rebuild both images. Supply a directory as the last argument to retain the originals for offline rebuilds. The bundled Apple artwork remains Apple’s property.

## Frame a screenshot

Import `@vaportown/phonemock/frame.css`. Put the screenshot in `.phonemock-frame-body`, inside `.phonemock-frame`. Use a full-screen simulator capture with system chrome already shown and describe the app in the image's alt text.

```html
<div class="phonemock-frame">
  <div class="phonemock-frame-body">
    <img src="tasks.webp" alt="Vapor for iPhone showing tasks across two Macs">
  </div>
</div>
```
