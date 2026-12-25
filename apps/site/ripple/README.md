Put `data-ripple` on one element and load `/ripple/ripple.js` as a module, and the water appears behind that element's content.
`ripple.js` holds all of it: the colours, the frame rate, the waves behind the pointer, and the drawing.
`../tests/ripple.test.mjs` tests the rate, the waves, the contrast of every colour, and the size of the file.
`../tests/ripple-browser.test.mjs` tests the text on the home page over the moving water, when it draws, and what is left when it fails.
Run the second one with `COST=60` on a quiet computer to measure what a minute of the water costs.
