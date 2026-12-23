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

Each folder keeps its original license file. Copied in December 2026; check the source repos for newer versions.

## Before you use them

- **oil-ui** checks for updates at `ui.oiloil.org` each time it runs. Its image generation uses the paid oiloil API and needs a token. Set `OIL_NO_UPDATE_CHECK=1` to turn off the update check.
- **design-qe**, **design-qa** and **oil-ui** include helper scripts that drive Chrome for screenshots. The scripts in senior-frontend and ui-design-system are local Python tools.
