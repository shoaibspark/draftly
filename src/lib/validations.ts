import { z } from "zod";

export const tiptapDocumentSchema = z.object({
  type: z.literal("doc"),
  content: z.array(z.unknown()).optional(),
});

export const documentTitleSchema = z
  .string()
  .trim()
  .min(1, "A title is required.")
  .max(200, "Titles must be 200 characters or fewer.");

export const createDocumentSchema = z.object({
  title: documentTitleSchema.optional(),
  content: tiptapDocumentSchema.optional(),
});

export const updateDocumentSchema = z
  .object({
    title: documentTitleSchema.optional(),
    content: tiptapDocumentSchema.optional(),
    version: z.number().int().positive().optional(),
  })
  .refine((value) => value.title !== undefined || value.content !== undefined, {
    message: "Nothing to update.",
  });

export const sharePermissionSchema = z.enum(["VIEWER", "COMMENTER", "EDITOR"]);

export const shareDocumentSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  permission: sharePermissionSchema,
});

export const updatePermissionSchema = z.object({
  permission: sharePermissionSchema,
});

export const commentContentSchema = z
  .string()
  .trim()
  .min(1, "Write a comment first.")
  .max(2000, "Comments must be 2000 characters or fewer.");

export const createCommentSchema = z.object({
  content: commentContentSchema,
});

export const updateCommentSchema = z
  .object({
    content: commentContentSchema.optional(),
    resolved: z.boolean().optional(),
  })
  .refine((value) => value.content !== undefined || value.resolved !== undefined, {
    message: "Nothing to update.",
  });

export const presenceSchema = z.object({
  editing: z.boolean().optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Choose a valid demo account."),
});

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_IMPORT_EXTENSIONS = [".txt", ".md", ".markdown", ".docx"] as const;
