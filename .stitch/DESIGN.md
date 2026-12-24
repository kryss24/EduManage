---
name: EduManage
colors:
  background: '#f9fafb'
  on-background: '#111827'
  surface: '#ffffff'
  surface-container: '#ffffff'
  surface-container-low: '#f9fafb'
  surface-container-high: '#f3f4f6'
  on-surface: '#111827'
  on-surface-variant: '#6b7280'
  outline: '#e5e7eb'
  outline-variant: '#e5e7eb'
  primary: '#16a34a'
  on-primary: '#ffffff'
  primary-hover: '#15803d'
  primary-container: '#dcfce7'
  on-primary-container: '#15803d'
  secondary: '#ffffff'
  on-secondary: '#111827'
  error: '#dc2626'
  on-error: '#ffffff'
  error-container: '#fee2e2'
  on-error-container: '#991b1b'
  warning: '#d97706'
  warning-container: '#fef3c7'
  on-warning-container: '#92400e'
  info: '#2563eb'
  info-container: '#dbeafe'
  on-info-container: '#1e40af'
  brand-navy: '#032b61'
  brand-blue: '#0b4a9a'
  brand-orange: '#f96604'
  brand-amber: '#fd961b'
typography:
  display-lg:
    fontFamily: system-ui
    fontSize: 48px
    fontWeight: '800'
  headline-lg:
    fontFamily: system-ui
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  headline-md:
    fontFamily: system-ui
    fontSize: 18px
    fontWeight: '700'
    lineHeight: 28px
  title-md:
    fontFamily: system-ui
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
  body-md:
    fontFamily: system-ui
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  label-md:
    fontFamily: system-ui
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  label-sm:
    fontFamily: system-ui
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
rounded:
  DEFAULT: 8px
  lg: 8px
  xl: 12px
  2xl: 16px
  full: 9999px
spacing:
  unit: 4px
  gutter: 16px
  card-padding: 20px
  page-padding-mobile: 12px
  page-padding-desktop: 24px
---

# Design System: EduManage

Extracted from the source code in `frontend/` on 2026-12-24. It describes the
interface **as it is today**, before any redesign. UI copy is in French.

## 1. Visual Theme & Atmosphere

EduManage is a calm, administrative workspace for schools: white cards resting
on a barely tinted cool-gray canvas, separated by hairline borders rather than
heavy shadows. It is light-only, compact and information-dense. Small text,
tables, status pills and short action rows let staff handle students, grades
and tuition without distraction.

A single fresh green carries nearly all emphasis: main actions, the active
navigation item, links, progress and success. Other hues appear mainly to signal
state. The overall impression is trustworthy and tidy, but also fairly generic:
system fonts, uniform cards and little brand expression.

**Brand mismatch to resolve.** The logo files in `frontend/public/` are navy
and orange, while the interface and its in-app logo (`BrandLogo.tsx`) are still
green. The brand colors below are sampled from the PNG files and are not UI
tokens yet.

## 2. Color Palette & Roles

### Primary Foundation

| Name | Hex | Role |
|:--|:--|:--|
| Whisper Gray | `#f9fafb` | Page canvas, table headers, modal footers |
| Pure White | `#ffffff` | Cards, header, sidebar, inputs, modals |
| Soft Mist | `#f3f4f6` | Hover fills, muted areas, neutral badges |
| Hairline Gray | `#e5e7eb` | Borders and dividers |

### Accent & Interactive

| Name | Hex | Role |
|:--|:--|:--|
| Schoolyard Green | `#16a34a` | Primary buttons, active navigation, links, focus rings |
| Deep Leaf Green | `#15803d` | Primary hover, text on pale green, landing CTAs, first chart series |
| Pale Mint | `#dcfce7` | Success backgrounds, header user avatar |
| Forest Ink | `#14532d` / `#166534` | Dark green accents, landing CTA hover |

### Brand Assets (logo only)

| Name | Hex | Role |
|:--|:--|:--|
| Academy Navy | `#032b61` | Dominant logo color |
| Campus Blue | `#0b4a9a` | Lighter blue in the monogram |
| Signal Orange | `#f96604` | Logo accent |
| Warm Amber | `#fd961b` | Lighter orange in the logo |

### Typography & Text Hierarchy

| Name | Hex | Role |
|:--|:--|:--|
| Near-Black Slate | `#111827` | Headings, values, main text |
| Muted Slate | `#6b7280` | Labels, metadata, helper text, inactive navigation |
| White | `#ffffff` | Text on green and red fills |

### Functional States

| State | Strong | Pale background | Badge text |
|:--|:--|:--|:--|
| Success | `#16a34a` | `#dcfce7` | `#15803d` |
| Warning | `#d97706` | `#fef3c7` | Dark amber |
| Danger | `#dc2626` | `#fee2e2` | Dark red |
| Info | `#2563eb` | `#dbeafe` | Dark blue |

Classroom and subject card headers use pale sky-blue bands. Default chart series
run in this order: green `#15803d`, sky `#0284c7`, amber `#d97706`, violet
`#7c3aed`.

## 3. Typography Rules

The interface uses the operating system's native sans-serif (`system-ui`, then
Segoe UI or Roboto). It is neutral and fast, but looks slightly different on
each device. No web font is loaded.

### Hierarchy & Weights

