# AutomationWorker — approved Concept 4 logo kit (v2)

**SOURCE OF TRUTH:** `reference/approved-concept-4-board.png` — the exact image you uploaded.

This package DOES NOT redraw or reinterpret the AW mark. Every logo, wordmark, tagline, and icon is cropped from the approved concept board. The `*-source-exact.png` files are pixel-exact rectangular crops. The `*-transparent.png` files are background-isolated derivatives using the original source pixels. The `*-transparent-2x.png` files are resampled raster derivatives; 2x export does not add detail or create vector edges.

## Choose assets

- Website logo, white background: `logos/logo-primary-light-transparent.png` (or `*-source-exact.png` for a pixel-exact white card)
- Website logo, navy background: `logos/logo-primary-dark-source-exact.png` (includes original navy background)
- Monochrome logo: `logos/logo-mono-navy-transparent.png` and `logos/logo-mono-white-transparent.png`
- Compact header: `logos/logo-compact-transparent.png`
- Standalone marks: `marks/aw-teal-transparent.png`, `marks/aw-navy-transparent.png`, `marks/aw-white-transparent.png`
- Icon options: `icons/icon-{white,teal,navy,blue-teal}-source-exact.png` (four direct crops from board)
- Favicons: `favicon/favicon.ico` (from source navy app icon) and PNG sizes 16–512
- Alternate, more legible small favicon: `favicon/favicon-compact.ico` and its PNG sizes; still uses EXACT source AW mark, recomposed on solid navy background
- Apple touch: `favicon/apple-touch-icon.png`
- OG image: `social/og-board-reference-source-exact.png` (unmodified board crop) and `social/og-default-1200x630.png` (proportionally rescaled and letterboxed for 1200×630; typography not redrawn)

## Important quality notes

The provided board is 1536×1024 raster; the logo within the board is only ~680×80 pixels and the rendered icons are ~105 pixels square. Thus **these are authentic raster extracts, not full-resolution vector masters**. Upscaling cannot yield true SVG precision. If you need razor-sharp print/vector assets, obtain the original editable vector files or approve a manually traced master in a separate step.

Do not alter the AW geometry, chop its terminal edges, add gradients unrelated to those depicted, or substitute a newly generated AW. We are preserving the reviewed version.

## Colors used in approved board
- Teal `#0D9488`
- Navy `#1E293B`
- Amber `#F59E0B`
- Charcoal `#111827`

## Astro
See `astro/usage.md` and `astro/head.astro`.
