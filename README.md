# ZELTHORIS | Digital Universe

Immersive single-file landing page for a fictional technology company. Three.js, GSAP ScrollTrigger, Lenis and vanilla JS/CSS. No build step.

## Run
```bash
python3 -m http.server 8000
```
Open http://localhost:8000. Add `?tier=high`, `?tier=medium` or `?tier=low` to lock a performance tier.

## Features
- GPU particles that morph with scroll: forest, sphere, wave tunnel, logo
- Bloom, curl-style flow, pointer and touch disturbance, gyroscope parallax
- Adaptive quality with automatic step-down below 45 FPS
- Static backdrop without WebGL, still scene with reduced motion
- Responsive navigation, keyboard focus styles, validated demo contact form

## Customise
Brand text is in the HTML. Colours, logo letter and tier settings are in `:root` and `CONFIG`.

## Screenshots
![Desktop](screenshots/desktop.png)
![Mobile](screenshots/mobile.png)
