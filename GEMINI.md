# Agent Instructions

Read `CLAUDE.md` and `HANDOFF.md` first (including after any context compaction).

- **Start of session:** `git fetch origin` and pull `origin/main` (if clean) before editing, then read `HANDOFF.md`.
- **End of session:** verify `npm run build`, update `HANDOFF.md` ("Latest session", moving the prior entry to "History"), commit, and push to `origin/main` so local files, GitHub, and the next agent (Claude Code or Gemini in Antigravity) stay in sync.
