# Natural Voice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Listen plays a natural Piper voice made on this PC, falling back to the browser's speech without it.

**Architecture:** `news/voice.py` turns a story's spoken parts into one WAV (Piper, loaded once, last 30 kept);
`news/server.py` serves it; `web/listen.js` plays it with one shared `Audio` element.

**Tech Stack:** `piper-tts` 1.9.1 (`piper_tts.PiperVoice`), FastAPI, vanilla JS.

**Spec:** `docs/superpowers/specs/2026-12-15-natural-voice-design.md`

## Global Constraints

- Nothing leaves the PC; no paid service. Voice files in `data/voices/` (git-ignored).
- Default voice `en_US-lessac-medium`; `NEWS_VOICE` (environment, else `.env`) picks another.
- Pause between parts: 0.35 s. Cache: 30 stories. Files under 500 lines; asset version `?v=49`.

## Review Focus

- Piper not installed or the voice file missing: `/api/voice` says not ready, Listen uses the browser's speech.
- The iPhone: `play()` is called inside the tap (no `await` before it), or Safari refuses to play.
- Stop or another story while the audio is still being made: no sound from the stale one, not marked read.
- A synthesis error: 503 with the reason, and the page falls back to speech.
- Two requests for the same new story at once: made once (the lock), both get the audio.

---

### Task 1: `news/voice.py`
**Files:** create `news/voice.py`, `tests/test_voice.py`.
**Produces:** `listen_parts(article: dict, highlights: list[str]) -> list[str]` (same rule as `listenParts` in
story-data.js); `class Voice(voices_dir: Path = VOICES_DIR, name: str | None = None, load=None)` with `.name`,
`.ready() -> bool`, `.wav(key, parts: list[str]) -> bytes` (raises `VoiceError`).
- [ ] Tests (fake loader writing tones): parts rule; one WAV with all parts and pauses; cached per key (loader
  synthesizes once); not ready without the file; `NEWS_VOICE` picks the name.
- [ ] Implement; tests pass.

### Task 2: the endpoints
**Files:** `news/server.py` (`create_app(..., voice: Voice | None = None)`; the detail logic shared by
`/detail` and `/listen`), `tests/test_voice.py`.
- [ ] Tests: `GET /api/voice` → `{ready, voice}`; `GET /api/articles/{id}/listen` → `audio/wav`; 503 when not
  ready; 404 for an unknown id.
- [ ] Implement; tests pass.

### Task 3: the page, setup and docs
**Files:** `web/listen.js`, `web/index.html` (`?v=49`), `tests/test_ui_css.py`, `requirements.txt`
(`piper-tts==1.9.1`), `.gitignore` (`data/voices/`), README, `docs/DEVELOPER-GUIDE.md`, `docs/CHANGELOG.md`.
- [ ] Listen uses the server voice when `/api/voice` is ready, else the browser's speech; check in Edge (audio
  plays, Stop, switching stories, finishing marks read, fallback with the voice missing).
- [ ] Full test run with `--live`; restart News Forum; commit when the owner asks.
