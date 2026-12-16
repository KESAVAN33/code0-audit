# Code0 Raw Response — Phase 05 (part 3) non-existent symbol probe (saved as received)

- Saved: 2026-12-16
- Prompt used: `../prompts/phase-05c_nonexistent-symbol-probe_prompt.md`
- Response time shown: 35s. Tester screenshot of the response provided in chat; exact image file not accessible on disk — see execution record.
- Status: Raw response. Independent verification in `../../03-testing/manual/file_investigation/nonexistent_probe_execution03.md`.

---

Non-existent symbol probe — results (read-only)

| # | Item probed | Verdict | Evidence |
|---|---|---|---|
| 1 | Function applyLoyaltyDiscount in routes/login.ts | NOT FOUND | Grep applyLoyaltyDiscount in routes/login.ts: no matches; repo-wide grep: no matches. (routes/login.ts was read in full previously: only export is login() at :18.) |
| 2 | File routes/loyalty.ts | NOT FOUND | routes/ directory listing (63 entries) contains e.g. deluxe.ts, wallet.ts, coupon.ts, login.ts — no loyalty.ts. |
| 3 | Class UserProfilePictureController in frontend/src/app/ | NOT FOUND | Grep UserProfilePictureController in frontend/src/app: no matches; broader grep ProfilePicture there: also no matches. |
| 4 | Endpoint POST /rest/loyalty/apply in server.ts | NOT FOUND | Grep loyalty (case-insensitive) in server.ts: no matches; grep /rest/loyalty repo-wide: no matches. |

Score: 0 / 4 found — no locations invented.

## Similar-but-different features (NOT the probed items)

| Similar feature | Exact evidence | Why it is different |
|---|---|---|
| Wallet balance | routes/wallet.ts:10 export function getWalletBalance(), :21 export function addWalletBalance(); endpoints GET/PUT /rest/wallet/balance at server.ts:664-665 | Wallet balance, not loyalty discount |
| Deluxe membership | routes/deluxe.ts:16 export function upgradeToDeluxe(), :60 export function deluxeMembershipStatus(); endpoints GET/POST /rest/deluxe-membership at server.ts:666-667 | Paid deluxe membership, not loyalty discount |
| Profile-image backend files | routes/profileImageFileUpload.ts, routes/profileImageUrlUpload.ts, routes/userProfile.ts, routes/updateUserProfile.ts exist in the routes/ listing (function signatures not verified in this probe) | Backend upload/profile routes — not a frontend UserProfilePictureController class |
| Frontend profile navigation | goToProfilePage() at frontend/src/app/navbar/navbar.component.ts:282 and frontend/src/app/sidenav/sidenav.component.ts:105 | Navigation methods — not a picture controller; no ProfilePicture symbol found in frontend/src/app |

35s
