# GroundSignal design system foundation — Phase 1B

## Purpose
Establish shared design tokens and reusable UI primitives without replacing existing product workflows or changing database behaviour.

## Product identity
GroundSignal is a community-powered waste reporting and field-response platform focused on waste accumulation and illegal dumping in Nigerian communities. The interface should make reporting, review, assignment, intervention and follow-up understandable.

## Visual principles
- Civic, practical, calm and evidence-led.
- Clear hierarchy and readable typography over decorative dashboards.
- Strong mobile containment and accessible controls.
- Use attention colour sparingly for warnings and pending states.
- Never imply that an observation is verified or an intervention completed without evidence.

## Core tokens
- Forest primary: #174C3A
- Secondary green: #2D7961
- Attention: #E6B85C
- Canvas: #F3F5F2
- Surface: #FFFFFF
- Typography: DM Sans for interface; Manrope for display headings.

Tokens are defined in `src/styles/tokens.css`. Shared primitive styles live in `src/styles/components.css`.

## Shared primitives
- `Button`: primary, secondary, quiet and danger variants; small, medium and large sizes.
- `Surface`: semantic section/article/div wrapper with controlled padding.
- `SectionHeading`: consistent eyebrow, heading, description and optional action layout.
- `StatusBadge`: neutral, info, success, warning and danger tones.

Import from `src/components/ui`.

## Theme and shell
The existing application continues to own theme preference and persistence. Tokens respond to `data-theme="dark"` on the document root. This phase does not change authentication, reporting persistence, RLS, or organisation permissions.

## Responsive and accessibility baseline
- Components use fluid sizing and `min-width:0` containment.
- Keyboard focus is visible.
- Reduced-motion preference is respected.
- Controls retain native semantic elements and disabled states.

## Scope boundary
This foundation is additive. Existing legacy screen styles remain in place until each screen is migrated in the subsequent UX phases. Do not infer that every existing hard-coded colour has already been migrated to tokens.
