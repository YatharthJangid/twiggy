# Twiggy Genie — Design System

Synthesized from **Uber (`uber/DESIGN.md`)**, **Apple (`apple/DESIGN.md`)**, and **Wise (`wise/DESIGN.md`)** (via `VoltAgent/awesome-design-md`).

## System Pillars
- **Uber (`uber/DESIGN.md`)**: Commerce shell, 2- and 3-column dish/restaurant grids, basket panel, receipt card, monochrome `#000000` rounded-full pill CTAs, crisp `tabular-nums`.
- **Apple (`apple/DESIGN.md`)**: `AuthModal` and slide-over `ProfileDrawer` (`#F5F5F7` inset grouped canvas with crisp `#FFFFFF` `rounded-2xl` grouped cards, sliding segmented controls, sentence-case labels, generous breathing room, zero robotic uppercase micro-labels).
- **Wise (`wise/DESIGN.md`)**: Full-screen UPI-style order confirmation overlay (`#05944F` / `#2EAD4B` confirmation seal, expanding ripple rings, SVG checkmark draw, bold tabular ₹ total, optional gentle Web Audio chime).

## Hard Bans
- NO warm-beige wireframe feel or orange SaaS buttons
- NO purple/indigo gradients or neon glows
- NO dark mode by default
- NO cards nested inside cards (flat `1px solid #EEEEEE` hairlines or `#F5F5F7` grouped surfaces)
- NO raw JSON tool dumps or `PREVIEW_ORDER · INPUT {} OUTPUT {}` shown to users
- NO monospace (`font-mono`) on customer-facing prices, ETAs, ratings, weather chips, or tool summaries (keep strictly inside `ConnectMcpModal` code snippets)
- NO backend tech-stack badges (`"Protected by Go"`) or raw internal IDs (`R018`, `D2101`, `CNF_...`, `ORD_...`) in prominent consumer prose
- NO robotic uppercase form headers (`QUICK DEMO PROFILES`, `ALLERGENS (HARD-BLOCKED)`) — use calm sentence-case labels
- NO old green bullet dots in step lists or `✅` emoji in confirmations (use `🛵 Order placed`)
- Only ONE solid `#000000` primary pill CTA active on screen at a time

## Colors
- `#FFFFFF` — primary canvas, elevated cards, receipt, floating composer
- `#F5F5F7` — Apple inset grouped canvas (Auth modal wells, ProfileDrawer canvas, segmented tracks)
- `#F6F6F6` / `#F3F3F3` — Uber flat pill chips, user bubbles, secondary steppers
- `#EEEEEE` / `#E2E2E2` — hairline borders & secondary pill buttons
- `#000000` — pure black ink, headings, and the single primary pill CTA (`hover: #1F1F1F`)
- `#545454` — secondary ink & metadata
- `#05944F` / `#2EAD4B` — FSSAI Veg mark, live delivery progress bar, Wise-inspired confirmation seal
- `#E11900` — FSSAI Non-Veg mark & destructive cancel action
- `#05944F` on `#E6F5EC` — Jain pill
- `#B45309` on `#FEF3C7` — guardrail alert & >₹2,000 high-value warning

## Typography
- **Display**: `Plus Jakarta Sans` (`700`/`800`, `-0.025em` to `-0.03em` tracking)
- **Body**: `DM Sans` (`15px` crisp neutral reading copy) + `tabular-nums` for every ₹ price, ETA, rating, and quantity
- **Code snippets only**: `JetBrains Mono` strictly inside `ConnectMcpModal` code blocks

## Key Patterns & Motion
- **Top bar (`56px`)**: Clean bold **Twiggy** wordmark, sliding `layoutId="nav-indicator"` tabs (**Genie** `/` · **Browse** `/browse` · **Orders** `/orders`), centered location/diet pill, New chat, MCP, Voice TTS, Account.
- **Directional Page Transitions**: `PageTransition` slides horizontally (`±18px`, `0.24s`, `[0.22, 1, 0.36, 1]`) matching tab order.
- **Collapsible Basket ↔ Fluid Chat**: Right pane collapses smoothly (`0.28s`) with a floating `Basket · N items · ₹X` pill; auto-opens on first added item.
- **Inline Menus & Morphing Steppers**: Clicking any restaurant card in chat expands `InlineMenuPanel` live with zero LLM wait; `+` morphs into `#000000` `- 1 +` stepper via `framer-motion` `layout`.
- **Humanized Tool Steps**: Monochrome Lucide icons + concise human-readable key-value summary cards when expanded — zero raw JSON.
- **UPI Order Confirmation Overlay**: Spring-pop `#05944F` seal, dual ripple rings, animated SVG checkmark, optional subtle Web Audio two-tone chime (only when top-bar TTS/sound toggle is ON), auto-dismisses after `2.3s`.
- **Humanized Group Order Cards**: Host-incompatible dishes are greyed out & non-clickable with warm copy: `"Oops, looks like <FirstName> is allergic to peanuts 🤷‍♀️"` or `"Oops, looks like <FirstName> sticks to Veg 🤷‍♀️"`.
