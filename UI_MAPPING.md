# TRACE — UI Implementation Mapping (`UI_MAPPING.md`)

> Primary visual source of truth: `ui/` (Google Stitch exports using the **TRACE — Obsidian Intelligence** design system).
> All original files in `ui/` remain unmodified and read-only.

---

## 1. Design System Tokens (`trace_obsidian_intelligence.md` + Tailwind Config)

### Color Palette
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `surface` | `#0A1019` | Page canvas & sticky header background |
| `surface-container-low` | `#111C2B` | Secondary containers, mobile nav, subtle panels, input backgrounds |
| `surface-container` | `#172331` | Elevated cards, primary form sections, match cards |
| `surface-container-high` | `#1E2D3F` | Hover states on elevated surfaces |
| `on-surface` | `#F8FAFC` | Primary text |
| `on-surface-variant` | `#94A3B8` | Secondary/muted copy, timestamps, inactive nav items |
| `outline` | `#263446` | Primary `1px` crisp structural borders |
| `outline-variant` | `#1E293B` | Subtle internal dividers |
| `primary` | `#2DD4BF` | Primary CTA fills, active progress, confirmed matches |
| `on-primary` | `#00201C` | Text/icons on primary buttons and cards |
| `primary-container` | `#003731` | Active nav pills, "Found" / "Strong match" / "Ready for Recovery" badges |
| `on-primary-container` | `#B5FFF1` | Text inside primary containers |
| `secondary` | `#38BDF8` | Informational accents, "See How AI Investigates", "Why We're Asking" |
| `on-secondary` | `#001E2C` | Text on secondary fills |
| `secondary-container` | `#00354A` | Ongoing search pills, avatar badge, deduction active pill |
| `on-secondary-container` | `#E3F3FF` | Text inside secondary containers |
| `warning` | `#F59E0B` | Notification badge count, Action Required borders, missing clue edges |
| `on-warning` | `#2A1700` | Text on warning fills |
| `warning-container` | `#472A00` | "Action required", "Needs more information", "Lost", expiry badges |
| `on-warning-container` | `#FFEEDE` | Text inside warning containers |
| `error` | `#F87171` | Contradiction borders/edges, Skeptic Agent accents |
| `on-error` | `#410006` | Text on error fills |
| `error-container` | `#670211` | "Some details don't match" badge |
| `on-error-container` | `#FFDAD8` | Text inside error containers |

### Typography
- **Display & Headings (`font-headline` / `font-display`)**: `Space Grotesk` (`500`, `600`, `700`)
  - `display-lg`: `48px / 56px` (`-0.75px`)
  - `display-lg-mobile`: `32px / 40px` (`-0.5px`)
  - `headline-lg`: `32px / 40px` (`-0.4px`)
  - `headline-md`: `24px / 32px` (`-0.25px`)
  - `headline-sm`: `20px / 28px` (`-0.15px`)
- **UI & Body (`font-title` / `font-body` / `font-label`)**: `Inter` (`400`, `500`, `600`, `700`)
- **Case IDs & Codes (`font-mono`)**: `JetBrains Mono` (`500`), `13px / 18px`
- **Icons**: `Material Symbols Outlined` (loaded via Google Fonts) + `lucide-react` where interactive graph/map/PWA controls require crisp vector icons.

### Spacing, Radii & Motion
- 8-point grid tokens: `gutter-xs` (`4px`), `gutter-sm` (`8px`), `gutter-md` (`16px`), `gutter-lg` (`24px`), `gutter-xl` (`32px`), `section` (`48px`), `page-margin` (`24px`).
- Radii: `sm` (`6px`), `DEFAULT` (`8px`), `md` (`12px`), `lg` (`16px`), `xl` (`24px`), `full` (`9999px`).
- Motion: `state-change` (`120ms ease-out`), `surface-enter` (`220ms cubic-bezier(0.2, 0, 0, 1)`), `surface-exit` (`150ms cubic-bezier(0.3, 0, 1, 1)`), honoring `prefers-reduced-motion`.

