# Premium Style, Stage 1 (Shared Style) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every screen takes the premium identity: dark by default with an ivory light theme.

**Architecture:** Colours, fonts and corner radius change in `globals.css` and the root layout. The few components with their own colours or round shapes move to the same tokens. No behaviour changes.

**Tech Stack:** Next.js 16, Tailwind 4, next-themes, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-27-premium-app-style-design.md`, stage 1. Stages 2 and 3 get their own plans after the owner has looked at stage 1.

## Global Constraints
- No change to backend, behaviour, button or label wording, routes or permissions. Existing browser tests pass unedited.
- Colour values exactly as in the spec table. Text contrast >= 4.5 in both themes.
- Dark is the default; a stored theme choice is kept.
- Tenor Sans (headings, never bolded), Figtree (text), Geist Mono (codes).
- Square corners; no coloured shadows or decorative gradients; status never by colour alone.
- Printed QR cards stay black on white.
- No commits unless the owner asks.

## Verification
As in the home page plan: checks in the `ts-web-build` image; browser tests from the scratch runner against `http://localhost:8088`.

## Review Focus
- A visitor who stored "light" earlier: stays light, readable on every screen.
- Light theme on photo pages (sign-in, scan, table): text readable over the photo.
- Printing table cards while in dark theme: black on white.
- Destructive-filled chips (chosen allergy) in dark: label readable.
- 360px phones: wordmark, headers and tab bar do not overflow.

---

### Task 1: Theme tokens
**Files:** Create `frontend/src/app/theme-contrast.test.ts`; modify `frontend/src/app/globals.css`.
**Produces:** utilities `brand`, `success`, `warning`, `info` (`text-brand`, `bg-info/15`...); `--radius: 0rem`.

- [ ] Test: read `globals.css`, parse the `:root` and `.dark` blocks, and for both assert contrast >= 4.5 for `foreground`/`background`, `foreground`/`card`, `muted-foreground`/`background|card|muted`, `primary-foreground`/`primary`, `secondary-foreground`/`secondary`, `accent-foreground`/`accent`, `brand`/`background|card`, `background`/`destructive`, and each of `brand|success|warning|info|destructive` on a 15% tint of itself over `card`. Assert `background`, `foreground`, `brand` equal the spec values.
- [ ] Run `npm test`; expect failure (values are not hex, no `brand`).
- [ ] Rewrite the tokens with hex values; add `--color-brand`, `--color-info`, `--font-heading: var(--font-tenor)`; base layer: headings use the heading font with `font-synthesis: none`; `@media print` forces white page and black text.
- [ ] Run `npm test`; expect pass.

### Task 2: Fonts, default theme, wordmark, backdrop, shapes and colours
**Files:** Test `frontend/e2e/style.spec.ts`. Modify `app/layout.tsx`, `components/providers/app-providers.tsx`, `components/shared/{logo,backdrop,page-header,empty-state,stat-card,status-badge,bill-summary}.tsx`, `components/shared/table-model/{table-model,table-tile}.tsx`, `components/layout/{staff-shell,guest-shell}.tsx`, `components/ui/{button,input,checkbox,switch,avatar,progress,dialog,alert-dialog,sheet}.tsx`, the feature files with literal colours, `app/page.tsx` and `components/home/*` (shared fonts); delete `components/home/fonts.ts`.
**Produces:** `Backdrop` renders `data-testid="photo-backdrop"`; `Logo` keeps its props and the accessible name "TableSync".

- [ ] Test `style.spec.ts`:

| Case | Assertions |
|---|---|
| fresh visitor with light OS, `/login` | `html` has class `dark`; body background `rgb(12, 11, 8)` |
| stored `theme=light` | body background `rgb(244, 239, 228)` |
| `/scan` theme button | switches dark to light |
| `/login` | "Sign in" button and Email input radius `0px`; body font matches `/Figtree/`; "Welcome back" font matches `/Tenor/`; link "TableSync" has no `svg`; photo backdrop visible |
| 360px, `/login`, `/scan`, `/r/demo-cafe/t/DEMO-CLIFTON-T1` | no sideways scroll |

- [ ] Run it; expect failures.
- [ ] Implement. Accent uses of `primary` become `brand`; literal `sky|emerald|amber|red` become `info|success|warning|destructive`; `rounded-full` and fixed radii on controls become square; remove `shadow-primary/*` and gradients; remove `richColors` from the toaster. White stays behind QR codes and over the camera picture.
- [ ] `grep` shows no `(sky|emerald|amber)-[0-9]`, `shadow-primary` or `bg-gradient` outside tests.
- [ ] Run `typecheck`, `lint`, `test`, `build`; expect pass.

### Task 3: Run it and look
- [ ] Redeploy `web`; run the whole browser suite; expect all pass; run `deploy/verify.sh`.
- [ ] Screenshot sign-in, scan, table entry, guest menu/dish/orders/bill/help and staff floor/orders/kitchen/calls/menu/tables/reports/team, in both themes; fix what looks wrong, then repeat the checks.
