---
name: "TRACE — Obsidian Intelligence"
description: "Calm, trustworthy, human-centered dark UI system for TRACE, an AI-powered Lost & Found platform."
---

## Overview

TRACE pairs a calm, consumer-friendly surface with quiet analytical intelligence behind the scenes. The **Obsidian Intelligence** visual system uses deep slate-navy surfaces, crisp off-white typography, and restrained teal and cyan accents to create clarity, trust, and focus—never resembling a terminal, police database, or cybersecurity dashboard.

## Colors

The palette preserves TRACE's exact Obsidian Intelligence colors. Deep obsidian backgrounds (`#0A1019`) step outward to secondary containers (`#111C2B`) and elevated cards (`#172331`), separated by subtle slate borders (`#263446`).

- **Primary (`#2DD4BF`)**: Reserved for primary actions, active investigation progress, and confirmed matches. Paired with deep teal-black (`#00201C`) text for crisp legibility.
- **Secondary (`#38BDF8`)**: Used for informational highlights, ongoing search states, and subtle links.
- **Warning (`#F59E0B`)**: Reserved for items requiring user attention or missing clues.
- **Error (`#F87171`)**: Reserved exclusively for contradictory details, mismatches, and critical alerts.

```yaml
colors:
  primary: "#2DD4BF"
  on-primary: "#00201C"
  primary-container: "#003731"
  on-primary-container: "#B5FFF1"
  secondary: "#38BDF8"
  on-secondary: "#001E2C"
  secondary-container: "#00354A"
  on-secondary-container: "#E3F3FF"
  warning: "#F59E0B"
  on-warning: "#2A1700"
  warning-container: "#472A00"
  on-warning-container: "#FFEEDE"
  error: "#F87171"
  on-error: "#410006"
  error-container: "#670211"
  on-error-container: "#FFDAD8"
  surface: "#0A1019"
  surface-container-low: "#111C2B"
  surface-container: "#172331"
  surface-container-high: "#1E2D3F"
  on-surface: "#F8FAFC"
  on-surface-variant: "#94A3B8"
  outline: "#263446"
  outline-variant: "#1E293B"
```

## Typography

**Space Grotesk** gives headings and step titles a clear, modern presence. **Inter** handles navigation, body copy, labels, and forms for effortless scanning. **JetBrains Mono** is reserved for case IDs and recovery codes.

```yaml
typography:
  display-lg:
    fontFamily: "Space Grotesk"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 56px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Space Grotesk"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Space Grotesk"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-sm:
    fontFamily: "Space Grotesk"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.25px
  label-sm:
    fontFamily: "Inter"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0.2px
```

## Layout & Spacing

Desktop layouts use a centered max-width container (`1280px`) within a `1440px` viewport, with `32px` page margins and `24px`–`32px` grid gaps. Mobile layouts (`390px`) use `16px` horizontal margins, vertical stacking, and a persistent bottom navigation bar for the 5 primary destinations. Every spacing value adheres strictly to an 8-point grid (with a `4px` half-step for micro-alignments).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

Depth is communicated through **tonal surface stepping** (`#0A1019` → `#111C2B` → `#172331`) paired with crisp `1px` borders (`#263446`). Avoid heavy drop shadows, neon glow blobs, backdrop-blur glassmorphism, or decorative gradients.

## Shapes

Consistent, approachable corner radii soften technical complexity while keeping cards and controls structured.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp, understated, and functional. Interactive controls respond immediately; drawers and expandable panels ease smoothly. Honor `prefers-reduced-motion` and animate only `transform`, `opacity`, and color.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone**: Warm, plain-spoken, reassuring, and clear. Never robotic, legalistic, or overly technical.
- **Language**: Use everyday terms ("Possible Matches", "Why We're Asking", "Collect Your Item") in the primary UI. Keep technical agent terminology inside the expandable or dedicated Advanced Investigation view.
- **Actions**: Use clear outcome-focused verbs (`Start Investigation`, `Find the Owner`, `Submit Clue`, `View Investigation`).
- **Privacy**: Reassure users clearly when collecting private ownership details; never expose private expected answers on public cards.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
