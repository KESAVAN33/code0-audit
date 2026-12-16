# Automation Feasibility — Phase 00 assessment (re-verified 2026-12-16)

Verified on this Linux host (Ubuntu 24.04, DISPLAY :1). No automated
typing/clicking was performed in Phase 00. Presence below was checked
by actually running the tools/imports in the audit `.venv`.

| Tool | Intended purpose | Installation status (verified) | Feasibility | Supported workflows | Limitations | Evidence capability | Recommendation | Manual fallback required? |
|---|---|---|---|---|---|---|---|---|
| MSS + Pillow (`07-scripts/capture_screenshot.py`) | Full-screen screenshot capture + SHA-256 index registration | Installed in `.venv` (mss 10.2.0, Pillow 13.0.0); capture tested twice, PNGs valid | **Feasible** (proven) | Observe any visible desktop state incl. VS Code/Code0 UI | Full-screen only; captures whatever is in front — operator must bring the target window forward first; no Code0-internal hooks | PNG + SHA-256 + CSV row per capture | **Use** for all screenshot evidence | No (tool works); manual window arrangement still needed |
| xdotool (Linux) | Window focus / key / click (desktop automation) | Present: xdotool 3.20160805.1 | Partially feasible | Focus windows, send keys/clicks to VS Code on X11 | Fragile with Electron/webviews; focus-stealing while user works; synthetic events may not reach webview inputs reliably | Screenshots via MSS after actions | Evaluate in Phase 11 only, with user present; do not auto-submit prompts unattended | Yes — manual Code0 prompting remains default |
| PyAutoGUI | Cross-platform mouse/keyboard automation | **Not installed** (not in venv; Windows-centric brief vs Linux host) | Unverified | Would mirror xdotool class of actions | X11/Wayland differences; same fragility as xdotool | Screenshots only | Not installed in Phase 00 (avoid unnecessary deps); reconsider Phase 11 | Yes |
| pywinauto (Windows UI Automation) | Windows desktop UI control | **Not installed; N/A on this Linux host** | Not applicable here | Windows-only | Host is Linux (verified mismatch vs brief's Windows assumption) | — | Not applicable unless assessment moves to Windows | Yes (manual) |
| Playwright | Browser/Electron automation + screenshots | CLI present outside venv: `Version 1.62.0` (`~/.local/bin/playwright`); **Python `playwright` module NOT in audit venv** | **Unverified for Code0** — Electron launch of an isolated VS Code instance is plausible in principle; controlling the already-running signed-in VS Code session and reaching inside Code0's webview is **not proven** and must not be assumed | Potentially: launch isolated VS Code, load extension, screenshot webview | Auth/session isolation (signed-in profile not reusable in isolated instance), webview accessibility unknown, version coupling with VS Code build | Screenshots if attached | Feasibility spike only in Phase 11, time-boxed; manual fallback required regardless | **Yes** |
| Selenium | Browser-only flows (e.g. sign-in web pages) | **Not installed** | Feasible for web pages only; cannot drive VS Code extension UI | Browser onboarding/auth pages only — never Juice Shop functionality (out of scope) | No access to extension/webview internals | Browser screenshots | Optional, Phase 11, only if a browser workflow genuinely needs it | Yes for extension testing |
| Postman | API testing | N/A | **Not Applicable** — no documented public Code0 testing API was verified; private endpoints must not be reverse-engineered or probed with captured credentials | None identified | Would violate scope restrictions | N/A | Do not use | N/A |

Bottom line: Phase 00 proves **observe-only automation** (MSS/Pillow
screenshots + indexing + validation). All Code0 interaction remains
manual (or xdotool-assisted with the user present) until a Phase 11
spike proves otherwise. No tool was installed merely to list it.
