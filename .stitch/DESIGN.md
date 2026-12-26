---
name: EduManage
colors:
  background: '#f7f9fc'
  on-background: '#111827'
  surface: '#ffffff'
  surface-container: '#ffffff'
  surface-container-low: '#f7f9fc'
  surface-container-high: '#f3f4f6'
  on-surface: '#111827'
  on-surface-variant: '#6b7280'
  outline: '#e5e7eb'
  outline-variant: '#e5e7eb'
  primary: '#0b4a9a'
  on-primary: '#ffffff'
  primary-hover: '#032b61'
  primary-container: '#e1ebf8'
  on-primary-container: '#032b61'
  success: '#15803d'
  success-container: '#dcfce7'
  ruling: '#dbe5f2'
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
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 48px
    fontWeight: '800'
  headline-lg:
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  headline-md:
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 18px
    fontWeight: '700'
    lineHeight: 28px
  title-md:
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
  body-md:
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  label-md:
    fontFamily: Atkinson Hyperlegible Next
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 20px
  label-sm:
    fontFamily: Atkinson Hyperlegible Next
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

Current design direction, updated on 2026-12-24. UI copy is in French.

## 1. Visual Theme & Atmosphere

"Le cahier d'école": the interface feels like well-kept school stationery, with
spiral notebooks, exercise books, ruled paper and handwritten labels. It is
warm, human and practical, and must not look like a generic SaaS dashboard.

Designed in the Stitch project "EduManage" (`11967551458132251446`), screen
"EduManage - Classes (Cahier Ouvert)". Only the main layout and the Classes
page fully use this direction so far; other pages inherit the colors, fonts and
layout.

## 2. Color Palette & Roles

| Name | Hex | Role |
|:--|:--|:--|
| Ink Navy | `#032b61` | Page titles, navigation text, spiral, primary hover |
| Blue Ink | `#0b4a9a` | Primary buttons, links, focus, first chart series |
| Pale Blue | `#e1ebf8` | Selected areas, initials avatars |
| Margin Orange | `#f96604` | Notebook margin line, highlighter on the active item |
| Desk | `#f7f9fc` | Page background |
| Paper | `#ffffff` | Cards, header, labels, inputs |
| Ruling Blue | `#dbe5f2` | Notebook lines |
| Hairline Gray | `#e5e7eb` | Borders |
| Near-Black Slate | `#111827` | Main text |
| Muted Slate | `#6b7280` | Secondary text |

States: success `#15803d` on `#dcfce7`, warning `#d97706` on `#fef3c7`, danger
`#dc2626` on `#fee2e2`, info `#2563eb` on `#dbeafe`. Green means success only.
Do not put white text on orange.

Exercise-book covers follow the school's level order: `#c2412d`, `#1f6b48`,
`#0b4a9a`, `#a8620c`, `#5a4b94`, `#0f6e7c`, then repeat.

## 3. Typography Rules

- **Playwrite FR Moderne** (French school cursive, regular): page titles, school
  name and class names only.
- **Atkinson Hyperlegible Next**: everything else, including forms and tables.
- Page titles 24px, body 14px, navigation 15px, captions 12px.

## 4. Component Stylings

- **Logo:** the real EduManage logo directly on the white paper, with no box or
  plate. Never invent a monogram. Smaller areas use the real monogram.
- **Navigation:** the left page of an open spiral notebook. White paper, ruled
  lines every 44px, an orange margin line, one item per line and no icons. Group
  names (Pilotage, Scolarité, Administration) are in cursive. The active item is
  marked with an orange highlighter stroke. A navy spiral binding separates it
  from the page. Below 1024px it becomes a drawer. Never use a dark sidebar.
- **Header:** no separate bar; the school name in cursive with the year and
  sequence beside it, on the page background above one ruled line.
- **Class cards:** colored exercise-book cover, darker spine and a white label
  with the class name on a ruled line. Secondary actions are plain text buttons.
- **Buttons and inputs:** 8px corners. Primary buttons are blue ink with white
  text; hover turns navy.
- **Cards and modals:** white, 12px corners, hairline border.
- **Badges:** pale pills with a text status, never color alone.
- **Public home page:** an open spiral notebook with slipped-in papers, a table of
  contents with dotted leaders, one exercise book per role and a navy cover as the
  final call. Text sits on 32px lines (`.ruled-sheet`). Mockup: Stitch screen
  "EduManage - Page d'accueil (Cahier Ouvert)".
- **Parent space:** phone-width column with five bottom tabs. When a parent has
  several schools, each one keeps its own sticker color (blue, green, plum, ochre)
  and its name is always written next to the color.

## 5. Layout Principles

- 4px spacing rhythm, 16px card gaps, 12px page padding on phones and 24px above.
- Card grids move from one to two to three columns.
- Breakpoints: 640, 768, 1024 and 1280px.

## 6. Design System Notes for Stitch Generation

- Design each screen in Stitch before changing its React code.
- Ask for "school register, exercise books, ruled paper, spiral binding"; avoid
  dark sidebars, statistics tiles, gradients, glass effects and stock illustrations.
- Stitch may replace Playwrite FR Moderne with Caveat and use a text placeholder
  for the logo. Keep the real font and logo when integrating.
- Keep all interface copy in French.
