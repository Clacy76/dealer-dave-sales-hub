# D.A.I.V.E. voice and AI cost audit, plus a proposed per-dealer cost meter

## Audit findings (read-only; based on code and gateway logs)

### What powers each piece (verified in code)
| Function | Provider / model | Billed to | Evidence |
|---|---|---|---|
| (a) Dave's written answers | Lovable AI: `openai/gpt-6-astra` (customer chat); `openai/gpt-6.1-terra` (deal and feed helpers) | Workspace Lovable credits | `src/lib/dave/vehicle-chat.functions.ts:67`, `qr.functions.ts:54`, `shopping.functions.ts:30`, `vehicle-intel.server.ts:48`, `src/lib/deals/dave.functions.ts:55` |
| (b) Speech-to-text | The phone or browser's built-in dictation (`SpeechRecognition`). Free, with no Lovable charge. In live mode, the live model listens directly. | Device or browser vendor | `src/components/assistant/useDictation.ts` |
| (c) Text-to-speech | Lovable AI `google/gemini-3.1-flash-tts-preview`, with a free browser voice as fallback | Workspace Lovable credits | `src/lib/dave/voice-tts.functions.ts:23`, `useDaveSpeaker.ts` |
| (d) Real-time voice with interruption | Lovable AI `openai/gpt-live-1`, which hands questions to `gpt-6-astra` | Workspace Lovable credits | `src/lib/dave/live-relay.server.ts:32` |
| ElevenLabs | **Not in use.** The old adapter only runs when `ELEVENLABS_API_KEY` exists. That secret is absent, so nothing is sent to ElevenLabs and nothing is charged there. | n/a | `src/lib/dave/voice.server.ts` |

- **Keys:** `LOVABLE_API_KEY` is managed by Lovable and kept on the server only. No OpenAI, Google or ElevenLabs key is owned by a customer or a dealer.
- **Other paid keys present (names only):** `FIRECRAWL_API_KEY` is used for web spec checks. `GOOGLE_MAPS_API_KEY` and `GOOGLE_MAPS_BROWSER_KEY` are used for maps. The browser maps key is meant to be public, but it should be restricted to your website addresses with Google.
- **AI keys in the browser:** none were found.

### Gateway logs (actual)
- The last 7 days had 149 AI requests. In the 40 most recent requests I sampled:
  - 24 written chat answers (`gpt-6-astra`), about 0.04–0.13 credits each
  - 5 helper calls (`gpt-6.1-terra`), about 0.003–0.005 credits each
  - 9 spoken replies (Gemini voice)
  - 2 live voice sessions
- I have not yet read the per-request cost of the voice and live entries.

### Limits that already exist (database)
| Limit | Value | Evidence |
|---|---|---|
| Messages per customer QR chat | 30 | migration `0049` |
| Messages per older general chat | 80, at least 2 seconds apart | migration `0035` |
| Spoken replies per chat | 120 | `0052`/`0053` |
| Live voice sessions per chat | 6 | `0052`/`0053` |
| Each chat expires after | 14 days | `0049` |
| Text sent to speech | at most 400 characters per call | `voice-tts.functions.ts:40` |

- **No per-dealer or monthly money cap exists.** The limits above are per chat only. Many chats can still add up without any ceiling.

### Where to see usage and cost
| What | Where |
|---|---|
| AI requests, tokens and credits | This project → More → AI (per-request logs) |
| Workspace credits | Settings → Plans & credits |
| Hard spending caps and alerts | Settings → Usage limits & alerts. You can cap AI or Run credits for this project and choose to block when the cap is reached. |
| ElevenLabs dashboard | Not applicable; it is not in use |

### Unknown or unverified
- The exact credit cost per live-voice minute and per spoken reply. These can be read from the logs at no cost.
- Which dealer each logged request belongs to. The logs do not record the dealer today.

### Estimate formula (illustrative only, not measured)
- Cost per chat ≈ turns × (0.05 credits for a written answer + cost of one spoken reply, if voice is on) + live minutes × live rate.
- **Example:** 10 demo chats of 12 turns, text only ≈ 10 × 12 × 0.05 ≈ 6 credits. Voice adds the unmeasured spoken-reply and live costs on top.

## Proposed build (only after you approve)
1. **Per-dealer usage record (database).** Each AI call made for a dealer's chat writes one row: dealer, chat, type (text / voice / live), model, tokens, live seconds and estimated credits. The server writes these rows; managers of that dealer can read their own.
2. **Per-dealer monthly budget.** The owner sets a monthly credit cap per dealer, plus a warning level.
   - At the warning level, managers get an alert.
   - At the cap, the server switches to free fallbacks first: the browser voice and typed chat.
   - After that, Dave offers "leave your details and the team will follow up". The chat is never cut off silently.
3. **One shared server check** runs before every AI, voice or live call, so the budget cannot be bypassed from the screen.
4. **A small Usage card** in dealer settings shows month-to-date estimated credits by type, against the cap.
5. **Tests** for: cap reached → fallback; warning → alert; dealer A's usage never counts toward dealer B.
6. **No changes to:** keys, billing or providers. ElevenLabs stays off.

Workspace-level hard caps (Settings → Usage limits & alerts) remain the outer safety net and need no code.
