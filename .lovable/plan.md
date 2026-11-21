# Hi Line website chat: analytics audit (read-only, no changes)

## 1. Ownership: yes, this project owns the widget
- The Hi Line website (https://www.hilinemotorsinc.com) loads `https://newlook.dealeriq.co/hiline-dave.js` (`public/hiline-dave.js`). The script only runs on that exact website.
- The widget opens `https://newlook.dealeriq.co/embed/hiline` (`src/routes/embed.hiline.tsx`). Its "open in a new window" link goes to `https://newlook.dealeriq.co/talk/8024f169ea109987e14907f0eb65a5a2`.
- Identifiers (`src/lib/dave/website-embed.ts`):
  - Dealership: Hi Line Motors `18e41ad9-fe06-407b-9533-d02c7c1830b9`.
  - Source: showroom sign token `8024f169ea109987e14907f0eb65a5a2` (sign "Showroom Dave", campaign `showroom`).
  - The page passes the VIN of the car being viewed only through a message the embed checks against the Hi Line website address.

## 2. What is recorded
- **Chat boxes, per session (`dave_qr_chats`):** dealership, sign, transcript, captured facts, number of turns, time of the last turn, test flag, plus links to a customer and a conversation once a follow-up is sent.
  - Live data checked read-only: 45 sessions, Nov 18 19:28 to Nov 20 19:28 UTC, none marked test.
  - 2 sessions are linked to CRM conversations.
- **Scans (`signage_scans`):** dealership, sign, campaign, placement and time. No IP address or GPS is stored. 2 rows exist for this sign.
  - Website widget opens are probably not all counted as scans. I haven't checked this.
- **Follow-ups:** `qrChatSubmit` writes an entry value (`website` or `qr`) and a presence value. Those feed the CRM Conversations handoff badges.
- **Website voice:** nothing is recorded on the server. Voice runs entirely in the shopper's browser (browser listening and browser speech). Timing marks (`hiline.voice.*`) stay in the visitor's browser only. Spoken turns are stored the same way as typed turns. There is no voice/text flag and no count of voice sessions.

## 3. Where staff can see it today
- **Dealership owner/manager:**
  - Scan totals per sign: `https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/signage`, then the "History & scans" tab. Requires owner or an inventory role, or being the sign's assignee.
  - Chats that became leads: `https://newlook.dealeriq.co/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/conversations`, with the Needs handoff filter. Shows transcript, vehicle and badges.
  - Who can read raw chats: managers see all of them. Other staff see only chats tied to customers assigned to them.
- **Not available:** there is no screen listing all 45 sessions, including ones that never became leads. There are no turn or voice counts and no website-vs-QR breakdown.
- **DealerIQ Super Admin:** `https://newlook.dealeriq.co/super-admin` (directory, admins, Renquest) has no chat or voice analytics. Database access rules give platform admins no special read access to these records. They can only see them through a membership in that dealership.

## 4. Other dealership websites
- `/talk/{sign token}` works for any dealer's showroom sign. The records and dealership isolation are the same as Hi Line's.
- The website launcher, the trusted-website check and VIN passing are hard-coded to Hi Line. Another dealer's website would need its own approved website address, dealership and token. There is no general setup screen for this yet.

## 5. What is verified and what isn't
- **Verified:** the code paths, the table columns, the access rules, and the read-only counts above.
- **Not verified:**
  - The live published build matches this preview. Recent widget changes have not been published.
  - Whether scans are counted for website opens.
  - Any backfill of older chats (there is none; data starts Nov 18).
  - How many chats came from the website versus the standalone link (the sign token is the same for both).
- **Gaps that could be built later:** a sessions/turns/voice report for owners, a voice flag per turn, a cross-dealer Super Admin view, and a general website embed setup per dealer.

No changes were made. Approving this does not build anything; tell me which gap, if any, to plan next.
