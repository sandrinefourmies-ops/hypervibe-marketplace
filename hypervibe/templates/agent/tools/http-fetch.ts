// agent/tools/http-fetch.ts - Generic HTTP fetch tool.
//
// Lets the agent call any HTTP(S) endpoint. Useful for: fetching RSS feeds,
// hitting external APIs the agent needs to inspect, posting to webhooks.
//
// Safety:
//   - HTTP/HTTPS only (no file://, gopher://, etc.)
//   - 30 s timeout
//   - 1 MB response cap (agents shouldn't reason over 10 MB blobs anyway)
//   - Returns body as text. JSON gets parsed in the agent's reasoning if needed.

import type { Tool } from "@anthropic-ai/sdk/resources/messages";

const definition: Tool = {
  name: "http_fetch",
  description:
    "Fetch any HTTP(S) URL and return the response body as text. Use this to read RSS feeds, hit external REST APIs, or fetch web pages. Supports GET (default), POST, PUT, DELETE, PATCH. Times out after 30 seconds. Response capped at 1 MB.",
  input_schema: {
    type: "object",
    properties: {
      url: {
        type: "string",
        description: "The URL to fetch. Must start with http:// or https://.",
      },
      method: {
        type: "string",
        enum: ["GET", "POST", "PUT", "DELETE", "PATCH"],
        description: "HTTP method. Defaults to GET.",
      },
      headers: {
        type: "object",
        description:
          "Optional HTTP headers (e.g. {\"Authorization\":\"Bearer ...\"}). Don't include 'Host' or 'Content-Length'.",
        additionalProperties: { type: "string" },
      },
      body: {
        type: "string",
        description: "Optional request body (string). For JSON, stringify it yourself and set Content-Type header.",
      },
    },
    required: ["url"],
  },
};

async function handler(input: Record<string, unknown>): Promise<string> {
  const url = String(input.url ?? "");
  const method = String(input.method ?? "GET").toUpperCase();
  const headers = (input.headers as Record<string, string>) ?? {};
  const body = input.body !== undefined ? String(input.body) : undefined;

  if (!/^https?:\/\//i.test(url)) {
    return `Error: only http:// and https:// URLs are allowed. Got: ${url.slice(0, 60)}`;
  }

  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 30_000);

  try {
    const res = await fetch(url, { method, headers, body, signal: ac.signal });
    const reader = res.body?.getReader();
    if (!reader) {
      return `Empty response (HTTP ${res.status})`;
    }

    let received = 0;
    const chunks: Uint8Array[] = [];
    const MAX_BYTES = 1_048_576; // 1 MB
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > MAX_BYTES) {
        return `Error: response exceeded 1 MB cap. Use a more specific URL or pagination. Status was HTTP ${res.status}.`;
      }
      chunks.push(value);
    }
    const text = new TextDecoder().decode(Buffer.concat(chunks.map((c) => Buffer.from(c))));
    return `HTTP ${res.status} ${res.statusText}\n${text}`;
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") {
      return `Error: request timed out after 30 seconds`;
    }
    return `Error: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    clearTimeout(t);
  }
}

export const tool = { definition, handler };
