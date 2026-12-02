import Link from "next/link";
import { FileQuestionIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-svh place-items-center bg-workspace px-6">
      <div className="max-w-md text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-xl border border-border bg-card shadow-xs">
          <FileQuestionIcon className="size-5 text-muted-foreground" />
        </div>
        <h1 className="mt-5 text-xl font-semibold tracking-tight">Document not found</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          This document does not exist, or you do not have access to it. If someone shared
          it with you, ask them to check your permissions.
        </p>
        <Button asChild className="mt-6">
          <Link href="/documents">Back to my documents</Link>
        </Button>
      </div>
    </div>
  );
}
