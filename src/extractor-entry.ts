import { exportActiveChatFromPage } from "./extractor/export-chat";
import { showToast } from "./extractor/toast";
import type { ExportActiveChatMessage, ExportResultMessage } from "./shared/types";

declare global {
  interface Window {
    __CHATGPT_EXPORTER_INSTALLED__?: boolean;
    __CHATGPT_EXPORTER_RUNNING__?: boolean;
  }
}

if (!window.__CHATGPT_EXPORTER_INSTALLED__) {
  window.__CHATGPT_EXPORTER_INSTALLED__ = true;

  chrome.runtime.onMessage.addListener((message: ExportActiveChatMessage) => {
    if (message?.type !== "EXPORT_ACTIVE_CHAT") {
      return;
    }

    void handleExportRequest();
  });
}

async function handleExportRequest(): Promise<void> {
  if (window.__CHATGPT_EXPORTER_RUNNING__) {
    showToast("An export is already in progress.", "info");
    return;
  }

  window.__CHATGPT_EXPORTER_RUNNING__ = true;
  showToast("Preparing export…", "info");

  try {
    const result = await exportActiveChatFromPage();
    if (result.ok) {
      const warningSuffix =
        result.warnings.length > 0 ? ` (${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"})` : "";
      showToast(`Exported ${result.turnCount} turns${warningSuffix}.`, "success");
    } else {
      showToast(result.error ?? "Export failed.", "error");
    }

    const message: ExportResultMessage = {
      type: "EXPORT_ACTIVE_CHAT_RESULT",
      result
    };
    await chrome.runtime.sendMessage(message);
  } finally {
    window.__CHATGPT_EXPORTER_RUNNING__ = false;
  }
}
