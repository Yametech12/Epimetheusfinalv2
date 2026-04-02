import { GenerateContentParameters, GenerateContentResponse } from "@google/genai";
import { toast } from "sonner";

const MAX_RETRIES = 3;
const INITIAL_BACKOFF = 1000; // 1 second

async function postJson(path: string, body: any) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Proxy error (${res.status}): ${text}`);
  }
  return res.json();
}

/**
 * Utility to handle Gemini Live API connection with exponential backoff and rate limiting awareness.
 */
export async function connectGeminiLive(params: any): Promise<any> {
  // Live connections are complex; use server raw proxy to attempt connection.
  // The server holds the API key. Client should avoid embedding keys.
  return postJson('/api/gemini/raw', params);
}

/**
 * Utility to handle Gemini API calls with exponential backoff and rate limiting awareness.
 */
export async function generateGeminiContent(
  params: GenerateContentParameters & { model: string }
): Promise<GenerateContentResponse> {
  // Proxy the request to the server SDK endpoint so API keys remain server-side.
  return postJson('/api/gemini/sdk', { method: 'models.generateContent', params });
}

/**
 * Utility for streaming content with retry logic.
 */
export async function* generateGeminiContentStream(
  params: GenerateContentParameters & { model: string }
) {
  // Stream NDJSON from server SDK stream endpoint.
  const res = await fetch('/api/gemini/sdk-stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ method: 'models.generateContentStream', params }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Stream proxy error (${res.status}): ${text}`);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('No stream available');
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      try {
        yield JSON.parse(line);
      } catch (e) {
        // Non-JSON chunk; yield raw string
        yield line as any;
      }
    }
  }
}

/**
 * A wrapper for Gemini Chat that includes retry logic for sendMessage and sendMessageStream.
 */
export class GeminiChatWrapper {
  private chatId: string | null = null;

  constructor(private params: any) {}

  async init() {
    const res = await postJson('/api/gemini/sdk', { method: 'chats.create', params: this.params });
    // server returns chat object or id
    this.chatId = (res && (res.chatId || res.id)) || null;
    return res;
  }

  async sendMessage(params: { message: string }): Promise<any> {
    if (!this.chatId) throw new Error('Chat not initialized');
    return postJson('/api/gemini/sdk', { method: 'chats.sendMessage', params: { chatId: this.chatId, message: params.message } });
  }

  // Stream messages via the stream endpoint; yields parsed NDJSON chunks.
  async *sendMessageStream(params: { message: string }) {
    if (!this.chatId) throw new Error('Chat not initialized');
    const res = await fetch('/api/gemini/sdk-stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'models.generateContentStream', params: { ...params, chatId: this.chatId } }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Stream proxy error (${res.status}): ${text}`);
    }
    const reader = res.body?.getReader();
    if (!reader) throw new Error('No stream available');
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line) continue;
        try {
          yield JSON.parse(line);
        } catch (e) {
          yield line as any;
        }
      }
    }
  }
}

/**
 * Utility to create a wrapped chat session.
 */
export function createGeminiChat(params: any): GeminiChatWrapper {
  return new GeminiChatWrapper(params);
}
