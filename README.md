# bc-chatgpt-md-exporter

Chrome extension for exporting the currently open `https://chatgpt.com/` conversation into a local Markdown file designed to be easy to read and easy to feed into other LLM workflows.

## Why This Exists

ChatGPT already supports account-wide export and shared links, but those solve different problems:

- account-wide export is broad and asynchronous
- shared links are public snapshots
- copying from the page manually is noisy and brittle

`bc-chatgpt-md-exporter` is for the narrower workflow: open one conversation, click once, get a local `.md` file immediately.

## Features

- Exports only the active ChatGPT tab after an explicit toolbar click
- Uses `activeTab`, `scripting`, and `downloads` only
- Auto-scrolls upward to load older turns before exporting
- Writes file-level metadata as YAML frontmatter
- Wraps each message with XML-style role tags such as `<user>` and `<chatgpt>`
- Preserves paragraphs, headings, lists, blockquotes, and fenced code blocks
- Marks non-text assets honestly with placeholders like `[Image omitted]`
- Downloads a timestamped Markdown file directly through Chrome

## Privacy Model

- No backend
- No analytics
- No external storage
- No OpenAI API usage
- No persistent host permissions

The extension runs locally in the browser and only touches the active `chatgpt.com` tab after a user click.

## Install

```bash
pnpm install
pnpm build
```

Then load the unpacked extension from `dist/`:

1. Open `chrome://extensions`
2. Enable `Developer mode`
3. Click `Load unpacked`
4. Select the `dist/` directory from this project
5. Pin `bc-chatgpt-md-exporter` from the Chrome extensions menu if you want one-click access

## Usage

1. Open a conversation on `https://chatgpt.com/`
2. Click the extension toolbar icon
3. Wait for the export toast and automatic download

The exported filename looks like:

```text
chatgpt-my-conversation-20260422-184512.md
```

## Output Format

Each export starts with YAML frontmatter, followed by the conversation body:

```md
---
title: "Example conversation"
source: "https://chatgpt.com/c/example"
exported_at: "2026-04-22T22:12:14.360Z"
turns: 2
---

<user>
Help me summarize this repo.
</user>

<chatgpt>
Sure. Here is the high-level summary...
</chatgpt>
```

This structure is intentional:

- frontmatter makes file-level metadata easy for tools to parse
- XML-style turn tags make role boundaries explicit even when a message contains Markdown headings

## Project Layout

- `src/background.ts`: MV3 service worker and download orchestration
- `src/extractor-entry.ts`: injected content-script entry point
- `src/extractor/chatgpt-adapter.ts`: ChatGPT-specific DOM heuristics and parsing
- `src/extractor/export-chat.ts`: page-level export flow
- `src/shared/*`: pure rendering, filename, and type utilities
- `tests/*`: parser and renderer coverage

## Development

```bash
pnpm test
pnpm typecheck
pnpm build
```

## Limitations

- Works only on the currently active ChatGPT conversation tab
- Exports the currently visible conversation branch only
- Relies on ChatGPT's live DOM, so UI changes may require updates to the adapter
- Marks images and attachments as omitted placeholders instead of downloading them

## Open Source Notes

- `dist/` is generated output and is intentionally ignored from source control
- This project is not affiliated with or endorsed by OpenAI
- This project is released under the MIT License

See [LICENSE](/Users/bernardo/Documents/Codex/2026-04-22-i-want-a-proprietary-chrome-extension/LICENSE) for the full text.
