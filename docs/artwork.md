# Tiny Tarmac: Kerb Appeal artwork

The tagline is **Park the manners.** and the brand background is racing green, `#12382c` (the page, splash, theme colour and icons). All the Flat Out games share that green and the chequered flag. Kerb Appeal's own colour is coral, `#ff8f7a`.

```sh
npm run artwork      # needs Chrome or Playwright's headless Chromium (CHROME_BIN to point elsewhere), and Pillow for the launch images
```

- **Logo:** `public/assets/ui/logo.webp`, drawn from `src/ui/logo.ts`. Tiny Tarmac's road-sign slabs, with a chequered flag where the truck usually is, and a plate with the game's name in its own colour. The splash in `index.html` shows it with a loading bar under it; if the shape changes, update its `aspect-ratio`.
- **App icons:** `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png` and `icon-512.png` in `public/assets/ui/`. A coral sports car on a red and white kerb, with the flag, square and full-bleed, because iOS and Android round the corners themselves.
- **Artwork:** `brand/artwork.webp` (2400 × 1200), without the logo, for the game's page on tiny-tarmac.trovster.com, whose logo covers the left of it. The real game: the first corner of Market Day, with the cars posed.
- **Social card:** `public/assets/img/og-image.jpg` (1200 × 630). The same corner, with the logo beside it.
- **iOS launch images:** `scripts/startup-images.py`. Not committed: the deploy workflow makes them before the build.

The script starts its own dev server. The corner, the cars and the camera for each picture are in step 3 of `scripts/artwork.mjs`.
