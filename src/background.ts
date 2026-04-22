import type { ExportActiveChatMessage, ExportResult, ExportResultMessage } from "./shared/types";

const RUNNING_EXPORTS = new Set<number>();

chrome.action.onClicked.addListener((tab) => {
  if (!tab.id) {
    return;
  }

  void handleActionClick(tab.id, tab.url ?? "");
});

chrome.runtime.onMessage.addListener((message: ExportResultMessage, sender) => {
  if (message?.type !== "EXPORT_ACTIVE_CHAT_RESULT" || !sender.tab?.id) {
    return;
  }

  void finalizeExport(sender.tab.id, message.result);
});

async function handleActionClick(tabId: number, url: string): Promise<void> {
  if (RUNNING_EXPORTS.has(tabId)) {
    await setBadge(tabId, "...", "#0f172a");
    return;
  }

  RUNNING_EXPORTS.add(tabId);
  await setBadge(tabId, "...", "#0f172a");

  if (!url.startsWith("https://chatgpt.com/")) {
    await handleBackgroundFailure(tabId, "Open a ChatGPT conversation on chatgpt.com first.");
    return;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["extractor.js"]
    });

    const message: ExportActiveChatMessage = { type: "EXPORT_ACTIVE_CHAT" };
    await chrome.tabs.sendMessage(tabId, message);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to inject the exporter into this tab.";
    await handleBackgroundFailure(tabId, message);
  }
}

async function finalizeExport(tabId: number, result: ExportResult): Promise<void> {
  try {
    if (!result.ok) {
      await setBadge(tabId, "ERR", "#7f1d1d");
      return;
    }

    const downloadUrl = `data:text/markdown;charset=utf-8,${encodeURIComponent(result.markdown)}`;
    await chrome.downloads.download({
      url: downloadUrl,
      filename: result.fileName,
      saveAs: false,
      conflictAction: "uniquify"
    });

    await setBadge(tabId, "OK", "#065f46");

    if (result.warnings.length > 0) {
      await showToastInTab(
        tabId,
        `Export completed with ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"}.`,
        "info"
      );
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "The Markdown export could not be downloaded.";
    await handleBackgroundFailure(tabId, message);
    return;
  } finally {
    RUNNING_EXPORTS.delete(tabId);
    queueBadgeClear(tabId);
  }
}

async function handleBackgroundFailure(tabId: number, message: string): Promise<void> {
  RUNNING_EXPORTS.delete(tabId);
  await setBadge(tabId, "ERR", "#7f1d1d");

  if (await isChatGptTab(tabId)) {
    await showToastInTab(tabId, message, "error");
  }

  queueBadgeClear(tabId);
}

async function isChatGptTab(tabId: number): Promise<boolean> {
  const tab = await chrome.tabs.get(tabId);
  return (tab.url ?? "").startsWith("https://chatgpt.com/");
}

async function showToastInTab(
  tabId: number,
  message: string,
  kind: "info" | "success" | "error"
): Promise<void> {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: (toastMessage: string, toastKind: string) => {
        const existing = document.getElementById("chatgpt-exporter-toast-bg");
        const toast = existing ?? document.createElement("div");
        const palette = {
          info: { background: "#0f172a", border: "#334155" },
          success: { background: "#065f46", border: "#10b981" },
          error: { background: "#7f1d1d", border: "#ef4444" }
        } as const;
        const colors = palette[toastKind as keyof typeof palette] ?? palette.info;

        toast.id = "chatgpt-exporter-toast-bg";
        toast.textContent = toastMessage;
        Object.assign(toast.style, {
          position: "fixed",
          right: "16px",
          bottom: "16px",
          zIndex: "2147483647",
          maxWidth: "320px",
          padding: "12px 14px",
          borderRadius: "12px",
          background: colors.background,
          border: `1px solid ${colors.border}`,
          color: "#f8fafc",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          fontSize: "13px",
          lineHeight: "1.4",
          boxShadow: "0 10px 30px rgba(15, 23, 42, 0.35)"
        });

        if (!existing) {
          document.body.appendChild(toast);
        }

        window.setTimeout(() => toast.remove(), 2600);
      },
      args: [message, kind]
    });
  } catch {
    // Best-effort UI feedback only.
  }
}

async function setBadge(tabId: number, text: string, color: string): Promise<void> {
  await chrome.action.setBadgeBackgroundColor({ tabId, color });
  await chrome.action.setBadgeText({ tabId, text });
}

function queueBadgeClear(tabId: number): void {
  setTimeout(() => {
    void chrome.action.setBadgeText({ tabId, text: "" });
  }, 2600);
}
