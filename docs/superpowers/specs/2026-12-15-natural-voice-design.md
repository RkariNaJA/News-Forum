# Listen with a natural voice on this PC (design)

Approved by the owner on 2026-12-15. Follows `2026-12-15-listen-design.md`.

## Why

The browser's voices on this PC are Windows' old Microsoft David and Zira: robotic and hard to understand.
The owner wants a natural voice that stays private and free.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **1 (chosen)** | Piper (`piper-tts`, open source) on this PC: the server turns the summary into audio | Private, free, offline; the same voice on the PC and iPhone; an install and a ~60 MB voice file; a second or two per new story |
| 2 | Edge's "Online (Natural)" voices | Almost no work; the text goes to Microsoft; Edge only |
| 3 | iPhone "Enhanced" voices | Private; iPhone only |

## Design

- `news/voice.py`: loads the Piper voice from `data/voices/<VOICE>.onnx` (git-ignored) on first use and turns
  text parts into one WAV, with a short pause between parts. `VOICE` defaults to `en_US-lessac-medium`; the
  `NEWS_VOICE` environment variable or `.env` line picks another downloaded voice.
- What is read is the same as before: outlet, headline, the key sentences (no trailing photo credit), else the blurb;
  built on the server (`listen_parts`), mirroring `listenParts` in `web/story-data.js`.
- `GET /api/voice` → `{ready, voice}`. `GET /api/articles/{id}/listen` → `audio/wav`; 503 when Piper or the voice
  file is missing. The last 30 stories' audio is kept in memory.
- The page plays it with an `<audio>` element: Listen, Stop, `l`, one story at a time and "finishing marks it read"
  are unchanged. Without the voice (503 / not ready) it falls back to the browser's speech.
- Setup: `pip install piper-tts`, download the voice, restart News Forum.

## Non-goals

A voice picker in the page; several voices at once; MP3 encoding (WAV is fine on this network).
