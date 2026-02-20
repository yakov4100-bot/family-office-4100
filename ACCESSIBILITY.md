# Accessibility Plan (WCAG 2.1 AA)

This project targets public-facing accessibility requirements with RTL/Hebrew support.

## Implemented in code
- Keyboard-accessible modals with focus trap and Escape close.
- Focus restored to previously focused element when modal closes.
- Skip link to jump to main content.
- Landmark structure: `aside`, `nav`, `main`.
- Toggle buttons expose `aria-pressed`.
- Dashboard advanced section exposes `aria-expanded` + `aria-controls`.
- Loan planner tabs are accessible (`tablist` / `tab` / `tabpanel`) with Arrow/Home/End support.
- Form controls have accessible names (`label`/`aria-label`) in key modals.
- Upload drop zone supports keyboard Enter/Space.
- Live regions for dynamic values where relevant.
- Reduced motion support via `prefers-reduced-motion`.

## Remaining work (recommended next)
- Contrast audit for all text/buttons/badges on light and dark themes.
- Verify heading hierarchy per screen (single H1 per view, proper H2/H3).
- Add explicit error text and `aria-invalid` in all form validation states.
- Add accessible names to any remaining icon-only buttons.
- Add automated accessibility checks in CI (axe/lighthouse baseline).
- Publish an accessibility statement page and link it in the UI/footer.

## Manual QA checklist
1. Keyboard-only run: all actions reachable, visible focus, no keyboard traps.
2. Screen reader run (NVDA/JAWS): controls announce role/name/state correctly.
3. Zoom 200% and mobile viewport: no clipped content, no horizontal trap.
4. Reduced motion enabled at OS level: app remains usable and readable.
5. Color contrast checks: body text >= 4.5:1, large text >= 3:1.

## Suggested tooling
- `eslint-plugin-jsx-a11y`
- `@axe-core/react` (dev)
- Lighthouse accessibility audits in CI
