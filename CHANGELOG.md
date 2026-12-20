# Changelog

## v0.13.3 — 2026-12-20

### Fixed

- **Follow-up replies are appended after the original answer.** Earlier versions replaced the saved answer when a later assistant reply arrived in the study chat. The in-page answer card now keeps the original answer intact and adds each new follow-up below it, separated by a subtle divider (`追问解答`, then `追问解答 2`, …). Repeated observations of the same reply are de-duplicated, older answers remain readable, and the same card still updates automatically on the page.
- The stored answer limit was raised so the original answer and several follow-ups fit; if an extraordinarily long card approaches the limit, the newest follow-up is preserved instead of being discarded silently.

## v0.13.2 — 2026-12-20

### Added

- Context-aware questions: when asking from a selection, include up to 1,400 characters before it and 1,100 after it, and ask for a standalone reading first and a context-aware reading second.
- Answer cards now have read-aloud buttons for the highlighted source, the question and the answer, reusing the natural German/English voices with local fallback.

### Fixed

- **Follow-up replies now update the original webpage highlight.** Continue the conversation in a study chat and the plugin watches that chat for later assistant replies, writes the new answer back to the matching saved annotation, and refreshes its in-page answer card. Clicking an older highlight makes it the active one for the next follow-up. Pending requests are paused while a new question or retry waits, and watchers are cleaned up with the plugin.
- Translation reliability: sentence-by-sentence bilingual layout with source-matched typography, YouTube/feed pages, half-size centered video captions, and a persistent three-lane translation cache.

## v0.12.1 — 2026-12-20

### Fixed

- **Answers now appear in the target study chat's in-page answer card after auto-archiving switches conversations.** The pending question is seeded into the renderer's shared annotation store before switching, and the finished answer is written there directly. The destination page can therefore show the completed answer even when the original source webview has already been destroyed. The old-webview `finishQuestion` call remains only as a best-effort immediate update for the still-mounted page.
- Added regression coverage for this handoff: it simulates the source webview being destroyed immediately after auto-switch and verifies that the finished answer still reaches the shared store.

## v0.12.0 — 2026-12-20

The first public source release of **DSH Sidebar Bilingual**.

### Highlights

- Sentence-by-sentence Simplified-Chinese translation directly after each original sentence, with source-matched font size, line height, weight, family, alignment and column width.
- Persistent per-page highlights, in-page answer cards, and a full note editor / notes list that survive reloads.
- Automatic subject study folders with one child chat per website and bounded cross-site knowledge sharing.
- Bilingual video captions: the Chinese line stays centred just below the live original at half the original caption size, while the source is still streaming.
- Edge neural German/English voices with slow modes and offline fallback; highlights, questions and answers can be read aloud from the answer card.
- Sidebar start page **New webpage** entry with 12 quick links, persistent sidebar pages across session switches, and a source-chat return button / `Alt+R`.
- Fast first paint: viewport-prioritised first batch, larger later batches, and a separate priority lane for live captions.

### Known boundaries

- Translation uses Edge's keyless, unofficial translation endpoint; online voices use Edge's online neural speech service. Both require network access and may be rate-limited or changed by Microsoft.
- Only the top-level document is translated (no iframe, cross-origin child frame or Shadow DOM).
- The optional local `app.asar` patch for persistent website logins is a machine-local compatibility patch, not part of this source release.

## Earlier development builds

Versions 0.1.0–0.11.0 were local development builds: bilingual sidebar browser, highlight/popup and note persistence, automatic study workspaces, quick links, bilingual captions and fullscreen handling, and natural voices. See the README for the final behaviour.
