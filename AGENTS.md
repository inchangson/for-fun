# Private document site

- Keep this a static, Korean-language encrypted travel-planning document site. Use the travel journal in commit `4cdbae5` as the layout and interaction reference. Keep the current full-document encryption and lock lifecycle. Never restore historical public trip data or partial unlocking.
- Encrypt the entire document: title, navigation labels, body, schedule, project context and source links. Public HTML/JS/CSS may contain only the generic lock shell and renderer. Do not put document content in source, attributes, URLs, metadata, logs, source maps, tests, or Git history.
- `.private/` is local-only, ignored by Git, outside Vite's web root. Source JSON, passwords, backups and private review artifacts stay there. Serve/deploy only `dist/`, never the repository root. Public data must not import private source files.
- Use Web Crypto PBKDF2-SHA-256 (600,000 iterations), random 16-byte salt and AES-256-GCM with fresh 12-byte IV. Authenticated decryption and schema validation fail closed.
- A global toggle unlocks all document content. Hold decrypted data only in tab memory across internal hash navigation. Route IDs must be opaque. Browser title remains generic. Never store plaintext/passwords/keys in browser storage, URLs, analytics, or logs.
- Clear password/key references after use. OFF, reload, pagehide and BFCache restoration lock the app; cancel pending unlocks so stale results cannot reveal content. Remove decrypted DOM and hrefs on locking.
- Render decrypted text with textContent, never innerHTML. Validate private links as HTTPS without credentials; create hrefs only after unlocking. Do not promise forensic memory erasure or revocation of previously viewed data.
- Self-host JS/CSS. No third-party requests for document rendering. Preserve source attribution inside the encrypted document. Verify program details using official sources and record verification dates. Distinguish evidence from interpretation and proposals from approvals or bookings.
- On privacy/build changes, run crypto and artifact-leak tests plus browser unlock/lock/reload/navigation/race tests, mobile layouts and static subpath hosting. Tests must not print private values or capture decrypted DOM in failure artifacts. Keep screenshots/trace/video disabled and close test pages before failure snapshot capture.
- Preserve the existing deployment configuration. Do not send team messages, make reservations or purchase tickets.

## Travel journal default

- Start with an overview and dated chapter cards. Each chapter follows numbered stops in order, with map links, nearby options and previous/next navigation. Include a place directory and checklist when relevant.
- Preserve the warm paper palette, red accents, large cover and mobile reading order. Keep all trip-specific visuals and attribution encrypted. No remote tiles or image requests during rendering.
- Lead with a wide landscape photo, dated photo cards and representative venue photos. Collect usable public images during authoring only. Verify the subject, remove metadata, optimize locally and record credit and source. Clearly distinguish illustrations and general scenery from actual venue photos. Leave no empty frames.
- Draw static daily maps locally from verified points and geographic data. Number stops, distinguish optional places, label schematic connections, separate distant legs and retain map attribution. Never submit a private itinerary to a routing or image service.
- Follow the author's own Korean phrasing. Prefer short notes, keep personal asides and avoid formulaic advice. Preserve qualifiers and put source details in unobtrusive captions.
- Check image decoding, source links, map enlargement, external requests and removal of images and dialogs on lock. Keep media and coordinates out of public assets and test output.
- The conference layout, fixed-length summaries, star ratings and rationale pages are not template requirements. Treat the current schema as an implementation constraint, not the design reference.

## Project-local skill

- For travel journal UI, layout changes, travel planning, itinerary edits, research, template reuse, or a new trip in this directory, first read [private-travel-plan](skills/private-travel-plan/SKILL.md) and follow it together with these privacy rules.
- The skill applies only to this repository. It describes reusable structure, not the current trip's private content. Read the current local document only as needed; never echo its contents or credentials to tool output.
- Use `.private/details.json` as the local working document and `.private/password.txt` as the local credential source. Neither belongs in the skill, public examples, or Git. If only the encrypted document exists, decrypt locally with an authorized credential and validate before saving the local source; never guess missing content.
- Current purpose is an encrypted travel-planning document. Historical README wording and the unrelated `lunch-prank-static-site` skill must not override this workflow.
