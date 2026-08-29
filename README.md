# SchoolPay UI Builder

You are continuing work on "SchoolPay Lite" inside the existing Lovable project. You are now building the UI ONLY — no database, no real authentication, no RLS, no data persistence — for four internal dashboards: Admin, Owner, Principal, and Finance Staff. Every page listed below should be built with realistic placeholder/mock data (hardcoded arrays, not live queries) so it looks and feels finished, but nothing is wired to a backend yet. Do not touch the homepage — it's already done.

[DESIGN SYSTEM (reference in every segment)

Institutional, private-bank-grade product — not a generic startup look. Handles school money and official student records.

Colors: --ink-navy: #12213B (primary dark) · --parchment: #F7F4EC (background) · --brass-gold: #B8935B (accent, CTAs, verified badge) · --deep-emerald: #1F4D3D (success/money-positive) · --slate: #5B6472 (muted text/borders) · --pure-white: #FFFFFF (cards). No orange/rust tones anywhere — brass-gold only.

Typography: Display headlines in Fraunces (serif, editorial). All UI/body text in Inter. Student IDs, receipt numbers, amounts in IBM Plex Mono.

Signature mark: A scalloped 12-petal "verified badge" (same construction as major platforms' verified-account badges — a ring of overlapping circles behind a solid center, with a checkmark), gold on navy/parchment. One consistent mark used as the logo icon, standalone badge, and app icon.

Layout: Soft 12-16px card radius, subtle shadows, fixed navy sidebar + parchment content area on dashboards, hairline dividers on tables, mono font for numbers/IDs.

Motion — 2D: Homepage and Parent dashboard get scroll-triggered fade/slide-ins and an animated stats counter (schools/pupils/₦ processed, counts up on scroll into view). Other dashboards get minimal motion — a subtle load fade only.

Motion — 3D (new): Apply these specifically to the public Homepage (and sparingly to the AI-generated school homepages later):

3D card tilt on hover/mouse-move: feature cards, pricing cards, and testimonial cards should subtly tilt in 3D space (perspective + rotateX/rotateY driven by cursor position) when hovered, like a premium SaaS landing page — small angle range (max ~6-8 degrees), smooth spring-based return to flat on mouse-leave. Implement with CSS transform-style: preserve-3d + perspective, or a lightweight library if Lovable's stack already includes one (e.g. Framer Motion) — do not add heavy new dependencies just for this.

Floating 3D shapes in the hero background: a small number (3-5) of abstract geometric shapes (soft-edged polyhedra or blobs, in brass-gold/navy/emerald at low opacity) that gently float and slowly rotate in the hero section background, with subtle parallax response to scroll and mouse movement. Keep these decorative and out of the way of headline text — performance matters more than complexity, so prefer CSS 3D transforms over a full WebGL/Three.js scene unless Lovable's environment already supports Three.js cleanly.

3D-rendered verified badge: the signature verified-badge mark in the hero/trust section should have a subtle continuous slow rotation on its Y-axis (a gentle "coin spin" effect, several seconds per rotation, never fast or distracting) using a 3D CSS transform, reinforcing that it's a dimensional seal of trust rather than a flat icon.

All 3D motion must degrade gracefully — respect prefers-reduced-motion, and never let it interfere with tap targets or readability on mobile.

Voice: Plain, confident, institutional-but-warm. Buttons say exactly what they do. Empty states invite action.]

MOTION FOR THESE DASHBOARDS

Per the design system, these are NOT the homepage or Parent dashboard — so motion here should be minimal and restrained: a subtle load fade-in on each page/section as it mounts, gentle hover states on cards and buttons (slight lift/shadow change, no 3D tilt), and smooth transitions between multi-step or tabbed sections. No scroll-triggered reveals, no floating 3D shapes, no animated counters here — save that language for the homepage and Parent dashboard. Respect prefers-reduced-motion throughout.

CONFIRMATION PROTOCOL — READ BEFORE DOING ANYTHING ELSE

Before writing any code, restate in your own words that this build is UI-only with mock data (no database/auth/RLS), which four roles it covers, and that homepage is out of scope. Then stop and ask me to confirm before starting.

Once confirmed, build one role at a time, in this order: Admin → Owner → Finance Staff → Principal (Principal has the most pages, so it's last). After finishing each role's full set of pages, stop, summarize what you built, and wait for my explicit go-ahead before starting the next role. Within a role, you may build its pages together as one stage rather than pausing per page — but do not move to the next role without my confirmation.

PAGES TO BUILD

ADMIN (/admin):

- Pending approvals queue: full detail view per pending school (mock school info + documents), a verification-call-notes field, and three actions — "Approve" (sets verified/gold badge), "Approve provisionally" (90-day grace period, grey "Under Review" badge), "Reject" (reason required) — plus a pricing_tier selector (Free/Starter/Small/Medium/Large/Custom) shown on approval

- All schools list: status, tier, verification_tier, pupil count, revenue columns (mock data), with Suspend/Reactivate actions per row

- Platform totals dashboard: total schools, total pupils, total revenue, Founding School Program claims (X/15), Free tier claims (X/10) — with a working empty-state view for when counts are zero

- Audit log viewer: simple filterable table (mock entries)

- Shared Library management: upload/organize UI for cross-school notes and past_questions (mock file list)

- Homepage Template Management: a config UI for the one public template structure used for every school's future AI-generated homepage

- Manual subscription-payment confirmation queue: mock pending manual payments with a "Confirm" action

- Note: do NOT include "Manage Staff Accounts" (create/edit/remove Admin/Super Admin) — that action is Super-Admin-only and out of scope for this pass. Where relevant, show it as visibly absent/blocked rather than omitted silently, so the distinction is clear later.

OWNER (/dashboard/owner) — view-only except one action:

- Dashboard home: income, outstanding fees, enrollment, and attendance summary cards (mock numbers)

- Staff list (view-only): Principal, Finance Staff, Teachers with names/roles/status

- Reports: payment history table + attendance trend chart (mock data)

- Sole action button: "Replace Principal" (opens a confirm/replace modal, no real effect yet)

- A grace-period banner (mock "provisional verification" state) with a document upload UI, shown/hidden by a toggle you add for preview purposes so I can see both states

FINANCE STAFF (/finance):

- Record Payment: fast pupil search (mock pupil list) + payment entry form (amount, method, notes)

- Payment Reports: full table with outstanding balances, filterable by class/status (mock data)

- Account Settings: change password form (UI only)

- No attendance or academic UI at all — this role should visually have no access to that data

PRINCIPAL (/principal) — the largest role, build as a sidebar with these sections:

- Teachers: invite-code display, approval queue (mock pending teachers), (class, subject) assignment UI with a bulk "assign all subjects" option, Class Teacher designation toggle

- Finance Staff: invite/approval queue (mock data)

- Fee Structures: per class/term line-item builder, partial-payment toggle + minimum percentage field

- Fee Overrides: approve/decline queue (mock requests) with reason field

- Reminder Settings: SMS/email/WhatsApp channel toggles, a "Connect WhatsApp" card (mock Meta Embedded Signup button), fallback-number note

- Custom Domain: a locked/upsell card — "₦10,000 setup + ₦5,000/month, unlocks after 3 paying months" — with a disabled "Contact us" button, clearly not functional by design

- Report Card Settings: subject list manager, WAEC A1–F9 grade boundary editor, customizable trait_categories list, CA/Exam split slider (default 40/60)

- House System: OFF-by-default toggle; when off, nothing house-related shows anywhere in this UI; when on, show house creation (name + color), pupil assignment UI, and a leaderboard (mock points)

- School Calendar: create/edit events UI (mock events list, month/list view)

- Pupils & Payments overview: school-wide filterable table with a Payment Plan status column (mock data)

- Report Cards: Draft review queue with comment field and a "Publish" button (mock report cards)

- Account Settings: change password / delete account (UI only)

Use consistent empty states (not blank/broken layouts) anywhere a list could be empty, even though you're seeding mock data by default — add a way to preview the empty state too if that's easy (e.g. a "clear data" toggle), but don't over-engineer this since it's throwaway once the database segment replaces it.

Do not wire up Supabase, auth, or any persistence in this pass — that's the next segment. Do not build Super Admin, Teacher, Student, or Parent dashboards here — those are separate.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/a9f88273-5e88-40f5-9927-3b7af2a3e322).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
