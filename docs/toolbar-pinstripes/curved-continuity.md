# Curved continuity and clearer sidebar photo

Owner screenshots compared with actual Storm Buddy curved paths. The header now has one 240px sweeping sidebar curve that meets a continuous 4px paired light/deep band over the main content. The two strokes are 2px each with matching endpoint heights; no mismatched join. Duplicate sidebar logo bar removed; DealerIQ stays in the main toolbar. Mobile menu renders the same curve above its photo without clipping.

Sidebar tint is reduced to reveal the existing car behind navigation, retaining branded shades, white labels and a subtle readability shadow. No new backdrop blur, imagery replacement or dashboard photo changes.

Changed: `src/components/WorkspaceShell.tsx`, `src/styles.css`.

Verification: signed-in QA dashboard at owner viewport 1334×855, green/blue Day/Night; 390×844 mobile menu and reduced motion. Screenshots visually inspected; no overflow/captured runtime errors. Ten existing appearance tests pass; preview build OK. Evidence in `curved-screenshots/`.

No publish, customer mutation, backend/security changes, or other-project edits.