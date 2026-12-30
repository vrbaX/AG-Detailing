# AG Detailing

Apply these rules across the Czech landing page, customer accounts and staff tools. Preserve the existing booking routes, role checks and pricing logic.

## Palette and the 60–30–10 rule

Use the tokens from `src/index.css`. Check the visual balance of each screen at desktop and mobile sizes. The percentages describe approximate visual weight, including the photographs.

| Share | Palette | Where to use it |
| --- | --- | --- |
| 60% | Carbon `--carbon #111315` | Dominant canvas, dark negative space and deep shadows in photos |
| 30% | Graphite `--carbon-2 #171A1D`, panel `--panel #1B1F22`, pearl `--pearl #F0EEE8`, muted gray `--muted #999DA0` | Section contrast, cards, type, dividers and neutral reflections |
| 10% | Rosso `--rosso #D40000` | Primary actions, active indicators, slashes, heading punctuation and selective red reflections |

Keep red concentrated around the next action. Use pearl for readable labels and headings. Reserve status colors for meaningful feedback and pair them with text. Keep Anton for short display headings and Manrope for reading and controls. Verify Czech accents, especially on uppercase headings.

## Texture is part of the design

- Alternate adjacent backgrounds. Use the fine carbon-fiber twill (`public/images/carbon.svg`) with soft directional shading on pricing and portal backdrops. Keep panels and navigation crisp. Anchor standalone headings with subtle material details or photography. Avoid noise and film grain.
- Keep copy concise. Remove repeated headings, claims and instructions. Leave breathing room around titles, Czech accents and button labels. Use plain text actions. Reserve icons for the account and for showing or hiding passwords. Match their outline style and give each password control a Czech label that describes its current action.
- Use tightly cropped automotive imagery with directional light. Leather stitching, foam, water beads and polished paint should carry the texture. Keep the text area quiet.
- Prefer solid fills. Remove decorative gradients, glows and glass layers. Use shading to model woven fibers and masks to blend the reservation and account photos into their sections. Keep bright reflections clear of text and form fields. Check mobile crops separately.
- Use local optimized WebP images. Keep illustrative artwork separate from claims about completed customer work.

## Slight, vivid motion everywhere

Every visible state change needs a small, smooth transition. Nothing should appear, disappear, move or change value in a single frame. Mix the types below to suit the content.

| Type | Where to use it | How |
| --- | --- | --- |
| Open and close | Cards, dialogs, menus, details, inline forms, alerts and toasts | Animate both directions. Use `Appear` or `Presence` from `src/components/Motion.jsx`, so content stays mounted, inert and unchanged until it has closed |
| View swap | Pages, tabs, filters and booking methods | `animateChange` from `src/lib/navigation.js` |
| Reorder | Lists whose cards are added, removed or filtered | `useGlide` from `src/lib/motion.js` |
| Value change | Prices, counts and statuses | `RollingNumber`, or a keyed entrance for text. Announce only the final value |
| Entrance | Sections, headings, photos and lists | Rise, masked reveal or drawn slashes, with a short stagger |
| Scroll | Small photographs and the header line | Scroll-driven CSS with a small range. Never control the scroll position |
| Feedback | Hover, press, focus, invalid fields and work in progress | Lift, underline, nudge or a single fill |

- Put shared motion in `src/motion.css`. Reuse a type before adding a new one. Build with CSS and browser APIs, without an animation library.
- Give new components their entrance, exit and state changes in the same change that adds them.
- Use 160–260 ms for hover, focus and press feedback. Lift a button 2 px, draw a red underline or change the border. Use 200–320 ms to open and close, 300–450 ms for rolling numbers and 400–650 ms for section reveals, with small staggered offsets, and a gentle zoom on photography.
- Warm the next view without starting authentication. Keep the existing page visible while code loads, then crossfade in a single 250–350 ms transition. Never wait for an exit animation before starting navigation. Preserve the active form and filters on refresh.
- Keep motion smooth without a graphics card. Do not move or scale masked photos, tie masked areas to scrolling or animate several full-width layers at once. Fade large photos and use a color overlay instead of a mask. `animateChange` skips full-screen snapshots when the browser renders in software.
- Check browser history, modified clicks, rapid slide changes, slow loads and the fallback without View Transitions.
- Favor opacity and transforms. Animate height only to open and close content in the page flow. Avoid sudden layout shifts, distracting loops, flashing, forced autoplay and movement that implies a static panel is clickable.
- Respect `prefers-reduced-motion: reduce` throughout. Disable transitions, entrances and smooth scrolling while preserving visible focus and immediate state changes.