---

## 2. Exported Screens → Application Routes Mapping

| # | Stitch Folder (`ui/...`) | Screen Title | App Route | Primary Purpose & Key Sections |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `1._home/code.html` | Home | `/` | Hero ("Lost something? We'll help you find it."), two primary action cards (`I Lost Something`, `I Found Something`), Smart Match Trail visual, "How TRACE works" 4-step strip, "Recently Found Items" 4-card grid, "What makes TRACE intelligent" 4-pillar summary. |
| 2 | `2._report_lost_item/code.html` | Report Lost Item | `/report-lost` | 4-step guided wizard (`Item Details`, `Photos & Features`, `Location & Time`, `Review & Submit`) + confirmation view (`step-5`). Includes optional photo upload, AI-suggested editable details, location/zone/date/time + map, private ownership details accordion. |
| 3 | `3._report_found_item/code.html` | Report Found Item | `/report-found` | 4-step guided wizard highlighting Step 2 (`Photos & Features`) with camera/file upload, live multimodal AI extraction preview (`Brand`, `Colour`, `Distinguishing characteristics` — editable), location/time + map, private verification details accordion (kept hidden from claimants). |
| 4 | `4._explore_items/code.html` | Explore Items | `/explore` | Natural-language search bar, Lost/Found segmented buttons, Category/Location/Date filters, responsive 2-to-4-column grid of public item cards, pagination/load more. Never exposes private details. |
| 5 | `5._my_cases/code.html` | My Cases | `/cases` | Summary KPI strip (`Active cases`, `Possible matches`, `Actions required`, `Recovered items`), filter tabs (`All Cases`, `Searching`, `Action Required`, `Ready for Recovery`, `Recovered`), priority-ordered case cards linking to investigation/ongoing search/recovery. |
| 6 | `6._standard_investigation/code.html` | Standard Investigation | `/cases/:caseId` | Default investigation view ordered: (A) Case overview, (B) Recovery Progress 4-step bar, (C) What we've discovered, (D) Your next step (single primary question + textarea + optional photo + "I Don't Remember" + "Why We're Asking"), (E) Possible Matches (3 cards), (F) Investigation Activity timeline, (G) "Curious how our AI narrowed this down?" -> Advanced Workspace link. |
| 7 | `7._possible_match_details/code.html` | Possible Match Details | `/cases/:caseId/matches/:matchId` (and `/items/:reportId` for public explore view) | Split layout: left photo + found item ID; right similarity badge, "Details That Match" checklist, "Needs Verification" privacy callout, `Claim & Verify Ownership` CTA, and `Back to Investigation`. |
| 8 | `8._advanced_investigation_workspace/code.html` | Advanced Investigation Workspace | `/cases/:caseId/advanced` | Contextual header (`Back to My Investigation`, `Deduction Engine Active`). 3-column desktop layout: Left (`Case File` — Unique Item Details / Item DNA, Confirmed vs Unknown attributes, Evidence sources), Center (`Evidence Graph` with Zoom +/-, Fit View, Graph/List toggle, React Flow graph + Legend), Right (`How AI Is Investigating` — 5 agent cards + expandable `Technical Analysis: Information Gain`). |
| 9 | `9._private_ownership_check/code.html` | Private Ownership Check | `/cases/:caseId/verify/:matchId` (also `/cases/:caseId/verify`) | Progress bar (`Question 1 of N`), single private verification question card, textarea + supporting evidence upload, `Request human review` + `Continue` actions, and bottom lock-icon privacy reassurance card. |
| 10 | `10._recovery/code.html` | Recovery | `/recovery` & `/recovery/:caseId` | Authorized Recovery Code card (`TRC-XXXX` + countdown timer), Recovery Timeline checklist, Suggested Safe Collection Location (Leaflet map + desk address + collection instructions), `Confirm Item Collected` button + Finder Approval section when pending finder sign-off. |
| 11 | `11._notifications/code.html` | Notifications | `/notifications` | Split into `Action Required` (warning-bordered cards) and `Updates` (surface-container-low cards), read/unread states, deep links to investigation, verification, match details, and recovery. |
| 12 | `12._successful_recovery/code.html` | Successful Recovery | `/recovery/:caseId/complete` | Centered completion state (`task_alt` icon, `Back where it belongs.`, recovered item summary card, `Back to My Cases` and `Return Home` CTAs). |
| 13 | `13._ongoing_search/code.html` | Ongoing Search (Reverse Investigation) | `/cases/:caseId/searching` | Active radar icon, `"We're still looking for your item."` / `"We'll continue checking new reports."`, reported item + last update summary, `"Helpful details you could add"` list, `"Request participating campus staff assistance"` checkbox, `View Investigation` & `Add More Details`. |

