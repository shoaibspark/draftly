"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRightIcon, LockIcon, PenLineIcon, ShieldCheckIcon, UsersIcon } from "lucide-react";
import { toast } from "sonner";

import { UserAvatar } from "@/components/user-avatar";
import { apiFetch } from "@/lib/client-api";
import type { DemoAccount } from "@/lib/types";

const HIGHLIGHTS = [
  { icon: PenLineIcon, label: "A focused, familiar writing surface" },
  { icon: UsersIcon, label: "Sharing with clear viewer and editor roles" },
  { icon: ShieldCheckIcon, label: "Permissions enforced on the server" },
];

export function LoginView({ accounts }: { accounts: DemoAccount[] }) {
  const router = useRouter();
  const [pendingId, setPendingId] = React.useState<string | null>(null);

  async function signIn(account: DemoAccount) {
    if (pendingId) return;
    setPendingId(account.id);
    try {
      await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: account.email }),
      });
      router.replace("/documents");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not sign in. Please try again.",
      );
      setPendingId(null);
    }
  }

  return (
    <div className="grid min-h-svh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <section className="relative hidden flex-col justify-between bg-primary p-12 text-primary-foreground lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-[10px] bg-primary-foreground text-primary">
            <PenLineIcon className="size-4.5" />
          </span>
          <span className="text-lg font-semibold tracking-tight">Draftly</span>
        </div>

        <div className="max-w-md">
          <h1 className="text-[2.6rem] leading-[1.1] font-semibold tracking-tight">
            Draft your best work, together.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-primary-foreground/70">
            A calm place to write, format, and share documents with the people who need
            them — with permissions you can trust.
          </p>

          <ul className="mt-10 space-y-3.5">
            {HIGHLIGHTS.map((item) => (
              <li key={item.label} className="flex items-center gap-3 text-sm">
                <span className="grid size-8 place-items-center rounded-full bg-primary-foreground/10">
                  <item.icon className="size-4" />
                </span>
                <span className="text-primary-foreground/85">{item.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-primary-foreground/50">
          Demo workspace · Seeded accounts · No password required
        </p>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[420px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="grid size-9 place-items-center rounded-[10px] bg-primary text-primary-foreground">
              <PenLineIcon className="size-4.5" />
            </span>
            <span className="text-lg font-semibold tracking-tight">Draftly</span>
          </div>

          <div className="mb-6">
            <h2 className="text-2xl font-semibold tracking-tight">Choose a demo account</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Pick a seeded account to explore Draftly. Each one has different document
              access.
            </p>
          </div>

          <div className="space-y-2.5">
            {accounts.map((account) => (
              <button
                key={account.id}
                type="button"
                onClick={() => void signIn(account)}
                disabled={pendingId !== null}
                className="group flex w-full items-center gap-3 rounded-lg border border-border bg-card p-3.5 text-left shadow-xs transition-colors hover:border-foreground/20 hover:bg-accent/40 focus-visible:ring-ring/40 focus-visible:ring-[3px] focus-visible:outline-none disabled:cursor-wait disabled:opacity-60"
              >
                <UserAvatar name={account.name} color={account.avatarColor} className="size-10" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{account.name}</span>
                    {account.title ? (
                      <span className="hidden truncate rounded border border-border px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-muted-foreground uppercase sm:inline">
                        {account.title}
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {account.email}
                  </span>
                </span>
                <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </button>
            ))}

            {accounts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No demo accounts found. Run the database seed to add them.
              </div>
            ) : null}
          </div>

          <div className="mt-8 flex items-start gap-2.5 rounded-lg bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground">
            <LockIcon className="mt-0.5 size-3.5 shrink-0" />
            <p>
              Draftly uses a server-managed session cookie for this demo. Identity is
              never trusted from the browser, and every document request is checked on
              the server.
            </p>
          </div>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            You can switch accounts at any time from the profile menu.
          </p>
        </div>
      </section>
    </div>
  );
}
