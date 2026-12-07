# Device artwork

Use `MacMenuBar` inside a positioned desktop illustration and `MacWindowTitleBar` above a window's content. Both come from `@vaportown/mockups/mac-window`, size to their container and paint at the display's pixel density. The desktop canvas uses the same menu templates and window-button geometry through `@vaportown/mockups/macos-chrome`. Supply a concise accessible description on the illustration. [Mac desktop reference and asset sources](mac/README.md)

## Vapor for iPhone

The four 804 × 1748 WebPs depict the homepage's synthetic Fernhill task. The Verify, Teach and Review screens are reconstructions of Vapor’s SwiftUI task detail sheet. Their status, prompt, host, Rex session and actions follow the shipping view. The Resume screen combines synthetic task rows with the native Tasks navigation, host filters and tab bar from the iOS simulator. Phonemock paints the system chrome and hardware around these views. [Vapor iOS task views](https://github.com/vaportown/vapor-mac/blob/d0d3a5680f4f20ddf6b19a0d740b7986194fda8b/Sources/VaporIOS/IOSTasksView.swift)

The two native-resolution images in `apps/web/public/product` come from the Tasks and Pool checkpoints of the `ios-cloud-state-recovery` journey on iPhone 16. Those 1179 × 2556 WebPs preserve the original simulator dimensions. [Vapor iOS journey](https://github.com/vaportown/vapor-mac/blob/4b1fe9569160959caa2e8915baa4592add9a977e/ra.journeys.json)

## Google Authenticator

The dark list follows the sixth iPhone screenshot on [Google's App Store listing](https://apps.apple.com/us/app/google-authenticator/id388497605). Its 392 px-wide reference has a 16 px search-field inset, 24 px row inset, 99 px row pitch, a blue countdown sector, and one floating add button. The live renderer adds the Dynamic Island safe area and draws the demonstration accounts and countdown at the device's scale. Only the header lettering is sampled from the screenshot. The switcher and handoff views use the App Store icon. The two small WebPs load locally.

| Asset | First-party source and conversion |
| --- | --- |
| `authenticator-icon.webp` | [256 px app artwork](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/d0/18/70/d018707e-ce27-cb7e-49f3-b1587a2d3c0d/app_icon-0-0-1x_U007epad-0-0-0-1-0-0-0-85-220.png/256x256bb.png), SHA-256 `3567ade337ed97a9c02c0abb9f593014f9c02042de311138f6761d3411dc1312`. Resize to 120 × 120 with `cwebp -lossless -resize 120 120`. |
| `authenticator-wordmark.webp` | [Dark account list](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/2f/84/0d/2f840d1b-6f87-f28c-b083-41d3777ed6a6/APP_IPHONE_55-5.png/1176x2088bb.png), SHA-256 `d801f3200a3f7d1e3ee959317bb643e1912f6f6952c131fa91c7a5414779a537`. Crop the 1175 × 2088 source with `magick input.png -crop 552x84+132+107 +repage crop.png` and encode with `cwebp -lossless`. |

The switcher draws each live application inside a rounded preview with its own title and icon above the preview, using the Home Screen wallpaper behind both. [Apple iPhone app switcher](https://support.apple.com/en-gb/118408)

The Fernhill browser header, sign-in form, six-field code card and footer follow complete WKWebView handoff captures in `apps/web/public/product/browser-{sign-in,two-factor,returned}.webp`. Cursor positions, field values and teaching controls are rendered separately so the same layout can be replayed or paused mid-action. [Vapor Browser marketing capture fixture](https://github.com/vaportown/vapor-browser/blob/main/Sources/VaporBrowser/MarketingRenderer.swift)
