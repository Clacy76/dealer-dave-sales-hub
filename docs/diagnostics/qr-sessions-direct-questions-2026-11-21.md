# Public D.A.I.V.E. session visibility and direct-question fixes

## Preview result
- CRM → Conversations → **D.A.I.V.E. sessions** opens the stable saved-session sidebar and selected read-only transcript. The normal inbox/handoff filters and existing takeover workflow remain available.
- Exact HiLine preview path: `https://id-preview--5255f90f-be74-43ae-a104-bcbbed2984a9.lovable.app/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/conversations`.
- Existing dealer Website Chat Analytics now links to the same Conversations viewer: `/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/website-chat`. Platform analytics links only when a specific dealership is selected; platform role alone does not grant transcript access.
- Customer vehicle path remains `/v/478afec8180147ba`; shared website entries remain `/embed/hiline` and `/talk/8024f169ea109987e14907f0eb65a5a2`.

## Diagnosed persistence and authorization
- Normal vehicle QR text calls `vehicle_chat_append`; delegated live voice calls the **same RPC** after generating a completed answer. Both persist customer/assistant pairs in `vehicle_chats`. They create/update `conversation_messages` only **after** a conversation link exists. Existing Conversations queried only `conversations`, so unsubmitted sessions were invisible.
- Shared showroom/website uses `dave_qr_chats`: `dave_qr_turn` admits/persists the pair, then `qrChatTurn` replaces that request's answer and adds known entry/input tags. Polling can briefly show the admission reply before final replacement; failed final generation can leave the admission reply. No new persistence or thread bridge was introduced.
- Deployed policies inspected read-only: vehicle sessions permit active dealership membership (and the shopper's linked account). Website sessions permit dealer owner/admin (`sales_manager`) or membership plus the assigned customer. No platform-wide transcript bypass was added.
- New server readers require authenticated active membership, use **context.supabase under existing RLS**, filter every read by dealership and selected detail by session ID. List selects no transcript/contact/secret columns. Detail exposes customer/assistant text and actual input tags only. Responses are no-store.
- Curtis: platform owner **ASSIGNED**, HiLine active dealership **owner** confirmed read-only. No grants changed. Broad membership-based vehicle-session RLS remains unchanged; the user was informed of that difference. No expansion to unlinked website sessions for consultants.

## Historical Silverado evidence
- Metadata-only production check found two retained unlinked sessions: older `ec1b268d-6f49-4c11-9d9e-850f3bcb70aa` (3 turns, 7 stored entries, one live-session count) and newer `7afd3fb3-3938-4d4d-ad7d-bceb27582db8` (16 turns, 33 entries, one live-session count at inspection).
- Curtis's actual authenticated UI read listed **69 authorized saved sessions** and selected the older Silverado session: 3 completed turns, No lead submitted, saved messages rendered. Transcript content was not logged or copied to this report; screenshot masked it. No unlinked data was retrieved through an admin client or public chat secret.
- All production REST writes were intercepted and blocked during browser checks. The existing shared shell attempted `alerts_sweep`; it was blocked. No reader writes, mark-read upserts, lead creation, chat submissions or public QR scans executed.

## Live updating and honest metadata
- List and selected detail poll every 5 seconds while visible; background polling disabled. Creation order/stable IDs preserve sidebar order and selected session as completed turn counts change. No raw microphone recording/storage was added.
- Selected transcript scrolls with updates only while near its end, so reviewing earlier turns is not forcibly interrupted.
- Website last-active uses persisted `last_turn_at`; website/QR/input labels reuse the existing analytics customer-entry tags. Untagged history is Unknown.
- Vehicle writer has **no** last-turn timestamp or mode tag. Older last-active/input modes remain unavailable; `live_sessions` is not used to label individual turns as voice. During this browser view, a rising turn count creates an explicitly **Observed** recent-activity time, not a fabricated historical timestamp or “currently speaking” assertion. Recent activity is a 2-minute window; idle/no evidence remains Activity unknown. Expired sessions remain readable under retained authorized scope.
- Latest 200 sessions per source are listed; caps disclosed. This is saved-turn visibility, not a full audio/call recording or proof the shopper heard an interrupted answer.
- Customer text/voice and website screens now disclose dealership-authorized message review before/while chatting; existing affirmative contact/follow-up consent and draft legal links are unchanged. No new consented outreach is inferred from chat use.

## Direct-question regression and fix
- Discovery stage 0 previously swallowed any non-OTD/non-handoff reply before examining vehicle topics. `guidanceKind` also recognized “tow”/“towing” but not **“tows”**. Thus the exact correction could repeat Academy discovery.
- Actual public text/live handlers now call deterministic vehicle guidance **before** walkaround. Direct factual vehicle questions interrupt tour handling. Explicit discovery rejection clears tour state until explicitly requested again; ordinary tour continuations/selection, OTD, handoff and service flows preserved.
- Exact test: “I am not worried about that right now, just tell me what this 2019 Silverado tows” after saved discovery. Both actual handlers returned identical conditional Chevrolet figures immediately, with no discovery/generic current-car question or paid AI generation.
- Read-only cached VIN facts confirm 5.3L L84, automatic 8-speed and 4WD, but not axle, cab/bed or installed Max Trailering rating. No exact rating invented. Existing manufacturer-authored 2019 chart (third-party archived copy) gives conditional Crew Cab 4x4 5.3L/8-speed figures: **9,600 lb with 3.23 axle; 11,400 lb short box or 11,300 lb standard box with 3.42 AND Max Trailering**. They remain explicitly not confirmed on this VIN; relevant next step is the actual driver-door trailering label/configuration.
- Sources preserved: Chevrolet owner's manual `https://www.chevrolet.com/ownercenter/content/dam/gmownercenter/gmna/dynamic/manuals/2019/Chevrolet/silverado-1500/2019-chevrolet-silverado-1500-owners-manual.pdf`; archived chart `https://fifthwheelst.com/documents/silverado/2019-chevrolet-trailering-guide.pdf`.

## Tests actually run
- **270 tests passed, 37 files**: all `src/lib/dave` tests plus session reader guards, CRM handoff/presence/vehicle context, analytics and admin access. Includes actual text/live-handler routing, retained unlinked reads, completed-turn refresh, nonmember denial before reads, guessed cross-tenant detail denial and simulated existing consultant/assigned-website RLS behavior. No live lower-role account was impersonated.
- Actual authenticated Curtis UI historical path verified as above with all writes blocked.
- Synthetic staff UI at **1280×1800** and **390×844**: stable sidebar/selection while polling, newly completed turn automatically rendered, observed recent-activity state, historical selection isolated, website voice/source tags, no duplicate threads, no horizontal overflow or page errors. The shell alert sweep was blocked in both fixtures too.
- Build initially identified incorrect member RPC argument names; corrected to the generated/deployed contract. Latest build OK. No unresolved build error at completion.
- Hardware audible voice, native recognition/pronunciation and actual other-role end-to-end account checks remain unverified. No paid provider call or live customer message sent.

## Deployment
- **Working:** preview saved-session readers/viewer and direct-question routing.
- **Needs source data:** exact Silverado towing configuration, historic per-turn timestamps/modes and full call completeness cannot be reconstructed from existing persistence.
- No migrations, production mutations, provider changes, publication or domain changes. Existing unrelated unpublished branch work remains; whole-branch publication is not a scoped release.
- Live application `https://newlook.dealeriq.co` is unchanged. Deployment requires owner review/approval.