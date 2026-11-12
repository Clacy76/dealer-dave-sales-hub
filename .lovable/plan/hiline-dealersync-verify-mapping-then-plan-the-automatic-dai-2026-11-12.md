# HiLine DealerSync: verify mapping, then plan the automatic daily read

Nothing here has been tested beyond the owner's screenshot. No edits, imports, deploys or Cloudways changes are made by this plan until approved.

## Answers from the current code

- **"Photo URLs 0"** — the Shadow CSV check runs with no photo column chosen (hardcoded empty). It never looked at photos. It does not mean the file has no photos. Photo links, even when mapped, are only counted — never downloaded, shown or approved.
- **Dealer authorization** — the check runs only for owners of that dealership, reads saved inventory under existing access rules, and holds the whole file if any row has a DealerID other than the one entered (HiLineMotors). It does not prove DealerSync is authorized for HiLine; that remains the signed authorization.
- **VIN/stock stability** — the check matches by VIN, then stock number, and reports duplicates/conflicts (0 here). It does not confirm stock numbers stay the same day to day; that needs two or more daily files compared.
- **Existing photos** — the check changes nothing. The real importer (commit_inventory_import) does not delete photos; approved photos live in private storage separately from CSV data.
- **The 1 absent vehicle** — it is never archived or marked sold. After a clean, complete file, the future importer only sets a "missing since" flag for review. 5.0% is under the 20% hold limit.
- **233 vs ~300 expected** — not explained yet. Possible causes: the file contains only active/retail stock (DealerSync said sold/removed are left out), wholesale/in-transit units are excluded, or the expected number was from another source. DealerSync needs to confirm.

## Step 1 — Verify mapping (small, no inventory writes)
1. Let the owner pick the photo column and see the 29 detected column names and the field each one maps to (year/make/model/price/mileage/photos).
2. Show a short, redacted list of the 214 "new" VINs and the 1 absent VIN so the owner can spot-check them against DealerIQ 1.
3. Ask Alex Garcia (DealerSync) for: the expected count and filter rules, the photo column name and separator, and when the daily file is finished writing.
4. Run the check on 2–3 daily files to confirm stock numbers and VINs stay stable.

## Step 2 — Automatic daily read (after Step 1 is approved)
Cloudways stays unchanged; DealerIQ 1, QXO/SRS/ABC and the source file are only read.

```text
Cloudways file (read only) --SFTP read--> DealerIQ 2.0 scheduled job
  -> private staging copy (hash, size, time)
  -> same validation as Shadow CSV check
  -> held for owner review (first runs)  -> owner approves -> commit_inventory_import
```

1. Owner adds SFTP host/user/password (or preferably an SSH key) in Project Settings → Secrets — never in chat.
2. Add a read-only SFTP pickup: download only `/public_html/data/dealersync-dealeriq.csv`; never write, rename or delete; skip if the file is still changing.
3. Store a private staging copy per day; run the existing validation; record results and errors.
4. First 1–2 weeks: shadow mode only (results displayed, nothing imported).
5. After owner approval: import through the existing safe importer (VIN-then-stock, manual overrides respected, "missing since" flag only, holds on bad/partial files).
6. Daily schedule plus manual "check now" button and status page.

## Prerequisites / blockers
- SFTP library compatibility with DealerIQ's hosting is unproven; it must be tested first. If it fails, use the fallback: a small read-only bridge on Cloudways sending signed HTTPS uploads (needs owner approval to place a script on the shared server).
- The SFTP account appears able to write (rw-rw-r--). Ask Cloudways for a read-only or key-restricted account if possible; our code will only read either way.
- Cloudways may block outside SFTP connections by IP; check whitelisting.
- A HiLine feed source and private staging storage must be created; the live-feed safety lock stays on until shadow runs pass and the owner approves.
- Publishing is required before a schedule runs on the live site; not done without approval.

## Technical details
- Photo cause: `ShadowCsvCheck.tsx` passes `imageColumn: ""`, `photosAuthorized: false` to `reviewInventorySnapshot` (`snapshot.ts`).
- Missing logic: `missingAction: "review_only"`, threshold `maxMissingPercent: 20`.
- Existing receiver `api/public/feeds/$sourceId` stays 503-locked; `direct-stage.server.ts` is unwired.
