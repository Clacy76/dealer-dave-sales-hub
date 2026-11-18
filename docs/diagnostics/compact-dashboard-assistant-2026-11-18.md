# Compact dashboard assistant

## UI scope
- Manager and salesperson dashboard ExecutiveAssistant now defaults closed behind one 48px circular Bot launcher at bottom right. Removed its inline wrapper, header, composer and tool footprint; existing dashboard content reclaims the space.
- Existing conversation/results/voice/priority controls now live in a 400px maximum-width corner panel, constrained by phone width and dynamic viewport height. Explicit minimize and Escape return focus to launcher; unsent text, conversation and media owner remain mounted. Minimize does not silently end an active call; launcher shows microphone state and reopens existing End control.
- Existing unresolved-priority ring/count remains real and persistent; no dismissals or new status writes. Removed dashboard bubble footprint only. Specialist dock remains accessible through Expand and other staff pages; its overlapping dashboard launcher is suppressed.
- Existing internal identity, roles, calls, public Dave, CRM workflows and themes unchanged; no new assets or backend changes.

## Actual checks
Signed-in HiLine manager `/d/18e41ad9-fe06-407b-9533-d02c7c1830b9` and salesperson `/c/18e41ad9-fe06-407b-9533-d02c7c1830b9`, using existing authorized account. Chromium preview at 1280×1800, 320×740 and 390×844, each Modern/Sales Tower:
- closed initially; single icon launcher measures exactly 48×48;
- opens existing controls; panel bounds stay within screen and below top fixed navigation;
- minimize/reopen retains unsent question; Escape closes; reload defaults closed;
- inspected desktop Modern and narrow Tower screenshots; no page errors.
- Appearance preference writes intercepted during QA; no conversation sent, paid voice call, real dealer write, alert or invitation.
- Four tests across DashboardAssistant and use-live-voice: existing theme-state owner retention, tenant reset/cleanup and microphone lifecycle. Automatic build OK; diff whitespace check clean.

Physical Android/iOS/PWA, live audible voice, keyboard resizing and separate nonmanager auth principal were not retested; `/c` used the same verified account. No authorization changes or new grants. Curtis owner ASSIGNED unchanged. Not published.

Preview: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app

Production unchanged: https://newlook.dealeriq.co