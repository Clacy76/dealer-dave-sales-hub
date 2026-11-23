# Black Friday preview — November 23, 2026

## Implemented
Temporary homepage directly below unchanged navigation: midnight navy/cobalt showroom treatment, approved requested offer copy, blue CTA, existing illustrative showroom asset and clearly illustrative D.A.I.V.E. conversation, followed by Website chat / Vehicle QR codes / Sales handoffs. Existing regular hero remains intact and returns automatically. Homepage setup reminder uses the same inquiry link.

Ends after November 30, 2026 11:59:59 PM America/Chicago, exclusive cutoff December 1 06:00:00 UTC. Hydration-safe timer checks every second and on focus; no schedule, payment or database changes. Client clock governs display only, not redemption/eligibility.

## Checkout and destination audit (read-only)
- https://dealeriq.co/pricing is external to this project and lists standard setup fees and links to checkout.
- https://dealeriq.co/checkout?plan=starter_monthly displays standard setup options $750/$1,500/$2,500/$3,500, and a $1,500 setup invoice in the default summary. Discount redemption was not verified; no agreement, checkout or charge submitted.
- https://dealeriq.co/contact is the existing dealer inquiry workflow. It explicitly states: “Preview build: submissions are not yet connected to a backend.”
- Both campaign CTAs link to https://dealeriq.co/contact?utm_source=dealeriq_platform&utm_medium=homepage&utm_campaign=black_friday_2026 . These URL parameters provide attribution in the destination URL only; durable capture by its unconnected form is unverified.
- Visible notice explains manual confirmation is required, no payment is taken here and the unconnected form does not reserve the offer. No CTA links to full-price checkout.

## Missing / blocked
The requested reminder beside setup fees on the actual pricing page cannot be added in this project: it lives on the separate DealerIQ.co marketing project, which standing instructions protect from edits. Homepage reminder is implemented, but is not a substitute claimed as the external pricing-page change. That change and connected inquiry/redemption need authorized work in the marketing project. No duplicate pricing page or fabricated checkout created here.

## Tests and release
- Three focused tests passed: 50% setup discount, exact Chicago end boundary (last millisecond allowed / midnight excluded), attributed inquiry path rather than checkout.
- Playwright checked 1280×900 desktop, 390×844 and 320×780 phones: offer and CTA first, actual showroom naturalWidth 1920, no horizontal overflow, correct attributed destination and zero page errors. Advanced browser clock to expiry: regular DealerIQ Platform hero restored and both offer CTAs/reminder disappeared on every viewport. Initial browser script clock supplied milliseconds incorrectly; corrected to UTC datetime before successful verification.
- Automatic build OK; no unresolved build errors observed. No production data mutations, email, billing changes, charges or publication. Existing authority/MFA preserved; owner assignment not re-audited this presentation-only turn. Administrative controls untouched.
- Unrelated unpublished branch changes remain; do not publish the shared branch as a scoped campaign release.

Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/