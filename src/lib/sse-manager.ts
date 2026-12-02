import type { Schema } from "@tiptap/pm/model";
import type { JSONContent } from "@tiptap/react";
import { prosemirrorJSONToYDoc } from "y-prosemirror";
import {
  applyAwarenessUpdate,
  Awareness,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from "y-protocols/awareness";
import * as Y from "yjs";

export type SseClient = {
  controller: ReadableStreamDefaultController<Uint8Array>;
  encoder: TextEncoder;
  userId: string;
  lastSeen: number;
};

type AwarenessChanges = {
  added: number[];
  updated: number[];
  removed: number[];
};

const clientsByDocument = new Map<string, Set<SseClient>>();
const ydocsByDocument = new Map<string, Y.Doc>();
const awarenessByDocument = new Map<
  string,
  {
    awareness: Awareness;
    clientIdsByUser: Map<string, Set<number>>;
  }
>();

function getOrCreateAwareness(documentId: string) {
  const existing = awarenessByDocument.get(documentId);
  if (existing) return existing;

  const state = {
    awareness: new Awareness(new Y.Doc()),
    clientIdsByUser: new Map<string, Set<number>>(),
  };
  state.awareness.on("update", (changes: AwarenessChanges, origin: unknown) => {
    if (changes.removed.length === 0) return;

    for (const [userId, clientIds] of state.clientIdsByUser) {
      for (const clientId of changes.removed) clientIds.delete(clientId);
      if (clientIds.size === 0) state.clientIdsByUser.delete(userId);
    }

    const shouldBroadcast = origin === "timeout" || (
      typeof origin === "object" &&
      origin !== null &&
      "excludeUserId" in origin
    );
    if (!shouldBroadcast) return;

    const update = Buffer.from(
      encodeAwarenessUpdate(state.awareness, changes.removed),
    ).toString("base64");
    const excludeUserId =
      typeof origin === "object" &&
      origin !== null &&
      "excludeUserId" in origin &&
      typeof origin.excludeUserId === "string"
        ? origin.excludeUserId
        : undefined;
    broadcastMessage(documentId, { type: "awareness", update }, excludeUserId);
  });
  awarenessByDocument.set(documentId, state);
  return state;
}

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
  const awarenessState = awarenessByDocument.get(documentId);
  if (awarenessState) {
    for (const [userId, clientIds] of awarenessState.clientIdsByUser) {
      if (userId === client.userId) continue;
      for (const clientId of clientIds) {
        if (awarenessState.awareness.states.has(clientId)) {
          const update = Buffer.from(
            encodeAwarenessUpdate(awarenessState.awareness, [clientId]),
          ).toString("base64");
          sendMessage(client, { type: "awareness", update });
        }
      }
    }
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
  const state = getOrCreateAwareness(documentId);
  const changes = { added: [] as number[], updated: [] as number[], removed: [] as number[] };
  const onUpdate = (
    updateChanges: typeof changes,
    origin: unknown,
  ) => {
    if (origin !== userId) return;
    changes.added.push(...updateChanges.added);
    changes.updated.push(...updateChanges.updated);
    changes.removed.push(...updateChanges.removed);
  };
  state.awareness.on("update", onUpdate);
  try {
    applyAwarenessUpdate(state.awareness, Buffer.from(update, "base64"), userId);
  } finally {
    state.awareness.off("update", onUpdate);
  }

  const clientIds = state.clientIdsByUser.get(userId) ?? new Set<number>();
  const activeClientIds = new Set(
    [...changes.added, ...changes.updated].filter((clientId) =>
      state.awareness.states.has(clientId),
    ),
  );
  const staleClientIds = [...clientIds].filter(
    (clientId) =>
      !activeClientIds.has(clientId) && state.awareness.states.has(clientId),
  );
  if (staleClientIds.length > 0) {
    removeAwarenessStates(state.awareness, staleClientIds, {
      excludeUserId: userId,
    });
  }
  for (const clientId of changes.removed) clientIds.delete(clientId);
  for (const clientId of activeClientIds) clientIds.add(clientId);
  if (clientIds.size > 0) {
    state.clientIdsByUser.set(userId, clientIds);
  } else {
    state.clientIdsByUser.delete(userId);
  }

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
