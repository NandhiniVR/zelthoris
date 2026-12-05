# ZELTHORIS

Responsive landing page for a fictional technology company, with a scroll-driven Three.js particle scene. Plain HTML, CSS and JavaScript with no build step.

**Live:** https://zelthoris.vercel.app/

## Features
- Sticky navigation with active section highlight and a full-screen mobile menu
- Hero with heading, description and call to action
- Three service cards that pre-select the matching option in the contact form
- Three concept projects with expandable details
- Validated contact form (demo mode by default)
- Particles that morph with scroll: forest, sphere, tunnel, logo

## Run locally
JavaScript modules need a server, so do not open the file directly.
```bash
python3 -m http.server 8000
```
Open http://localhost:8000. Add `?tier=high`, `?tier=medium` or `?tier=low` to lock a quality level.

## Structure
| File | Role |
|---|---|
| `index.html` | Content and semantic markup |
| `styles.css` | Design tokens, layout, breakpoints (600px, 1024px) |
| `js/ui.js` | Loader, menu, form, cursor, sound |
| `js/scene.js` | Shaders, camera, performance tiers |

## Engineering decisions
- **Progressive enhancement:** content and form work if WebGL or the CDN fails.
- **GPU animation:** each particle stores four positions and the vertex shader blends them.
- **Adaptive quality:** the device is classed at load, then stepped down if frame rate drops below 45.
- **Accessibility:** reduced-motion mode, keyboard focus styles, labelled fields, 44px tap targets.

## Real forms
Set `FORM_ENDPOINT` (and `FORM_KEY` for Web3Forms) in `js/ui.js`.

## Limitations
Projects are concepts. Three.js, GSAP and Lenis load from jsDelivr.

## Screenshots
![Desktop](screenshots/desktop.png)
![Mobile](screenshots/mobile.png)
