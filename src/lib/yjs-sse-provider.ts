import * as Y from "yjs";
import {
  applyAwarenessUpdate,
  Awareness,
  encodeAwarenessUpdate,
} from "y-protocols/awareness";

type AwarenessUpdate = {
  added: number[];
  updated: number[];
  removed: number[];
};

export class YjsSseProvider {
  private readonly ydoc: Y.Doc;
  readonly awareness: Awareness;
  private readonly documentId: string;
  private readonly sseUrl: string;
  private eventSource: EventSource | null = null;
  private isSending = false;
  private retryDelayMs = 500;
  private pendingUpdates: Uint8Array[] = [];
  private teardownTimer: ReturnType<typeof setTimeout> | null = null;
  private updateListener:
    | ((update: Uint8Array, origin: unknown) => void)
    | null = null;
  private awarenessListener:
    | ((changes: AwarenessUpdate, origin: unknown) => void)
    | null = null;
  private onSynced: (() => void) | null = null;

  constructor(documentId: string) {
    this.documentId = documentId;
    this.sseUrl = `/api/documents/${documentId}/collab`;
    this.ydoc = new Y.Doc();
    this.awareness = new Awareness(this.ydoc);
  }

  getYdoc(): Y.Doc {
    return this.ydoc;
  }

  setOnSynced(callback: () => void): void {
    this.onSynced = callback;
  }

  setupUpdateListener(): void {
    if (this.updateListener) {
      this.ydoc.off("update", this.updateListener);
    }
    if (this.awarenessListener) {
      this.awareness.off("update", this.awarenessListener);
    }

    this.updateListener = (update, origin) => {
      if (origin === "remote") return;
      this.pendingUpdates.push(update);
      void this.sendPendingUpdates();
    };
    this.awarenessListener = (changes, origin) => {
      if (origin === "remote") return;
      const clients = [...changes.added, ...changes.updated, ...changes.removed];
      if (clients.includes(this.awareness.clientID)) {
        void this.sendAwarenessUpdate(
          encodeAwarenessUpdate(this.awareness, [this.awareness.clientID]),
        );
      }
    };

    this.ydoc.on("update", this.updateListener);
    this.awareness.on("update", this.awarenessListener);
  }

  connect(): void {
    if (this.teardownTimer) {
      clearTimeout(this.teardownTimer);
      this.teardownTimer = null;
    }
    if (this.eventSource) return;

    this.eventSource = new EventSource(this.sseUrl);
    this.eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as {
          type?: string;
          update?: string;
        };

        if (data.type === "sync" && typeof data.update === "string") {
          Y.applyUpdate(this.ydoc, this.base64ToUint8(data.update), "remote");
          this.onSynced?.();
        } else if (data.type === "update" && typeof data.update === "string") {
          Y.applyUpdate(this.ydoc, this.base64ToUint8(data.update), "remote");
        } else if (data.type === "awareness" && typeof data.update === "string") {
          applyAwarenessUpdate(
            this.awareness,
            this.base64ToUint8(data.update),
            "remote",
          );
        }
      } catch (error) {
        console.error("Failed to apply collaboration event:", error);
      }
    };

    this.eventSource.onerror = (error) => {
      console.error("SSE connection error:", error);
    };

    if (this.awareness.getLocalState()) {
      void this.sendAwarenessUpdate(
        encodeAwarenessUpdate(this.awareness, [this.awareness.clientID]),
      );
    }
  }

  disconnect(): void {
    this.eventSource?.close();
    this.eventSource = null;

    if (this.teardownTimer) clearTimeout(this.teardownTimer);
    this.teardownTimer = setTimeout(() => {
      this.teardownTimer = null;
      if (this.awareness.getLocalState()) {
        this.awareness.setLocalState(null);
      }
      if (this.updateListener) {
        this.ydoc.off("update", this.updateListener);
        this.updateListener = null;
      }
      if (this.awarenessListener) {
        this.awareness.off("update", this.awarenessListener);
        this.awarenessListener = null;
      }
      this.awareness.destroy();
      this.ydoc.destroy();
    }, 0);
  }

  private async sendPendingUpdates(): Promise<void> {
    if (this.isSending || this.pendingUpdates.length === 0) return;

    this.isSending = true;
    const updatesToSend = this.pendingUpdates.splice(0, 10);

    try {
      const response = await fetch(`/api/documents/${this.documentId}/collab`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          type: "update",
          updates: updatesToSend.map((update) => this.uint8ToBase64(update)),
        }),
      });
      if (!response.ok) {
        throw new Error(`Collaboration update failed (${response.status}).`);
      }
      this.retryDelayMs = 500;
    } catch (error) {
      console.error("Failed to send Yjs update:", error);
      this.pendingUpdates.unshift(...updatesToSend);
      this.retryDelayMs = Math.min(this.retryDelayMs * 2, 10_000);
    } finally {
      this.isSending = false;
      if (this.pendingUpdates.length > 0) {
        setTimeout(() => void this.sendPendingUpdates(), this.retryDelayMs);
      }
    }
  }

  private async sendAwarenessUpdate(update: Uint8Array): Promise<void> {
    try {
      const response = await fetch(`/api/documents/${this.documentId}/collab`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        keepalive: true,
        body: JSON.stringify({
          type: "awareness",
          update: this.uint8ToBase64(update),
        }),
      });
      if (!response.ok) {
        throw new Error(`Cursor update failed (${response.status}).`);
      }
    } catch (error) {
      console.error("Failed to send collaboration awareness:", error);
    }
  }

  private uint8ToBase64(uint8: Uint8Array): string {
    let binary = "";
    for (let i = 0; i < uint8.length; i++) {
      binary += String.fromCharCode(uint8[i]);
    }
    return btoa(binary);
  }

  private base64ToUint8(base64: string): Uint8Array {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
}
