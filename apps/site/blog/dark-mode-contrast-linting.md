# The SVG label that disappeared in dark mode

Interface testing

The build result is in the document and the test finds it. Change the theme and the label vanishes. Inspect the paint on the letters.

A build report has two lines. The heading says “Latest build.” The chart below it says “Build 42 passed.” In dark mode you can read only the heading.

A test searches for the result and finds it. The text occupies the same rectangle in both themes. Even the text color on the chart’s parent looks right in the browser inspector.

## The label has its own paint {#invisible-svg-bug}

The heading uses the page’s text color. In an inline SVG, the [fill property](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/fill) paints the inside of the letters. This label asks for a particular shade of black.

```text
<text x="8" y="24" fill="#141414">
  Build 42 passed
</text>
```

Put that over a background of the same color. The letters and the background have identical luminance, so the contrast ratio is 1 to 1. A larger font won’t help.

## Follow the paint to the surface {#three-blind-spots}

Select the **text element** in the browser inspector. Look at its computed fill, then the paint immediately behind the letters. A rectangle inside the chart can cover the page background. The page’s light and dark color pairs can both pass while the chart fails.

For a label that should follow the surrounding text, let the inline SVG use the element’s text color.

```text
<text x="8" y="24" fill="currentColor">
  Build 42 passed
</text>
```

Change the theme with the report open. The computed fill should change with the text. If it doesn’t, look for a rule on the chart that sets its own color or overrides the fill. An SVG loaded as a separate image has its own document and won’t inherit the page’s color this way.

## Keep the text check too {#faq}

Replace “passed” with “failed” in a local example. A contrast check can pass even when the report shows the wrong result. Keep the assertion about what happened alongside the check for whether someone can read it.

A similar split appears in [layout testing](/blog/visual-linting-without-screenshots). Finding the total on a receipt doesn’t tell you whether the last digit fits on a phone.
