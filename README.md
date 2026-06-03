# REFLECT — Polished Man Creative Demo

Interactive 3D piece built for the **Polish** studio creative test. The mascot rises from a chrome floor as you scroll; cursor drives the key light; click (or Space) triggers a polish burst.

## Stack

- [Vite](https://vitejs.dev/)
- [Three.js](https://threejs.org/) — GLTF, PBR chrome materials, post-processing (bloom + chromatic aberration)
- [GSAP ScrollTrigger](https://greensock.com/scrolltrigger/) — scroll narrative & UI reveals
- Custom GLSL background shader

## Run locally

```bash
npm install
npm run dev
```

Open the URL shown in the terminal (usually `http://localhost:5173`).

## Build for deployment

```bash
npm run build
npm run preview
```

Output is in `dist/`. Host on Netlify, Vercel, GitHub Pages, etc. (`base: './'` is set for static hosting.)

## Controls

| Input | Effect |
|--------|--------|
| **Scroll** | Camera path, mascot rise/rotate, chromatic intensity |
| **Mouse** | Light position, subtle parallax |
| **Click / Space** | Sparkle burst + bloom pulse |

## Assets (`public/`)

All downloadable runtime files live under `public/`:

| Path | Source |
|------|--------|
| `public/models/Polished-man.glb` | Add the mascot GLB manually |
| `public/env/studio_small_09_1k.hdr` | `npm run fetch-assets` ([Poly Haven](https://polyhaven.com/a/studio_small_09)) |
| `public/draco/gltf/` | Copied on `npm install` from Three.js |

```bash
npm run fetch-assets   # download HDR if missing
```

## Notes

- If the HDR file is missing, reflections fall back to a minimal cubemap offline.
- Evaluators only need the built/deployed experience — source is for your convenience.
