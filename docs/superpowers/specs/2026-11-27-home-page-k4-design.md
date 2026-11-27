# Home page redesign (K4): short design

Mockups: https://claude.ai/artifact/MJcdHx7mqC1F9MrniKiuNX , page "K4 desktop and mobile". The mockups are the visual reference for sizes, colours and wording.

## Intent
Replace the current home page (`frontend/src/app/page.tsx`) with the K4 design, which the owner picked because it looks premium and shows the phone flow (scan the table code, then the menu). It must look right on phones as well as desktops.

## Goals
- K4 on desktop and a matching layout on mobile.
- Keep every current destination: scan (`ROUTES.scan`), demo table (`ROUTES.tableEntry('demo-cafe', 'DEMO-CLIFTON-T1')`), staff sign in (`ROUTES.login`).
- Keep the allergy safety message.

## Not in this change
Guest screens, staff screens, sign-in, scanner, backend, and the app-wide theme.

## Page content
- Header: "TableSync" wordmark centred on desktop and left on mobile; "Staff sign in" at the right. No section links.
- Headline "Every table, perfectly timed"; supporting line; buttons "Scan your table" and "View demo".
- Four points: Order from the seat, Cook in order, Safe for every guest, Settle fairly.
- Phones: a scanner screen and a menu screen (illustrations, not interactive).
- Background: restaurant photo with dark overlays.

## Layout by width
| Width | Layout |
|---|---|
| 1280px and up | Text and four points (2 x 2) on the left, two phones on the right |
| 1024 to 1279px | Same, with the menu phone only |
| Below 1024px | One centred column: header, headline, buttons, menu phone, points stacked |

No horizontal scrolling from 360px up. On a 390 x 844 screen both buttons are visible without scrolling. Touch targets are at least 44px.

## Approaches
1. **Phones built in HTML and CSS (chosen).** Sharp at every size and easy to edit. They can drift from the real app screens.
2. Screenshots of the real app inside phone frames. Authentic, but today's app screens have the old look and the images would go stale.
3. The live guest app embedded in a frame. It needs an open table, loads slowly, and the app forbids framing (`X-Frame-Options: DENY`).

## Decisions
- The page is always dark. The light/dark switch is removed from the home page only; the rest of the app keeps it.
- Fonts Tenor Sans (headings) and Figtree (text) via `next/font/google`, applied to this page only.
- Photos go in `frontend/public/home/`: the restaurant interior, the curry (menu phone) and the candlelit table (behind the scanner).
- The QR code in the scanner phone is generated in the browser for the demo table at the address the visitor is on, so it can be scanned wherever that address is reachable from a phone. `qrcode` moves from dev dependencies to dependencies.
- `frontend/e2e/scanner.spec.ts` looks for the link "Scan a table code"; update it to "Scan your table".

## Photos
Free listings on Unsplash by Oliver Guhr (interior), Kalindu Waranga (curry) and Katie Puzatova (table). They are stand-ins (the curry is not a photo of this menu's karahi). Their licence pages have not been opened yet: confirm before going live, or replace with the restaurant's own photos.

## Done when
Type check, lint, unit tests and production build pass; the scanner browser test passes; screenshots at 390, 768, 1280 and 1440px match the mockups.

## Left to the builder
Component file split, image sizing and loading, spacing between the listed widths.
