import type { Schema } from "@tiptap/pm/model";
import type { JSONContent } from "@tiptap/react";
import { prosemirrorJSONToYDoc } from "y-prosemirror";
import * as Y from "yjs";

export type SseClient = {
  controller: ReadableStreamDefaultController<Uint8Array>;
  encoder: TextEncoder;
  userId: string;
  lastSeen: number;
};

const clientsByDocument = new Map<string, Set<SseClient>>();
const ydocsByDocument = new Map<string, Y.Doc>();
const awarenessByDocument = new Map<
  string,
  Map<string, { update: string; updatedAt: number }>
>();
const AWARENESS_MAX_AGE_MS = 30_000;

export function getOrCreateDocumentState(
  documentId: string,
  content: JSONContent,
  schema: Schema,
): Y.Doc {
  const existing = ydocsByDocument.get(documentId);
  if (existing) return existing;

  const ydoc = prosemirrorJSONToYDoc(schema, content, "default");
  ydocsByDocument.set(documentId, ydoc);
  return ydoc;
}

export function registerClient(
  documentId: string,
  client: SseClient,
  ydoc: Y.Doc,
): void {
  let clients = clientsByDocument.get(documentId);
  if (!clients) {
    clients = new Set();
    clientsByDocument.set(documentId, clients);
  }
  clients.add(client);
  client.lastSeen = Date.now();

  sendMessage(client, {
    type: "sync",
    update: Buffer.from(Y.encodeStateAsUpdate(ydoc)).toString("base64"),
  });
  const awareness = awarenessByDocument.get(documentId);
  if (awareness) {
    const now = Date.now();
    for (const [userId, state] of awareness) {
      if (now - state.updatedAt > AWARENESS_MAX_AGE_MS) {
        awareness.delete(userId);
      } else if (userId !== client.userId) {
        sendMessage(client, { type: "awareness", update: state.update });
      }
    }
    if (awareness.size === 0) awarenessByDocument.delete(documentId);
  }
}

export function unregisterClient(documentId: string, client: SseClient): void {
  const clients = clientsByDocument.get(documentId);
  if (!clients) return;

  clients.delete(client);
  if (clients.size === 0) clientsByDocument.delete(documentId);
}

export function broadcastMessage(
  documentId: string,
  message: Record<string, unknown>,
  excludeUserId?: string,
): void {
  const clients = clientsByDocument.get(documentId);
  if (!clients) return;

  const deadClients: SseClient[] = [];
  for (const client of clients) {
    if (excludeUserId && client.userId === excludeUserId) continue;
    if (!sendMessage(client, message)) {
      deadClients.push(client);
    }
  }

  for (const client of deadClients) {
    unregisterClient(documentId, client);
  }
}

export function broadcastAwareness(
  documentId: string,
  userId: string,
  update: string,
): void {
  let awareness = awarenessByDocument.get(documentId);
  if (!awareness) {
    awareness = new Map();
    awarenessByDocument.set(documentId, awareness);
  }
  awareness.set(userId, { update, updatedAt: Date.now() });
  broadcastMessage(documentId, { type: "awareness", update }, userId);
}

function sendMessage(client: SseClient, message: Record<string, unknown>): boolean {
  try {
    client.controller.enqueue(
      client.encoder.encode(`data: ${JSON.stringify(message)}\n\n`),
    );
    client.lastSeen = Date.now();
    return true;
  } catch {
    return false;
  }
}

export function getClientCount(documentId: string): number {
  return clientsByDocument.get(documentId)?.size ?? 0;
}

export function cleanupStaleClients(maxAgeMs = 60_000): void {
  const now = Date.now();
  for (const [documentId, clients] of clientsByDocument) {
    for (const client of clients) {
      if (now - client.lastSeen > maxAgeMs) {
        unregisterClient(documentId, client);
      }
    }
  }
}
