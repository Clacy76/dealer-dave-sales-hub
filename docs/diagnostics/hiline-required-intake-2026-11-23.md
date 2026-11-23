# Hi Line website required intake — preview only, November 23, 2026

## Result
- Exact Hi Line `/embed/hiline` and `/talk/8024f169ea109987e14907f0eb65a5a2?src=website` now require name, email, valid contact phone and an unchecked affirmative dealer inquiry/contact agreement. Email verification uses typed code inside the same iframe. Phone is explicitly NOT SMS-verified; no SMS provider or paid call was added.
- Chat automatically opens after verified identity + valid contact/consent + backend readiness. Current shared production remains **Blocked / setup pending**, not guest-enabled. Required gate `HILINE_WEBSITE_BINDING_READY=false` remains off.
- Existing staged account binding is reused. Proposal 11 adds one atomic, idempotent website inquiry on existing customers/conversations/dave_qr_chats, with current same-store public vehicle binding. Retries/resumes do not create another lead/thread. No matching typed contacts to unrelated or historical records; no anonymous history claim.
- D.A.I.V.E. continues after lead linking, pauses only when staff handoff/status requires it. Completed customer/assistant pairs mirror into the existing CRM conversation once per request. Existing handoff request/claim permissions remain authoritative.
- Recent inventory-price/budget response fix is retained. Verified caller authorization now accompanies inventory RPCs; direct anonymous/other-account access to bound sessions is denied by proposed wrappers. Existing unbound printed sign RPC compatibility remains unchanged, not a website access grant.

## Evidence actually run
- Disposable Postgres on explicit `/tmp/hiline-fixture/socket:55461`, no managed credentials: proposals 10/11 plus actual CRM RLS, sign inventory/turn/photo and existing handoff/claim SQL. Required contact/consent; unverified/anonymous identities; cross-account, cross-store, hidden/stale vehicles denied; one lead/conversation across retry; secret rotation; turn dedupe; owner reads, other-tenant/shopper denial, consultant denial before assignment and visibility after authorized claim; pause after takeover; printed QR compatibility passed.
- Actual `qrChatStart` / `qrChatTurn` handlers against local Postgres with AI mocked: exact “I am looking for an SUV”, “SUV under $25k”, genuine financing question; correct recorded $24,900 recommendation and lender-review answer, three completed pairs, identical retry results, one linked inquiry. Dedicated integration test passed with `HILINE_LOCAL_SQL_FIXTURE=1`.
- 400 shared consumer/D.A.I.V.E./CRM regressions passed; local integration excluded by default and separately passed; seven entry-screen tests passed, including in-frame code/wrong-code recovery.
- Browser: exact app routes served locally under intercepted `https://newlook.dealeriq.co`, parent fixture at `https://www.hilinemotorsinc.com/fixture-only`; no production fetches for app/auth mutations. Desktop and 390px iframe plus 390px standalone fallback: missing-phone blocked before mail, wrong code recovered, synthetic code success automatically opened chat, selected vehicle retained, first grounded SUV reply, temporary reply failure/retry, Browse inventory, reload/resume, one lead. Phone storage-clear fixture required reverification and resumed one inquiry. No page errors. Synthetic auth and mocked AI; not proof of hosted email delivery or actual Safari cookie policy.
- Latest automatic build: OK. No unresolved compilation errors.

## Production prerequisites confirmed, release steps
Read-only shared DB query: `dave_qr_start_verified` absent; `dave_qr_hiline_start` absent. Both SQL proposals remain unapplied.
1. Approve global sign-in email template adding `{{ .Token }}` (typed code). Previously audited email is link-only; no global auth/email configuration changed here. Retain existing links for other sign-ins; do not auto-confirm or disable protections.
2. Review deployed definitions/permissions, then approve applying `docs/remediation/10-verified-sign-chat-binding.sql`, followed by `11-hiline-website-intake.sql`. Proposal 11 fails on unexpected deployed turn/resume definitions rather than overwrite them blindly. Revalidate against approved isolated hosted staging when available; current proof is disposable local SQL/auth/browser fixtures.
3. Enable ONLY `HILINE_WEBSITE_BINDING_READY`; keep vehicle/other-sign verified readiness unchanged. Stage source changes from this request with necessary earlier verified/guest and shopping fixes, including caller-bearing inventory authorization. Do not publish unrelated branch work.
4. With approval, perform narrow reviewed deployment, test real code receipt in original widget, first text reply, reload, CRM turn visibility and staff takeover using an approved test inquiry. No whole-branch publication performed.

## Exact links and DealerSync requirements
- Preview embed: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/embed/hiline (requires trusted parent handshake).
- Preview standalone: https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/talk/8024f169ea109987e14907f0eb65a5a2?src=website
- Intended live iframe: https://newlook.dealeriq.co/embed/hiline
- Intended live fallback: https://newlook.dealeriq.co/talk/8024f169ea109987e14907f0eb65a5a2?src=website
- Authorized CRM: https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/leads and https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/conversations
- DealerSync needs **no new change** if it already loads the existing DealerIQ launcher, exact embed, reviewed origin/source handshake and `allow="microphone; autoplay"`. No credential/contact data travels in URL or parent messaging. Production wrapper installation not newly audited.

Owner: existing legitimate access preserved; no grants changed; new owner assignment not needed. Staff SQL tests used isolated named roles, not live staff mutations. No shared production DB/auth/email changes, live mail, CRM submissions, SMS, paid AI/audio or publication. Hardware voice, hosted end-to-end code delivery and production deployment remain unverified. Personal My Chats and other dealers/entries remain under their existing gates.
