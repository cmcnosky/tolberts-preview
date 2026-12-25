# Keep Tolbert’s website and shared preview together

Review the link preview with every site update. Carry the actual changed imagery, signs, lighting, colors, lettering and layout through to the shared artwork in the same release. Keep the original photograph visible with the lights off. Keep the full storefront, chili above Cherry Bomb, and the branded footer unless the requested design changes them.

1. Update the homepage (`index.html`) and the card in scripts/main-share-card.html together. The former `home-editorial.html`, `home-classic.html` and `compare-homepages.html` addresses only forward to the homepage; leave them as forwards. Use the same three transparent sign layers and positions. Change their SVG sources and give changed layers new filenames.
2. For visible changes, advance the preview version in the metadata, tests and service route. Run `node scripts/render-neon-share.cjs --service /path/to/checked-out-backend`. This uses Playwright Chromium, cwebp and FFmpeg. It renders all three light conditions, both formats and the release record. The older render-share-pulse and render-share-cards scripts are for archived artwork only.
3. Review the still images and decoded clips at phone size, including lit, fading and resting frames. Verify the website on desktop and mobile. For unrelated copy changes, review the current image first. `node scripts/check-share-sync.cjs --review-copy` records that review only when the artwork inputs and exports are unchanged.
4. Run `node --test tests/*.test.cjs` and `python3 scripts/check-site.py`. Test the preview service. Verify the new image and animation routes return the reviewed bytes before publishing GitHub Pages. Check the live page metadata, sign layers, and image again after publication.

Share the GitHub Pages website URL. Messaging clients may cache older artwork or open video previews in a player.
