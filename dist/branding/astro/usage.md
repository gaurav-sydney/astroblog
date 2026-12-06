# Astro implementation

Copy `logos`, `marks`, `icons`, `favicon`, `social` to `public/branding/`.
In the site's layout `<head>`, add the links in `head.astro`.
Use `/branding/logos/logo-primary-light-transparent.png` on light backgrounds and `/branding/logos/logo-primary-dark-source-exact.png` on dark backgrounds.
Note: dark logo source-exact includes its original navy field; transparent variant exists but is a thresholded extraction and may have minor halo artifacts.
For a clean production header, use the light logo on a white background. For favicons, use `favicon.ico` (exact icon) or `favicon-compact.ico` (legibility-optimised composition of exact mark).
All versions are raster exports from the approved board; there is no exact vector master in the board file.
