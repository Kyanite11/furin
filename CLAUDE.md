# Agent Instructions (Claude Code / Gemini / All AI Agents)

The user switches back and forth between **Claude Code** and **Gemini in Antigravity**, both working directly on the local workspace at `D:\AI VIBE CODING\Furin` and syncing to **GitHub (`origin/main`, `Kyanite11/furin`)**. **Never edit files concurrently across both tools.**

Follow this protocol on **every session start, after every context compaction, and before stopping**:

## 1. Starting a session or resuming after `/compact`
1. **Sync from GitHub first:** run `git fetch origin` and check `git status`. If `origin/main` is ahead and the working tree is clean, run `git pull --ff-only origin main` before reading or editing files. (If there are uncommitted local changes, inspect them or alert the user before pulling so nothing is lost.)
2. **Read `HANDOFF.md` first** — especially **Current state**, **Open next steps**, and **Latest session** — to get up to speed on what the previous agent (Claude or Gemini) just built or changed.
3. Also consult `WISHLIST.md`, `ART-DIRECTION.md`, and `DESIGN-SYSTEM.md` as needed so all visual and UI work stays faithful to Fūrin's aesthetic.

## 2. Core project rules (always active)
- **No new dependencies** without asking the user first (raw WebGL2 + Vite + TypeScript only).
- **Graphics & performance:**
  - Dynamic shader loop bounds must use `+ uZero_` for Direct3D FXC compatibility.
  - Compile/link shaders asynchronously via `KHR_parallel_shader_compile`; never synchronously block on compile/link status.
  - Cap WebGL contexts and clean up temporary ones with `loseContext()`.
  - No "click to start" gates.
- **Taste & variants:**
  - Never pulse, flash, or zoom the whole frame on the beat. Music drives form and physics *inside* the artwork.
  - Warm, grainy, glowing, hypnotic, *shibui* — never harsh neon rave slop.
  - **Variants must change structure, geometry, count, layout, or behavior** — never just swap a color palette.
- Always run `npm run build` (`tsc --noEmit && vite build`) to verify zero type or build errors before committing.

## 3. Ending a round of work (handoff before stopping)
1. **Update `HANDOFF.md`:** move the previous **Latest session** bullet into **History**, and write a concise new **Latest session** bullet (`date · tool/model · what changed · what's next`). Update **Current state** and **Open next steps** if anything changed.
2. **Commit and push to `origin/main` without asking** (unless working on an explicitly requested feature branch), and confirm the push succeeded so the next agent/tool immediately sees your work.