---

## 3. Extracted & Embedded Visual Assets

1. **Embedded base64 PNGs in Stitch HTML** (extracted as static assets under `frontend/public/assets/` without modifying `ui/`):
   - `ui/1._home/code.html` (line 199) → `frontend/public/assets/smart-match-trail.png` (Hero "Smart Match Trail" illustration).
   - `ui/2._report_lost_item/code.html` (line 297) & `ui/10._recovery/code.html` (line 188) → Campus map preview graphic (`frontend/public/assets/campus-map-preview.png`) used as offline/fallback layer alongside live **Leaflet + OpenStreetMap** interactive maps.
2. **External item photo URLs in Stitch HTML**:
   - The 7 `lh3.googleusercontent.com/aida/...` URLs are preserved for the demo item cards with resilient SVG/canvas local fallback images in `frontend/public/assets/items/` so cards never show broken images offline.

---

## 4. Reusable Components Inventory

| Component | Source Pattern in `ui/` | Props / Behavior |
| :--- | :--- | :--- |
| `AppShell` | `1._home` – `13._ongoing_search` headers + mobile bottom nav | Sticky `#0A1019` top bar (`TRACE`, 5 nav links with live unread badge, Account menu button), mobile fixed bottom bar (`Home`, `Explore`, `My Cases`, `Recovery`, `Alerts`), optional isolated Demo Mode bar. |
| `StatusBadge` | Pill badges across screens 4, 5, 6, 7, 13 | Variants: `primary` (`Found`, `Ready for Recovery`, `Strong possible match`), `warning` (`Action required`, `Lost`, `Needs more information`), `secondary` (`Ongoing Search`, `Awaiting Verification`), `error` (`Some details don't match`). |
| `ProgressStepper` | `2._report_lost_item`, `3._report_found_item`, `6._standard_investigation` | 4-step horizontal/2x2 responsive step indicator with `primary` / `primary-container` / `outline` states. |
| `ItemCard` | `1._home`, `4._explore_items` | 4:3 image, StatusBadge, title, short public description, location · date footer, link to item/match details. |
| `CaseCard` | `5._my_cases` | Thumbnail, status badge, `JetBrains Mono` case ID (`TRC-XXXX`), title, location/date, latest update/next action, primary/secondary CTA. |
| `ClueQuestionCard` | `6._standard_investigation` Section D | Prominent `border-2 border-primary` card, remaining question counter, single question prompt, textarea, optional photo upload, `"I Don't Remember"` button, `"Submit Clue"` primary button, expandable `"Why We're Asking"` accordion. |
| `CandidateMatchCard` | `6._standard_investigation` Section E | Thumbnail, compatibility badge + mono `%` score, title, location/time, `"View Details"` button. |
| `EvidenceGraphCanvas` | `8._advanced_investigation_workspace` Center Panel | Interactive **React Flow** node-link graph preserving Obsidian colors (`#2DD4BF` supporting, `#F87171` contradiction, `#F59E0B` missing info, `#94A3B8` unknown), Zoom +/-, Fit View, Graph/List toggle, clickable node inspection drawer, and visible legend. |
| `AgentInsightsPanel` | `8._advanced_investigation_workspace` Right Panel | 5 agent cards (`Identity`, `Detective`, `Skeptic`, `Clue Discovery`, `Verification`) displaying live persisted agent event outputs + expandable `Technical Analysis: Information Gain` panel with real entropy `H(C)` & `IG(Q)` metrics. |
| `CampusMap` | `2._report_lost_item` Step 3 & `10._recovery` | Interactive **Leaflet + OpenStreetMap** dark-themed map for selecting last-known/found coordinates or viewing safe handover desk locations. |
| `PhotoUploader` | `2._report_lost_item` & `3._report_found_item` | Camera-friendly (`capture="environment"`), drag-and-drop image upload with preview and AI extraction trigger. |

