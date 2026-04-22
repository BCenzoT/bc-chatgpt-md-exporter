import { buildDownloadFileName } from "../shared/filename";
import { renderConversationMarkdown } from "../shared/markdown";
import type { ExportResult } from "../shared/types";
import {
  autoLoadConversation,
  captureScrollSnapshot,
  collectConversationTurns,
  getConversationTitle,
  restoreScrollSnapshot
} from "./chatgpt-adapter";

export async function exportActiveChatFromPage(): Promise<ExportResult> {
  const warnings: string[] = [];
  const now = new Date();

  if (window.location.hostname !== "chatgpt.com") {
    return buildFailureResult("This page is not on chatgpt.com.", warnings);
  }

  const snapshot = captureScrollSnapshot(document);

  try {
    await autoLoadConversation(document, warnings);
    const turns = collectConversationTurns(document, warnings);

    if (!turns.length) {
      return buildFailureResult(
        "No conversation turns were found. Open a ChatGPT conversation and try again.",
        warnings
      );
    }

    const title = getConversationTitle(document);
    const markdown = renderConversationMarkdown({
      title,
      sourceUrl: window.location.href,
      exportedAt: now,
      turns
    });

    return {
      ok: true,
      markdown,
      fileName: buildDownloadFileName(title, now),
      title,
      sourceUrl: window.location.href,
      turnCount: turns.length,
      warnings
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown export failure.";
    return buildFailureResult(message, warnings);
  } finally {
    restoreScrollSnapshot(snapshot);
  }
}

function buildFailureResult(error: string, warnings: string[]): ExportResult {
  return {
    ok: false,
    markdown: "",
    fileName: "",
    title: getConversationTitle(document),
    sourceUrl: window.location.href,
    turnCount: 0,
    warnings,
    error
  };
}
