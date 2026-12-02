"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/client-api";
import type { DocumentSummary } from "@/lib/types";

const renameSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "A title is required.")
    .max(200, "Titles must be 200 characters or fewer."),
});

type RenameValues = z.infer<typeof renameSchema>;

export function RenameDocumentDialog({
  document,
  open,
  onOpenChange,
  onRenamed,
}: {
  document: DocumentSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRenamed: () => void;
}) {
  const form = useForm<RenameValues>({
    resolver: zodResolver(renameSchema),
    defaultValues: { title: document.title },
  });

  React.useEffect(() => {
    if (open) form.reset({ title: document.title });
  }, [open, document.title, form]);

  async function onSubmit(values: RenameValues) {
    try {
      await apiFetch(`/api/documents/${document.id}`, {
        method: "PATCH",
        body: JSON.stringify({ title: values.title }),
      });
      toast.success("Document renamed");
      onRenamed();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not rename the document.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rename document</DialogTitle>
          <DialogDescription>
            Give this document a clear, descriptive title.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="rename-title">Title</Label>
            <Input
              id="rename-title"
              autoFocus
              maxLength={200}
              {...form.register("title")}
              aria-invalid={Boolean(form.formState.errors.title)}
            />
            {form.formState.errors.title ? (
              <p className="text-xs text-destructive">{form.formState.errors.title.message}</p>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
