# Skills

UI/UX design skills for Claude Code, kept here so the team can reuse them.

## Install

Copy the skill folders you want into your Claude Code skills folder:

- For yourself, on every project: `~/.claude/skills/`
- For this project only: `.claude/skills/` in the repo root

For example, on macOS or Linux:

```sh
cp -r Skills/frontend-design ~/.claude/skills/
```

Start a new Claude Code session, or run `/reload`, to load them.

## What's here

| Skill | Use it for | Source | License |
|---|---|---|---|
| frontend-design | Distinctive visual direction, type and layout for new or reshaped UI | [anthropics/skills](https://github.com/anthropics/skills) | Apache 2.0 |
| theme-factory | Applying a preset or generated colour and font theme | anthropics/skills | Apache 2.0 |
| web-artifacts-builder | Multi-component React, Tailwind and shadcn/ui artifacts | anthropics/skills | Apache 2.0 |
| canvas-design | Static posters and art as PNG or PDF | anthropics/skills | Apache 2.0 |
| oil-ui | Exploring and comparing visual directions, then refining with screenshots | [oil-oil/oil-ui](https://github.com/oil-oil/oil-ui) | MIT |
| oil-ux | Working out user flows before building screens | oil-oil/oil-ui | MIT |
| oil-motion-effect | Interface animation and transitions | oil-oil/oil-ui | MIT |
| interface-design | Product UI: dashboards, admin panels, settings | [Dammyjay93/interface-design](https://github.com/Dammyjay93/interface-design) | MIT |
| bencium-controlled-ux-designer | UI/UX guidance that asks before each design decision | [bencium/bencium-claude-code-design-skill](https://github.com/bencium/bencium-claude-code-design-skill) | MIT |
| bencium-innovative-ux-designer | Developing an original visual language | bencium | MIT |
| bencium-impact-designer | Bold, production-grade frontend pages | bencium | MIT |
| design-audit | Auditing and polishing an existing UI | bencium | MIT |
| design-qe | Checking a page against its design tokens in a real browser | bencium | MIT |
| ui-typography | Typography rules for screen text | bencium | MIT |
| senior-frontend | React, Next.js and TypeScript builds and reviews | [alirezarezvani/claude-skills](https://github.com/alirezarezvani/claude-skills) | MIT |
| ui-design-system | Design tokens and component documentation | alirezarezvani/claude-skills | MIT |
| ux-researcher-designer | Personas, journey maps and usability test plans | alirezarezvani/claude-skills | MIT |
| design-qa | Final checks on a rendered screen before shipping | alirezarezvani/claude-skills | MIT |

## Animation and 3D

| Skill | Use it for | Source | License |
|---|---|---|---|
| gsap-core, gsap-timeline, gsap-scrolltrigger, gsap-plugins, gsap-utils | GSAP tweens, timelines, scroll-driven animation, plugins and helpers | [greensock/gsap-skills](https://github.com/greensock/gsap-skills) (official) | MIT |
| gsap-react, gsap-frameworks | GSAP in React (`useGSAP`, cleanup), Vue, Nuxt and Svelte | greensock/gsap-skills | MIT |
| gsap-performance | Keeping GSAP animation smooth | greensock/gsap-skills | MIT |
| threejs-fundamentals, threejs-geometry, threejs-materials, threejs-textures, threejs-lighting | Three.js scenes, meshes, materials and lights | [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills) | MIT |
| threejs-animation, threejs-shaders, threejs-postprocessing | Skeletal and morph animation, GLSL shaders, effects | CloudAI-X/threejs-skills | MIT |
| threejs-loaders, threejs-exporters, threejs-asset-pipeline | Loading and exporting models, preparing assets | CloudAI-X/threejs-skills | MIT |
| threejs-interaction, threejs-labels, threejs-audio, threejs-physics, threejs-webxr | Picking and controls, HTML labels, positional audio, physics, VR/AR | CloudAI-X/threejs-skills | MIT |
| threejs-performance | Frame rate and avoiding WebGL memory leaks | CloudAI-X/threejs-skills | MIT |
| threejs-react-three-fiber | Three.js through React Three Fiber | CloudAI-X/threejs-skills | MIT |
| threejs-webgl, react-three-fiber, babylonjs-engine, playcanvas-engine, aframe-webxr | 3D engines and WebXR | [freshtechbro/claudedesignskills](https://github.com/freshtechbro/claudedesignskills) | MIT |
| motion-framer, react-spring-physics, animejs, lottie-animations, rive-interactive | UI motion libraries: Motion (Framer Motion), React Spring, Anime.js, Lottie, Rive | freshtechbro/claudedesignskills | MIT |
| locomotive-scroll, scroll-reveal-libraries, barba-js | Smooth scrolling, scroll reveals, page transitions | freshtechbro/claudedesignskills | MIT |
| lightweight-3d-effects, pixijs-2d, spline-interactive | Light 3D effects (Zdog, Vanta), 2D WebGL, Spline scenes | freshtechbro/claudedesignskills | MIT |
| blender-web-pipeline, substance-3d-texturing | Getting Blender and Substance assets onto the web | freshtechbro/claudedesignskills | MIT |
| animated-component-libraries, modern-web-design, web3d-integration-patterns | Animated component kits, design trends, mixing DOM and WebGL | freshtechbro/claudedesignskills | MIT |

freshtechbro also has its own `gsap-scrolltrigger` and `skill-creator`. They're left out here because the official GSAP skill and Anthropic's built-in skill-creator already cover them, and the duplicate names would clash.

Each folder keeps its original license file. Copied in December 2026; check the source repos for newer versions.

## Before you use them

- **oil-ui** checks for updates at `ui.oiloil.org` each time it runs. Its image generation uses the paid oiloil API and needs a token. Set `OIL_NO_UPDATE_CHECK=1` to turn off the update check.
- **design-qe**, **design-qa** and **oil-ui** include helper scripts that drive Chrome for screenshots. The scripts in senior-frontend and ui-design-system are local Python tools.
