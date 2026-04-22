import { readFileSync } from "node:fs";
import path from "node:path";

import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

import { collectConversationTurns } from "../src/extractor/chatgpt-adapter";

const fixtureDir = path.join(import.meta.dirname, "fixtures");

describe("ChatGPT parser adapter", () => {
  it("extracts user and assistant turns with lists and quotes", () => {
    const dom = loadFixture("chat-basic.html");
    const warnings: string[] = [];
    const turns = collectConversationTurns(dom.window.document, warnings);

    expect(turns).toHaveLength(2);
    expect(turns[0]?.role).toBe("user");
    expect(turns[0]?.blocks[0]).toEqual({ kind: "text", text: "Draft a launch checklist." });
    expect(turns[1]?.role).toBe("assistant");
    expect(turns[1]?.blocks).toContainEqual({
      kind: "list",
      ordered: false,
      items: ["Define the audience", "Confirm the launch date"]
    });
    expect(turns[1]?.blocks).toContainEqual({
      kind: "quote",
      text: "Keep the release narrow."
    });
    expect(warnings).toEqual([]);
  });

  it("captures code fences and omitted images", () => {
    const dom = loadFixture("chat-code.html");
    const turns = collectConversationTurns(dom.window.document, []);

    expect(turns).toHaveLength(1);
    expect(turns[0]?.blocks).toContainEqual({
      kind: "heading",
      level: 2,
      text: "Example"
    });
    expect(turns[0]?.blocks).toContainEqual({
      kind: "code",
      language: "typescript",
      text: "const answer = 42;\nconsole.log(answer);"
    });
    expect(turns[0]?.blocks).toContainEqual({
      kind: "omitted_asset",
      assetType: "image",
      label: "[Image omitted]"
    });
  });

  it("returns no turns for a non-conversation page", () => {
    const dom = loadFixture("chat-home.html");
    expect(collectConversationTurns(dom.window.document, [])).toEqual([]);
  });
});

function loadFixture(name: string) {
  const html = readFileSync(path.join(fixtureDir, name), "utf8");
  return new JSDOM(html, {
    url: "https://chatgpt.com/c/example"
  });
}
