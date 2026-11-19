# Lib notes
- Richardson showroom styling matches only the verified existing sign token in `qr/showroom-brand.ts`, not dealer-name guesses; it changes presentation without authorizing access or altering QR mappings.
- Assistant display branding resolves only exact legacy aliases through `assistant-brand.ts`; keep stored persona names, spoken prompts and link identifiers intact to preserve customization and integrations.
- Workspace tool access uses verified membership capabilities in `workspace-access.ts`; deal AI rechecks management on the server. Distinct GM/GSM/finance roles and narrower database policies remain blocked pending isolated approval, never substituted with client job titles.
- Palettes: first seven are CSS-rule palettes; team sets and custom derive tokens from two hex swatches via `palette-color.ts` inline vars, so new sets need only data.
- Handoff presence (On lot / Online / Location unconfirmed) is derived in pure `src/lib/crm/handoff-presence.ts` from entry channel, shopper-stated presence saved in the QR chat submission and explicit transcript statements; it is display/routing only, never authorization, and a QR scan alone never asserts presence.
