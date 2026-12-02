# JalDrishti Design Context (`DESIGN.md`)

Reference guide for UI/UX consistency across Phases 1–8.

## Brand & Tone
- **Direction**: Calm, trustworthy civic-tech SaaS. Clear hierarchy, restrained lagoon-teal palette, generous whitespace, 1-px crisp borders over heavy shadows.
- **Avoid**: Purple/blue gradient heroes, emoji icons in UI chrome, unstyled Bootstrap defaults, inline CSS.
- **Visual Reference**: Watermelon UI (card density, metric headers, table readability, sidebar rhythm).

## Typography
- **Primary**: `Plus Jakarta Sans` (weights 400, 500, 600, 700) via Google Fonts with system sans fallback.
- **Monospace**: `ui-monospace` (`.jd-mono`) for ticket IDs (`JD-YYMMDD-XXXX`) and token names.
- **Numerals**: `font-variant-numeric: tabular-nums` (`.jd-tabular`) on all KPI counters and table metrics.
- **Scale**: `12 / 14 / 16 / 18 / 24 / 32 / 44 px` (`--jd-text-xs` to `--jd-text-3xl`).

## Color Tokens (`client/assets/css/tokens.css`)
- **Ink**: `#0B1F2A` (`--jd-ink`), secondary `#2A404D`, muted `#5B6B78`
- **Primary**: `#0E7C86` (`--jd-primary`), hover/dark `#0A5C64`, soft tint `#E6F4F5`
- **Surfaces**: Surface `#FFFFFF`, Canvas `#F5F8FA`, Subtle `#EDF3F7`, Border `#E2E8EE`
- **Severity**: Low `#2E9E6B`, Medium `#E0A100`, High `#D6453D` (paired with accessible soft backgrounds and dark inks)
- **Status**: Pending `#6B7A8C`, In Progress `#2F6FDE`, Resolved `#2E9E6B`

## CSS Layering
Always include stylesheets in exact order:
1. `tokens.css` (custom properties + Bootstrap `--bs-*` overrides)
2. `base.css` (typography, focus rings, skip-link, `prefers-reduced-motion`)
3. `layout.css` (sticky navbar, 1200 px container, admin fixed/offcanvas sidebar)
4. `components.css` (buttons, cards, KPI cards, badges, tables, skeletons, toasts)
5. `pages.css` (page-specific compositions)
