"use client";

import * as React from "react";

import { UserAvatar } from "@/components/user-avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { apiFetch } from "@/lib/client-api";
import type { PresenceEntry, PresenceMode, PublicUser } from "@/lib/types";

const HEARTBEAT_INTERVAL_MS = 10_000;

function summaryFor(others: PresenceEntry[]) {
  if (others.length === 0) return "Only you here";

  const first = others[0];
  const firstName = first.user.name.split(" ")[0];

  if (others.length === 1) {
    return `${firstName} is ${first.mode === "EDITING" ? "editing" : "viewing"}`;
  }

  if (others.length > 2) {
    return `${firstName} +${others.length - 1} here`;
  }

  const second = others[1];
  const secondName = second.user.name.split(" ")[0];

  if (first.mode === second.mode) {
    return `${firstName} and ${secondName} are ${
      first.mode === "EDITING" ? "editing" : "viewing"
    }`;
  }

  return `${firstName} and ${secondName} are here`;
}

/**
 * Heartbeat presence provides participant labels; Yjs awareness renders live
 * cursors and the collaboration provider synchronizes document edits.
 */
export function PresenceIndicator({
  documentId,
  currentUser,
  editing,
}: {
  documentId: string;
  currentUser: PublicUser;
  editing: boolean;
}) {
  const [others, setOthers] = React.useState<PresenceEntry[]>([]);
  const [mode, setMode] = React.useState<PresenceMode>("VIEWING");
  const editingRef = React.useRef(editing);

  React.useEffect(() => {
    editingRef.current = editing;
  }, [editing]);

  React.useEffect(() => {
    let active = true;

    async function pulse() {
      try {
        await apiFetch(`/api/documents/${documentId}/presence`, {
          method: "POST",
          body: JSON.stringify({ editing: editingRef.current }),
        });
        const { presence } = await apiFetch<{ presence: PresenceEntry[] }>(
          `/api/documents/${documentId}/presence`,
        );
        if (!active) return;
        setOthers(presence.filter((entry) => !entry.isCurrentUser));
        setMode(editingRef.current ? "EDITING" : "VIEWING");
      } catch {
        // Presence is advisory; failures should never interrupt editing.
      }
    }

    void pulse();
    const interval = setInterval(() => void pulse(), HEARTBEAT_INTERVAL_MS);

    function handleVisibility() {
      if (document.visibilityState === "visible") void pulse();
    }
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
      void fetch(`/api/documents/${documentId}/presence`, {
        method: "DELETE",
        credentials: "same-origin",
        keepalive: true,
      }).catch(() => undefined);
    };
  }, [documentId]);

  return (
    <div className="hidden items-center gap-2 md:flex" aria-live="polite">
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="relative inline-flex">
            <UserAvatar
              name={currentUser.name}
              color={currentUser.avatarColor}
              className="size-6"
            />
            <span className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full bg-emerald-500 ring-2 ring-background" />
          </span>
        </TooltipTrigger>
        <TooltipContent>
          You are {mode === "EDITING" ? "editing" : "viewing"} · cursors and edits sync live
        </TooltipContent>
      </Tooltip>

      {others.length > 0 ? (
        <div className="flex -space-x-1.5">
          {others.map((entry) => (
            <Tooltip key={entry.userId}>
              <TooltipTrigger asChild>
                <span className="inline-flex">
                  <UserAvatar
                    name={entry.user.name}
                    color={entry.user.avatarColor}
                    className="size-6 ring-2 ring-background"
                  />
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {entry.user.name} is {entry.mode === "EDITING" ? "editing" : "viewing"}
              </TooltipContent>
            </Tooltip>
          ))}
        </div>
      ) : null}

      <span className="max-w-[190px] truncate text-xs text-muted-foreground">
        {summaryFor(others)}
      </span>
    </div>
  );
}