| Level | Size | Weight | Use |
|:--|:--|:--|:--|
| Display | 30–48px | Extra-bold (800) | Landing page |
| Page title / key figure | 24px | Bold (700) | Page headings, statistics |
| Section | 18–20px | Bold (700) | Card names, login title |
| Card title | 16px | Semi-bold (600) | Card and modal headers |
| Body | 14px | Regular (400) / Medium (500) | Tables, forms, buttons, navigation |
| Caption | 12px | Medium (500) | Badges, metadata, small buttons |
| Micro | 10–11px | Medium (500) | Mobile tab labels, counters |

### Spacing Principles

- 14px and 12px text dominate, which creates the dense administrative feel.
- The wordmark uses slightly tight tracking; small labels often use wide tracking.
- Some student ID numbers (matricules) use monospace.
- Relaxed line height is reserved mostly for longer explanatory text.

## 4. Component Stylings

### Buttons

Gently rounded (8px), medium weight and single-line, with quick color transitions.

- **Primary:** green with white text, darkening on hover.
- **Secondary:** white with a hairline border, soft gray on hover.
- **Danger:** solid red with white text.
- **Ghost:** transparent with muted text, soft gray on hover.
- **Sizes:** small 12px text, medium 14px, large 16px. Horizontal padding is
  about twice the vertical padding.
- **States:** offset 2px focus ring; disabled at 50% opacity; loading shows a
  spinner.

### Cards & Data Containers

- White, 12px corners, hairline border and an almost invisible shadow.
- 20px body padding, with an optional header separated by a thin line.
- Classroom and subject cards have a sky-blue header band, badges, key/value
  rows and an action footer.
- Empty states use a dashed border, centered text and an optional action.

### Navigation

- **Staff:** 64px sticky white header and a 240px white sidebar. The active item
  is a solid green block with white text. Below 1024px, the sidebar becomes a
  sliding drawer over a dim backdrop.
- **Parents:** a phone-width column (448px maximum), a 56px header and a fixed
  64px bottom bar with five icon tabs. The active tab is green, without a fill;
  unread notifications show a red counter.

### Inputs & Forms

- White, full-width, 8px corners, hairline border and a 14px medium label above.
- Focus adds a 2px green ring. Errors turn the border red and add 12px red text.
- Optional leading icon and trailing action, such as "Afficher" for passwords.

### Status, Tables & Feedback

- **Badges:** full pills with 12px medium text on a pale state color.
- **Tables:** pale gray headers, thin dividers, horizontal scrolling on small
  screens and right-aligned actions. Pagination sits in the card footer.
- **Student and teacher rows:** circular photo or initials, name, then ID.
- **Alerts:** pale state color, matching border and 8px corners.
- **Modals:** 12px corners, clear shadow, 50% black backdrop, three widths
  (512, 672 and 768px) and a gray action footer.
- **Receipts:** formal school document style with a green frame when printed.

## 5. Layout Principles

### Grid & Structure

- Staff pages fill the area beside the sidebar.
- The landing page is centered within 1152px; login within 448px.
- Card grids typically move from one column to two, then three on wide screens.
- Default Tailwind breakpoints: 640, 768, 1024 and 1280px.

### Whitespace Strategy

- 4px base rhythm; 8, 12 and 16px gaps are the most common.
- Page sections are usually 16px or 24px apart.
- Staff page padding is 12px on phones and 24px from 640px upward.

### Alignment & Visual Balance

- Content is left-aligned; row actions and many values are right-aligned.
- Login and empty states are centered.
- Icons are simple line drawings, usually 16–20px.

### Responsive Behavior & Touch

- Styles are written mobile-first; card headers wrap and long names truncate.
- Parent tabs are comfortable touch targets, but small buttons are compact and
  should be enlarged on touch screens.

## 6. Design System Notes for Stitch Generation

### Language to Use

"Clean school administration workspace", "calm and trustworthy", "compact but
readable", "white cards with hairline borders", "one clear accent color".

### Color References

Current UI: Schoolyard Green (`#16a34a`), Deep Leaf Green (`#15803d`), Whisper
Gray (`#f9fafb`), Near-Black Slate (`#111827`).

Brand direction, if adopted: Academy Navy (`#032b61`) for structure and Signal
Orange (`#f96604`) as a sparing accent. Keep green for success only, and use dark
text on orange because white text has insufficient contrast.

### Component Prompts

- "Design a French school administration page listing students in a white rounded
  card: search and class filters above, then a compact table with circular
  avatars, student ID, class pill and right-aligned actions."
- "Create a responsive grid of subject cards with a pale blue header, class and
  coefficient pills, teacher name, grade-entry progress bar, provisional average
  out of 20 and one primary action."
- "Design a 360px-wide parent home screen in French with a child selector, latest
  results, tuition balance in FCFA and a five-tab bottom navigation bar."

### Incremental Iteration

- Change one screen or component family at a time, starting with the main layout.
- Preserve French labels, role-based navigation and all status meanings.
- Always show status with text as well as color.

### Known Inconsistencies

- `--color-primary-soft` is used in `PersonAvatar.tsx` and
  `StudentPhotoModal.tsx` but never defined, so those backgrounds do not render.
- `tailwind.config.js` defines `primary` as blue while the CSS variables define it
  as green. The CSS variables are what the shared components use.
- Emerald and sky utility colors are used alongside the semantic tokens.
