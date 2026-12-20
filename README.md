# Sidebar Bilingual Browser

A DSH desktop bundle that shows a Simplified-Chinese translation immediately after each original sentence when a link is opened in the sidebar browser. It also keeps saved highlights, answers and notes inside the web page, and files each question into a subject study folder with a separate chat per website.

> **DSH Sidebar Bilingual** turns the DeepSeek Harness side browser into a reading and study workbench: sentence-by-sentence translation, in-page Q&A and notes, automatic subject folders, bilingual video captions, and natural text-to-speech.  
> 中文说明：[README.zh.md](./README.zh.md)

[![Sponsor via WeChat Pay](https://img.shields.io/badge/Sponsor-WeChat%20Pay-07C160?logo=wechat&logoColor=white)](SPONSORS.md)

## Sponsor / 赞助

If this project helps your study, you can support its maintenance by scanning the **WeChat Pay** QR code below. The tip is collected directly by the author; please read the [Sponsor terms](SPONSORS.md) first and check the recipient name in WeChat Pay before paying.

<img src="assets/sponsors/wechat-pay.jpg" alt="WeChat Pay sponsor QR code — tendoubletwo(**泽)" width="280">

## Overview

This is a local plugin for DeepSeek Harness Desktop. While reading a foreign-language page, it shows each Chinese translation directly below its source sentence. While watching a video, it displays a centred Chinese caption at half the source font size. Selected text can be sent as a **context-aware question** (with the sentences before and after it), turned into a persistent note, or read aloud with natural German/English voices. Questions are filed automatically into a subject folder with a separate chat for each website.

### Highlights

- **Sentence-level bilingual reading** — splits at real sentence endings, keeps the source text untouched and gives each translation the source's font size, alignment, line height and column width. Headings stay heading-sized; centred text stays centred.
- **Persistent page knowledge** — asked passages are highlighted and their answer card opens in the page; click a highlight to reopen it. Follow-up replies in the study chat are **appended after the original answer** in the same in-page answer card: the original answer is never cleared or overwritten, and multiple follow-ups stay in order. Notes can be added, edited, deleted and listed per page, and survive refresh or another visit.
- **Natural voices** — Tanja / Christoph (German) and Ava / Andrew (English) via Edge online neural voices, with slow modes and automatic local fallback. The highlighted source, your question and the answer can all be read aloud from the in-page popup.
- **Automatic subject filing** — opening a German learning site creates a “German study” workspace with a separate chat per site. New questions can reference compact knowledge summaries from sibling sites in the same subject.
- **Bilingual video captions** — a readable overlay over YouTube and similar players: Chinese sits directly under the live original at half size, centred over the video. Captions keep updating while the sentence is still growing; fullscreen and scrolling popups work.
- **Built for study** — a **New webpage** entry and 12 one-click quick links on the sidebar start page, a persistent web pane across session switches, and a one-click / `Alt+R` **Return to source chat** control.

> Translation, video captions and online voices require a network connection; text is sent to the corresponding online service. Translation memory is kept locally per page language and reused after a reload. Highlights and notes are stored locally per page.

## Install

This is a **DeepSeek Harness Desktop** bundle. It requires a DSH release that provides the `sidebar-right` and `workspace-controller` client APIs.

1. Open DSH Desktop and click **插件** in the left sidebar.
2. Click the black **＋ 添加插件** button at the top right. A dialog with a single text field opens; its hint reads “输入插件的包名、GitHub 仓库地址或本地目录路径”. This is **not** a file picker.
3. Paste the complete repository URL `https://github.com/tendoubletwo/dsh-sidebar-bilingual`. The **安装** button below the field turns black and clickable; click it.
4. Restart or refresh DSH when prompted. Then check that `dsh-sidebar-bilingual` appears enabled in the **插件** list and that opening a webpage shows the bilingual browser controls.

If GitHub is not directly reachable, download and extract `dsh-sidebar-bilingual-0.13.3.zip` from Releases, then paste the absolute path of the extracted `dsh-sidebar-bilingual` folder into the same field in step 2. The folder you paste must directly contain `package.json`, not the zip or its parent directory.

The package contains `lib/`, `vendor/ws/`, `cordis.patch.yml`, `icon.svg` and both READMEs. The last section below describes the optional local `app.asar` patch for keeping website logins across restarts; that patch is not part of this repository. Without it, translation, notes, questions, captions and speech still work; whether website cookies survive a restart depends on DSH's default behaviour.

- Click an http(s) link in chat; the sidebar opens the page in this bilingual browser.
- The toolbar contains back / forward / reload, a **返回原对话** button after jumping from a source chat, an address field, translation status, a **译** toggle, a full-window button, a **笔记** notes button, and open-in-system-browser.
- Sentence-aware layout: ordinary paragraphs are split at real sentence-ending punctuation, and every sentence gets its own translation directly below it; inline bold, italic and links stay intact. `<br>`-separated logical lines are still handled one by one, and a line containing multiple sentences is translated sentence by sentence. Vocabulary, part of speech and definitions on German learning pages stay aligned.
- Each translation matches its source element's font size, line height, font weight, font family and alignment: headings stay heading-sized, centred text stays centred and right-aligned text stays right-aligned. It is placed at the original text's left edge and within the same text-column width. No left rule or extra indent is added; spacing and slight transparency separate it from the original. On resize the scan re-applies the alignment. Empty lines and inline words are preserved, and disabling translation removes only the plugin's nodes and restores the original line breaks. In flex/grid layouts a paragraph or heading inside a card/row keeps its translation inside itself instead of adding a new layout item; text nodes placed directly in a flex/grid container are skipped so the row, column or card structure is not disturbed (text inside its child elements still translates).
- Text blocks are translated in place without replacing the original. Code, controls, navigation and already-Chinese blocks are skipped.
- Faster first paint: three page-translation lanes share one atomic job queue (no duplicate work). Each lane starts with up to 6 short sentences / 1200 characters; later pulls use up to 24 sentences / 3200 characters. Sentences nearer the current viewport are sent first. Captions keep their separate priority lane so page text does not delay them.
- Translation uses Microsoft Edge's public `edge.microsoft.com/translate/translatetext` endpoint. It is keyless and unofficial: it may rate-limit, change, or become unavailable. Paragraph text is sent to that endpoint. No model API key is read.
- Top-level document only (no iframe / Shadow DOM). Page translation scans the document body and uses a 1200-entry LRU translation memory; the most recent 420 entries are persisted per page language in localStorage so they survive reloads and session switches. Our own translation insertions do not trigger a full rescan. Line-clamped card titles are translated as one block so inserted sentences cannot be clipped.
- Chinese blocks are skipped by the v0.9.4 line rule. The whole body is scanned as before, including mixed-language pages such as a Chinese YouTube interface with English video titles.
- Video subtitles use a dedicated centred plate over the player: the current original caption stays visible at the player's subtitle size, with the Chinese translation directly underneath at half that size. The plate is centered on the video and follows it in normal and fullscreen views.
- Subtitles do not wait for a whole sentence. Every live caption snapshot (even a partial or reflowed cue) is eligible for translation, and a separate priority lane polls captions quickly while page paragraphs keep the v0.9.4 scan and single-batch pipeline. While a newer snapshot is being translated, the previous Chinese line stays visible instead of disappearing; the newest completed translation replaces it immediately.
- Entering fullscreen from a player or the toolbar expands the live view into a stable full-window layer without reloading or moving the webview; the page keeps playing. `Esc` restores the normal DSH sidebar layout.
- Saved-question answer cards strip raw Markdown control characters before display, and note/Q&A popups are clamped to the visible viewport so they open beside the relevant highlight instead of off-screen.
- Highlight layers and note highlights are anchored in document coordinates, not fixed to viewport pixels. They move with the page during scrolling (including fast wheel/trackpad scrolling) instead of trailing behind until scrolling stops; their clickable regions refresh on the next task rather than a 60 ms timer.

## Ask, highlight and auto-file

1. Select text in the sidebar page and right-click. The menu now offers **提问（自动归档到学习对话）** (ask and auto-file), **📝 做笔记** (make a note), **📚 查看本页笔记** (view this page's notes), four natural voices, two slow voices, and copy.
2. Nothing is sent until you click ask. The question automatically includes up to 1400 characters before the selection and 1100 characters after it from the same page. The prompt requires a two-step answer: first **「选中内容解读」**, a standalone explanation of the highlighted text itself (lead with the point, answer the question directly if the selection is a question, and do not lean on the surrounding context yet); then **「结合前后文解读」**, which adds only what the context clarifies (pronoun references, connections, terminology in this page's sense, or a correction to the standalone reading) without repeating step one or drifting into generic filler. If no reliable surrounding context is available, the model is told not to pretend it saw it. The first question also creates a subject workspace through DSH, creates a separate child chat per website, switches to it, and keeps the source page open while the answer runs. Later questions from the same website reuse that child chat; keep adding follow-ups in its own composer. If auto-filing fails, the plugin falls back to the original fixed Q&A session and tells you.
3. The asked passage gets a persistent highlight on the web page. When the answer finishes, an answer card pops up on that page. Close it and **left-click the highlight** to reopen the question and answer. Highlights and answers are kept locally per page URL and survive a refresh or a later visit.
4. **做笔记** opens an editor on the page; saving turns the selection into a note highlight. Left-click a note highlight to reopen, edit or delete it. The toolbar **笔记** button and the right-click **查看本页笔记** entry show all notes on the page.
5. Sibling chats in the same subject can learn from one another through a bounded shared-knowledge list: a new question may include a few recent saved question/answer summaries from other websites in the same subject. Full chat transcripts and workspace files are not shared or synchronized.

### Return to the source conversation

- After **提问** jumps to a study chat, the toolbar shows **↩ 返回原对话** with an `Alt+R` hint. Click it, or press `Alt+R` while focus is in the DSH interface, to return to the conversation that sent the question. This now works for every source conversation, not just one fixed session.
- Returning only switches sessions: the follow-up messages and answers stay in the learning chat, and the right-hand page remains open. The button hides in the source conversation and follows the latest ask.
- `Alt+R` fires only when the current session differs from the remembered source and the bilingual tab is visible. Plain `R`, `Ctrl+R` and other chords are left alone. If keyboard focus is inside the embedded web page, use the toolbar button instead.
- The source session id is remembered locally across reloads. If that conversation was deleted, the plugin reports the failure rather than pretending to switch.

## New web page and per-page storage

- The right sidebar's start page now has a **新建网页** entry at the top. It opens the built-in bilingual browser directly; links in chat still work too.
- A new **新建网页** tab shows a quick-links start page: Google, Microsoft Edge, Bing, GitHub, Stack Overflow, MDN, YouTube, Bilibili, DW 德语学习, 德国之声 DW, Wikipedia and DeepSeek. One click loads the site in the same sidebar pane (no new browser window); the address bar still accepts any other URL.
- Highlights, answers and notes are saved separately for each page URL. Reopening the same URL restores the highlights and their cards; different URLs keep independent data.
- Questions go through the learning chat to its model, so do not include secrets or material you are not allowed to share. Notes and highlights are stored locally in DSH data directories and browser storage; this is convenience persistence, not an encrypted vault.

## Read selected German or English text aloud

1. Select text in the sidebar page and right-click. Besides **提问** and copy, the menu offers **🔊 德语朗读（Tanja 自然女声）**, **🔊 德语朗读（Christoph 自然男声）**, **🔊 英语朗读（Ava 自然女声）**, **🔊 英语朗读（Andrew 自然男声）**, plus **🐢 德语慢速朗读（Tanja）** and **🐢 英语慢速朗读（Ava）**.
2. All four voices use Microsoft Edge's online neural voices, which sound much more natural than the built-in Windows voices. They need network access, and the selected text is sent through the local DSH host to Microsoft's speech service; it is not sent to the chat model or written into the project folder. The previous local voices remain as offline fallbacks: if the online service fails (offline, changed endpoint, non-audio response), the plugin reads with local Hedda for German or Zira for English and explicitly says it fell back.
3. Pick the button matching the selected text's language. Clicking read-aloud again cancels the previous playback and starts over. Online text is capped at 3000 characters; local speech at about 5000. When a selection mixes original text with the Chinese translation, only the source-language lines are read; for the cleanest result, select just the paragraph you want.
4. Speed: audio is decoded and played while Edge is still generating it (the first frame typically arrives in about 0.45–1.2 seconds, instead of waiting for the whole clip). Opening the right-click menu pre-connects one Edge speech socket (handshake only; no selected text is sent), and the next click reuses it. Replaying the same text is served from a short-lived in-memory cache in the DSH host process. The very first connection, network trouble, or reconnecting after a long idle period can still take about a second. If the online service fails, playback falls back to the local voice automatically.
5. **Inside the 本页提问与解答 popup**, the highlighted source, your question, and the final answer each have a **🔊 朗读** button when that field has readable text. German and English text reuse the natural online voices (Tanja/Ava) and the same automatic local fallback; Chinese text uses the installed local Chinese voice (for example Microsoft Huihui) and is not uploaded. Markdown/code syntax is removed before reading. The buttons work even after reopening a saved highlight, and a pending answer shows its button once the answer arrives.

Privacy and limits:

- The selected text is sent through DSH to the target session and its model. Do not use this on secrets or pages you are not allowed to share.
- The target session must still exist; a deleted or unavailable session shows an error instead of silently succeeding.
- Only plain text selection is supported (not images, tables as a whole, or content inside editable fields). Right-click inside an input/textarea/editable area keeps the normal menu.
- For confidential, client, or unpublished material, use local read-aloud instead of the Tanja / Christoph online voices.
- The warmed socket lives only in the local DSH host process and is closed when the plugin unloads; read-aloud text is never written to the project directory.
- The text is truncated to 8000 UTF-16 characters before sending; the menu tells you when truncation happened.

## Keep the sidebar page open while switching sessions

- After a page has loaded in the bilingual sidebar, switching to another session keeps a browser page visible on the right. A session that has no bilingual browser tab yet automatically opens the last page you were viewing, so you do not have to reopen the link by hand.
- Sessions that already have their own browser tab keep that page. The right column is expanded again if needed, and the browser tab is focused without creating a duplicate.
- When **提问** switches to the target session, its old bilingual tab (if any) is refreshed to the page containing the selection, so the question and the right-hand page stay in context.
- If you deliberately close the last bilingual browser tab and then switch to another session, that session is not auto-opened; reopening a link in the toolbar or chat starts a new page as usual.
- The followed page URL and its sidebar tab identity are remembered locally, so reloading DSH restores the right-hand page instead of leaving an empty sidebar. If the remembered tab cannot be matched, one new bilingual tab is opened for the same URL.
- Browser tabs are still per-session, so two sessions can show different pages. The follow behavior is a convenience; it does not sync scroll position. The underlying persistent login profile is shared by the sidebar browser, as described below.

## Keep websites signed in

- Starting with v0.9.4 the sidebar browser uses the persistent Electron partition `persist:dsh-sidebar-browser`. Login cookies and site storage survive closing and reopening DSH. Log in once in the sidebar browser; a later launch reuses that saved session until the website itself expires it or you sign out.
- This needs a small local compatibility patch in the installed desktop `app.asar`: `tools/patch-persistent-browser.cjs` changes the `DesktopBrowserGuests.acquire` partition line to that persistent name, with an original 244,857,701-byte backup at `tools/app.asar.dsh-sidebar-persistent.backup`. The patch is same-length and leaves the archive size unchanged. Run `node tools/patch-persistent-browser.cjs status` to check, `apply` to install after a DSH update, or `restore` to return to the original random in-memory partitions.
- **A full quit and reopen is required.** Closing the DSH window or refreshing it is not enough because DSH can keep its main process in the tray. Use 应用 → 退出 (or quit from the tray) before opening it again. The process start time must be later than the `app.asar` patch time for the new partition to take effect. After restarting, log in again once; future launches will keep the login.
- Trade-offs: all sidebar browser webviews in DSH now share one persistent Chromium profile instead of isolated in-memory profiles per workspace; different workspace sessions therefore share website cookies/localStorage (tabs themselves are still per-session). On a shared computer, sign out of sensitive sites. A DSH app update or reinstall can overwrite the patched `app.asar`; check with the `status` command and run `apply` again if needed. This is a local compatibility patch to DSH desktop, not an official DSH setting, and may need adapting if a future version changes that line.

Uninstall by disabling/removing the `dsh-sidebar-bilingual` bundle in the profile's plugin manager, then restart DSH.
