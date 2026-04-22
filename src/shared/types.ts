export type ConversationRole = "user" | "assistant" | "system" | "unknown";

export type ConversationBlock =
  | { kind: "text"; text: string }
  | { kind: "code"; text: string; language?: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "heading"; level: number; text: string }
  | { kind: "omitted_asset"; assetType: "image" | "attachment" | "unknown"; label: string };

export interface ConversationTurn {
  role: ConversationRole;
  index: number;
  blocks: ConversationBlock[];
}

export interface ExportResult {
  ok: boolean;
  markdown: string;
  fileName: string;
  title: string;
  sourceUrl: string;
  turnCount: number;
  warnings: string[];
  error?: string;
}

export interface ExportActiveChatMessage {
  type: "EXPORT_ACTIVE_CHAT";
}

export interface ExportResultMessage {
  type: "EXPORT_ACTIVE_CHAT_RESULT";
  result: ExportResult;
}