## Responsive scaling and action placement

- Put the primary action in the initial line of sight. Keep booking visible in the header and beside the hero offer. Place the estimate link next to services, the next step next to the result, and account actions next to the task they affect. Lead with the sign-in form on small screens.
- Give the main action the strongest contrast and a clear Czech verb. Keep supporting actions readable on solid or shaded surfaces. Avoid hiding important actions behind hover or an overflow menu.
- Align mixed-size text on a shared baseline, including prices, counts and heading links. Center adjacent marks against the visible letters, accounting for Czech accents. Size the slashes relative to the label font and keep them aligned during hover and reduced motion. Check close-ups at normal and fractional zoom, including wrapped labels.
- Scale headings and spacing before shrinking controls. Aim for touch targets at least 44 × 44 CSS pixels, primary actions 48–56 px tall, and 16 px mobile inputs. Let rows wrap or stack. Keep labels, keyboard focus, feedback and disabled-state explanations visible.
- Check at 320, 390, 768, 1024, 1366 and 1920 CSS pixels wide, short landscape heights and 200% zoom. Verify there is no horizontal scrolling, clipping, obscured anchor targets or collision between Czech accents. Check the first viewport and every form with actual or representative data.

## Model choice

Match the model to the difficulty of the task, and change it when the difficulty changes. This applies to delegated work and to suggesting a switch for the main session.

| Task | Model |
| --- | --- |
| Simple: searches, copy edits, renames, single-value style changes | Fast, low-cost model |
| Standard: components, styling, tests and contained bug fixes | Balanced model |
| Hard: authentication, Row Level Security, migrations, booking conflicts, pricing logic, and bugs that survived a first fix | Most capable model |

Start with the lowest tier that fits. Move up when an attempt fails or the task reaches a harder row. Run the same checks whichever model did the work.

## Checks

Run `npm install`, then `node --test` and `npm run build` before every delivery. Both must pass. There is no `npm test` script. Add or update a test in `tests/` when changing logic in `src/lib/`.

Use `npm run dev` for visual checks. Test narrow phones, tablet and desktop. Check keyboard navigation, the mobile menu, carousel, calculator, FAQ, /ucet and /ucet?rezervace=1. Verify reduced motion and that content remains readable without animation.

Follow README.md for Supabase configuration. Keep secrets out of the frontend and Git. Report which authenticated flows could not be tested when no backend is configured.

## Database changes

- Put each schema change in a new file, `supabase/migrations/<YYYYMMDDHHMMSS>_<snake_case_name>.sql`. Use the full timestamp: older files share date-only prefixes, so never replay the whole directory. Do not edit or rename existing migrations.
- Treat `supabase/schema.sql` as the bootstrap that runs before the migrations. Do not copy new migrations into it. Add each new file to the ordered list in README.md and update the step for existing installations.
- Wrap migrations in a transaction. Keep Row Level Security, role checks and explicit grants intact, and keep the `ag_*_private` schemas outside the Data API.
- Cover changes to access rules or database functions with a file in `supabase/tests/`. Run those files with `psql -v ON_ERROR_STOP=1 -f <path>` only on a disposable migrated database. Report them as not run when none is available.
- Never apply a migration to the live Supabase project without the owner's explicit approval.

## Delivery

Work on a branch, push it to GitHub and open a pull request into `main` for the owner to review. Verify the remote branch and list the checks you ran and any you could not. Do not merge or push to `main` unless the owner asks. Preserve concurrent changes and never force-push to `main`.
