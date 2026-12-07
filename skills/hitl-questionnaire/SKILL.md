---
name: hitl-questionnaire
description: Generate interactive Bootstrap 5 HITL questionnaire pages (with pre-selected recommended defaults, clickable ticket/file links, Mermaid diagrams, image lightbox, and browser/local-Whisper voice dictation) and ingest structured form responses via a dual Chat-or-Form approval path.
---

# HITL Interactive Questionnaire (`hitl-questionnaire`)

Every Human-in-the-Loop (`HITL`) pause in `cto-kit` (`G-1:init`, `G-2:intake`, `G-2:tech-design`, `G-1..G-5:gate`, `G-4:risk-signoff`, `G-4:verification-waiver`, `waive-gate`, etc.) supports **two equivalent response channels** backed by the same immutable governance state (`.cto-memory/reports/hitl-state.json`, `ledger.json`, and `journal.json`):

1. **Chat Channel (Direct Reply):** The user replies directly in the chat window; the orchestrator runs `approve-hitl ... --user-response "<verbatim reply>"`.
2. **Interactive Form Channel (Bootstrap 5 Questionnaire):** `request-hitl` automatically generates a self-contained Bootstrap 5 HTML questionnaire at:
   - `.cto-memory/reports/hitl-<CHALLENGE_ID>.html` (immutable per-challenge link)
   - `.cto-memory/reports/hitl-active.html` (always points to the latest open HITL)

## Mandatory Orchestrator Protocol on Every HITL Stop

Whenever you run `node .cto-kit/scripts/cto-flow.mjs request-hitl ...`:

1. **Still present the full structured summary & questions in chat** (never hide context behind a link alone).
2. **Include a clickable link to the generated interactive Bootstrap questionnaire** (`.cto-memory/reports/hitl-<CHALLENGE_ID>.html`) and tell the user:
   - Recommended defaults are already pre-selected.
   - Ticket IDs, file paths, Mermaid architecture diagrams, and images/mockups are interactive (clickable / zoomable).
   - Every custom answer and comment field includes a **microphone dictation button** (Browser Web Speech API `RU`/`EN` out of the box, plus optional Local Whisper endpoint configuration).
   - They can either **reply directly in chat** OR **fill out the form, click Submit, and say "submitted / принимай ответы" in chat**.

## Ingesting Form Responses

When the user submits the interactive form, it saves `.cto-memory/reports/hitl-response-<CHALLENGE_ID>.json` (either directly via the optional local receiver or via browser file save / `~/Downloads/hitl-response-<CHALLENGE_ID>.json`) and copies a clean formatted summary to their clipboard.

To ingest the form response and advance the gate, run:

```bash
node .cto-kit/scripts/cto-flow.mjs approve-hitl <GATE> --kind <KIND> --challenge <CHALLENGE_ID> --from-form
```

Or pass an explicit path:

```bash
node .cto-kit/scripts/cto-flow.mjs approve-hitl <GATE> --kind <KIND> --challenge <CHALLENGE_ID> --response-file /path/to/hitl-response-<CHALLENGE_ID>.json
```

`approve-hitl --from-form` automatically:
- Discovers `.cto-memory/reports/hitl-response-<CHALLENGE_ID>.json` or `~/Downloads/hitl-response-<CHALLENGE_ID>.json` (archiving a copy into `.cto-memory/reports/` if read from Downloads).
- Verifies strict `challengeId` parity against the active HITL checkpoint.
- Formats a complete, human-readable verbatim summary of every selected option, custom override, assumption toggle, and comment into `userResponse`.
- Records the structured `formAnswers` and `formResponsePath` in `.cto-memory/reports/hitl-state.json` and `.cto-memory/reports/journal.json`.

## Standalone Rendering & Optional Local Submit Server

To regenerate the HTML questionnaire for an already-open HITL (for example, to attach extra mockup screenshots or diagrams):

```bash
node .cto-kit/scripts/hitl-questionnaire.mjs render --challenge <CHALLENGE_ID> [--images path1.png,path2.png] [--repo <path>]
```

To enable one-click direct-to-disk submission (no browser save dialog) over `http://127.0.0.1`:

```bash
node .cto-kit/scripts/hitl-questionnaire.mjs serve [--port 4177] [--repo <path>]
```

## Voice Dictation Support

The Bootstrap questionnaire supports two dictation backends (configurable via the **Dictation** modal in the top bar, persisted in `localStorage`):

- **Browser Web Speech API (Default, zero setup):** Uses `SpeechRecognition` / `webkitSpeechRecognition` with instant `RU (ru-RU)` / `EN (en-US)` language toggle.
- **Local Whisper Endpoint (Optional):** Records audio via `MediaRecorder` and POSTs `multipart/form-data` (`file`) to a user-configured local endpoint (e.g. `http://127.0.0.1:8765/transcribe`, `whisper.cpp` `/inference`, or OpenAI-compatible `/v1/audio/transcriptions` returning `{ text }`).

## Artifact-First Multi-Locale Support (`locales.<lang>`)

All HITL context briefs (`intake-brief.json`, `tech-decision-brief.json`) and generated Bootstrap questionnaires (`hitl-<CHALLENGE_ID>.html`) are **first-class localized artifacts**:

- Set `projectProfile.preferredLocale` (e.g. `"ru"`) in `.cto-memory/reports/ledger.json` whenever the stakeholder / CTO communicates in a non-English language.
- Authors (`product-manager`, `systems-architect`) MUST include full localized content under `locales.<lang>` (e.g. `locales.ru: { contextBrief, featuresDraft, grayAreas, questions, explicitAssumptions }` or `locales.ru: { contextBrief, architectureOptions, diagrams, entryPointsAndTrustBoundaries, spofsAndScaleSeams, adrDrafts, ctoQuestions }`) alongside canonical English.
- `intake-brief.mjs` and `tech-decision-brief.mjs` deterministically fail validation if `projectProfile.preferredLocale` is non-English and `locales.<lang>` is missing or contains untranslated English placeholders.
- Toggling `EN | RU` in the Bootstrap questionnaire switches 100% of prose, gray areas, questions, options, assumptions, diagram captions, and tables while preserving any answers or dictated comments already entered in the form.
