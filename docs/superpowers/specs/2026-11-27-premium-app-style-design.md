# Premium style across the app: design

## Intent
The home page now has the K4 look. Every other screen still has the old orange, rounded style. Bring the whole app to the same premium identity, so a guest or staff member never feels they moved to a different product.

## Goals
- One visual identity on guest, staff, sign-in, scan and table-entry screens.
- Dark by default, with an ivory light theme kept behind the existing switch.
- New layouts for the screens that matter most: guest screens, kitchen and floor.
- Staff screens stay quick to read in a busy room.

## Not in this change
- Backend, API, database or seed data.
- Behaviour, wording of buttons and labels, routes and permissions. Existing browser tests should keep passing; where a layout change forces a test edit, the edit is called out.
- Uploading dish photos, or adding photos to the demo data.
- A free-form room map. Tables have stored positions, but the app has no way to arrange them, so new tables would overlap.
- Grouping kitchen tickets by table, or filtering them by station.
- The home page, apart from sharing fonts and colours.

## Anti-goals
Glows, gradients as decoration, pill buttons, text that is hard to read for the sake of elegance, or status shown by colour alone.

## Approaches
1. **Shared style first, then key screens (chosen).** Central tokens restyle most of the app at once; guest, kitchen and floor then get new layouts. Each stage can be checked. Admin screens keep their layouts.
2. Shared style only. Quickest, but layouts stay as they are and would feel less premium than the mockups.
3. A new layout for every screen. Most polished, but far more work and mockups to approve.

## The style
| Role | Dark (default) | Light |
|---|---|---|
| Page | `#0c0b08` | `#f4efe4` |
| Raised surface | `#16130f` | `#fbf8f1` |
| Text | `#f2ecdf` | `#17130f` |
| Quiet text | `#c2baa9` | `#5b5247` |
| Main button (fill / text) | ivory / near-black | near-black / ivory |
| Brass accent (active, highlights, focus) | `#d9bc84` | `#7a5c24` |
| Rules and borders | ivory at 18% | near-black at 18% |
| Danger | `#ff8a79` | `#8f1010` |
| Success | `#8fd0a8` | `#1f6b43` |
| Warning | `#e8b45c` | `#7a4e00` |
| Information | `#9cc3e8` | `#1f4f7a` |

- Fonts: Tenor Sans for headings, Figtree for everything else, loaded once for the whole app. Geist Mono stays for table codes. Tenor Sans has one weight, so headings are never bolded.
- Spaced capitals for page titles and the wordmark only.
- Square corners, thin rules, no coloured shadows. Money and timers use aligned digits.
- Text contrast is at least 4.5 to 1 in both themes.
- Every status keeps its text label; colour only supports it.

## Stages
Layout references are the canvas mockups P1 to P4 and Q1 to Q2. Their serif font and made-up content are replaced by the style above and real data.

### 1. Shared style (every screen)
- Theme tokens, fonts, corner radius; dark as the default theme. A theme someone already chose is kept.
- Buttons, inputs, checkboxes, tabs, cards, dialogs, sheets, menus, notices, empty and loading states.
- Wordmark replaces the orange logo. Guest tab bar, staff sidebar and top bar.
- Status labels, table drawings, scanner frame.
- Sign-in and scan pages: the restaurant photo replaces the orange glow.
- Reports, menu management, team, tables, orders and calls get the style and keep their layouts.
- Printed QR cards stay black on white.

### 2. Guest screens
| Screen | Layout |
|---|---|
| Table entry | Photo above; restaurant name large, table below it; the same join form, or the same waiting and welcome-back states |
| Menu | Category headings, ruled dish rows with serif names; allergy notice kept at the top; cart bar as a full-width ivory strip |
| Dish | Large name and price, ruled ingredient list, square quantity control, full-width add button |
| Orders | One ruled block per order, each dish with its status |
| Bill | Receipt style: dishes to tick, totals, each guest's share, one clear pay button |
| Help | Large square choices |

A dish shows its photo when it has one (`imagePath` beginning with `/` or `https://`). Otherwise, or if the photo fails to load, it shows the text layout with no empty box. The demo data has no photos.

### 3. Kitchen and floor
- **Kitchen:** the same three lanes (queued, cooking, ready) and one ticket per dish. Large dish and table text, large timer, overdue shown in red with the word "Overdue", allergy alert as a solid high-contrast block, tall action buttons.
- **Floor:** status counts, tables grouped by area as larger drawings with thin borders, table panel restyled. Pressing a table and the QR button work as now.

## Done when
After each stage: type check, lint, unit tests, production build and all browser tests pass; screenshots of the changed screens look right in both themes on a phone and a desktop; a unit test confirms the contrast of the colour pairs above. The running app is redeployed so the owner can look before the next stage starts.

## Work handling
Branch `feat/premium-app-style`, starting from the home page commit. Commits and pushes only when the owner asks.

## Photos
The sign-in, scan and table-entry pages reuse the stock photos in `frontend/public/home/`. Their licences still need checking before going live.

## Left to the builder
Component structure, spacing, token names (including a separate one for the brass accent, since today the accent and main button share one), and how the photo is cropped.