---

## 5. Missing Screens Added (Using Strict Obsidian Intelligence Tokens)

| Screen | Route | Reason Required | Design Alignment |
| :--- | :--- | :--- | :--- |
| **Authentication** | `/auth` | Prompt requires Supabase/user authentication (`Login`, `Sign Up`, Demo quick-login for isolated demo). | Centered `#172331` card on `#0A1019`, `Space Grotesk` headline, `#2DD4BF` primary CTA, `#111C2B` inputs with `#263446` borders. |
| **Account Settings & Demo Hub** | `/settings` | Prompt requires account settings + isolated demonstration workspace controls + staff opt-in toggle. | Top bar account button opens dropdown / navigates to `/settings`; clean Obsidian cards matching `My Cases` & `Notifications`. |
| **Finder Approval & Handover Desk** | `/recovery/approve/:claimId` (and integrated into `/recovery`) | Prompt requires finder or authorized staff approval before releasing an item and atomic handover confirmation. | Uses `Recovery` & `Private Ownership Check` card patterns; displays claimant verification status & match summary without leaking raw private answers across unauthorized users. |
| **Public Item Details** | `/items/:reportId` | Explore Items cards link to item details even before a user owns a case. | Reuses `7._possible_match_details` 12-col split layout, showing only public Item DNA attributes and a `"This might be mine — Start Lost Report / Claim"` CTA. |
| **PWA Offline Fallback** | `/offline` | Prompt requires a safe offline fallback screen without caching sensitive evidence. | Mirrors `12._successful_recovery` centered card layout with calm reassurance and retry action. |

---

## 6. Intentional Functional Adaptations (Documented Deviations)

1. **Static HTML links → React Router SPA navigation**: All `../.../File.html` anchors map to clean React Router routes (`/`, `/explore`, `/cases`, `/cases/:caseId`, etc.).
2. **Static `showStep(n)` JS → Stateful Multi-Step Forms**: `ReportLostItem` and `ReportFoundItem` preserve the exact 4-step visual structure while persisting form state, running real AI extraction on Step 1/2 transitions, and posting to FastAPI on submit.
3. **Static SVG Evidence Graph → Interactive React Flow**: `8._advanced_investigation_workspace` replaces the static `<svg>` with React Flow (`@xyflow/react`) styled identically with `#0A1019` canvas, `#172331` / `#003731` / `#111C2B` nodes, `#2DD4BF` / `#F87171` / `#F59E0B` / `#94A3B8` edges, working Zoom +/-, Fit View, and Graph/List view switching.
4. **Static Map Image → Interactive Leaflet + OpenStreetMap**: Step 3 location picker and Recovery handover map render real Leaflet maps centered on the campus coordinates, with fallback preview if map tiles are unreachable offline.
5. **Contextual Account Menu & Demo Indicator**: The `Alex Rivera (AR)` button in the Stitch header opens a functional account/demo menu (Account Settings, Switch Demo Persona: Owner / Finder / Staff, Sign Out).
