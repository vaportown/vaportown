# Catch a layout bug before the first screenshot

Interface testing

A receipt fits on a desktop and loses its right edge on a phone. Use the page’s own dimensions to check the design before you have a baseline.

Your first version of a receipt shows two notebooks, shipping, and a total. A browser test finds all three. On a narrow screen the price sits against the edge of the glass and the right border is gone.

Open the [sample receipt](/examples/receipt/) in a browser. Set the viewport to 320 CSS pixels. Expand **Shipping** and check the right side of the receipt.

## The missing space is measurable {#uneven-gutter-and-edge-sliver}

The design calls for 16 pixels on each side. The receipt has a fixed width of 340 pixels, including its padding and border.

```text
Viewport                    320 px
Two margins                  32 px
Space for the receipt       288 px
Width requested             340 px
```

The receipt needs 52 more pixels than the design allows. Only 36 of those pixels extend past the viewport. The other 16 consume the right margin. Measuring horizontal scrolling alone misses that distinction.

## Change one rule in the sample {#two-real-bugs}

Open the [same receipt with a width limit](/examples/receipt/#fit). The fragment selects the receipt and applies `max-width: 100%`. At 320 pixels, its right edge should sit at 304. At 390 pixels, the original 340-pixel width fits again.

You can check both positions in the browser inspector. The [bounding rectangle](https://developer.mozilla.org/en-US/docs/Web/API/Element/getBoundingClientRect) gives you the left and right edges relative to the viewport. Start at the leftmost scroll position.

## Choose what to automate {#agent-and-ci-loop}

A screenshot comparison is useful once you’ve approved an image. Before then, a rule can express the design decision. Check that the rectangle fits between the two margins. Don’t require equal gaps at every size. A fixed-width receipt can leave more space on the right of a wide window.

[vlint](https://github.com/vaportown/vlint) can inspect browser layouts at multiple widths. Keep the small failing example as well as the corrected one. If a new version of the test accepts both receipts at 320 pixels, it lost the distinction you wanted it to check.
