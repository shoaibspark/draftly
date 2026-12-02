"use client";

import * as React from "react";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BoldIcon,
  CheckIcon,
  ChevronDownIcon,
  ItalicIcon,
  Link2Icon,
  Link2OffIcon,
  ListIcon,
  ListOrderedIcon,
  QuoteIcon,
  Redo2Icon,
  UnderlineIcon,
  Undo2Icon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

function ToolbarButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-pressed={active}
          disabled={disabled}
          onClick={onClick}
          className={cn(
            "text-muted-foreground hover:text-foreground",
            active && "bg-accent text-foreground",
          )}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

const HEADING_LABELS: Record<number, string> = {
  0: "Normal text",
  1: "Heading 1",
  2: "Heading 2",
  3: "Heading 3",
};

export function EditorToolbar({
  editor,
  disabled = false,
}: {
  editor: Editor;
  disabled?: boolean;
}) {
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [linkUrl, setLinkUrl] = React.useState("");
  const [linkError, setLinkError] = React.useState<string | null>(null);

  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      underline: current.isActive("underline"),
      bulletList: current.isActive("bulletList"),
      orderedList: current.isActive("orderedList"),
      blockquote: current.isActive("blockquote"),
      link: current.isActive("link"),
      heading: current.isActive("heading", { level: 1 })
        ? 1
        : current.isActive("heading", { level: 2 })
          ? 2
          : current.isActive("heading", { level: 3 })
            ? 3
            : 0,
      align: current.isActive({ textAlign: "center" })
        ? "center"
        : current.isActive({ textAlign: "right" })
          ? "right"
          : "left",
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });

  function openLinkDialog() {
    const href = (editor.getAttributes("link").href as string | undefined) ?? "";
    setLinkUrl(href);
    setLinkError(null);
    setLinkOpen(true);
  }

  function applyLink() {
    const raw = linkUrl.trim();
    if (!raw) {
      setLinkError("Enter a URL.");
      return;
    }

    const candidate = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;

    try {
      const parsed = new URL(candidate);
      if (!["http:", "https:", "mailto:"].includes(parsed.protocol)) {
        setLinkError("Links must use http, https, or mailto.");
        return;
      }
    } catch {
      setLinkError("That doesn't look like a valid URL.");
      return;
    }

    editor.chain().focus().extendMarkRange("link").setLink({ href: candidate }).run();
    setLinkOpen(false);
  }

  const alignIcon =
    state.align === "center" ? (
      <AlignCenterIcon />
    ) : state.align === "right" ? (
      <AlignRightIcon />
    ) : (
      <AlignLeftIcon />
    );

  return (
    <fieldset
      disabled={disabled}
      aria-label="Formatting"
      className="m-0 flex min-w-0 flex-wrap items-center gap-0.5 border-0 p-0 disabled:opacity-50"
    >
      <ToolbarButton
        label="Undo"
        disabled={!state.canUndo}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2Icon />
      </ToolbarButton>
      <ToolbarButton
        label="Redo"
        disabled={!state.canRedo}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2Icon />
      </ToolbarButton>

      <Separator orientation="vertical" className="mx-1.5 h-5" />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-[118px] justify-between px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {HEADING_LABELS[state.heading]}
            <ChevronDownIcon className="size-3.5 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-44">
          <DropdownMenuLabel>Text style</DropdownMenuLabel>
          {[0, 1, 2, 3].map((level) => (
            <DropdownMenuItem
              key={level}
              onSelect={() => {
                if (level === 0) {
                  editor.chain().focus().setParagraph().run();
                } else {
                  editor
                    .chain()
                    .focus()
                    .setHeading({ level: level as 1 | 2 | 3 })
                    .run();
                }
              }}
            >
              <span
                className={cn(
                  level === 0 && "text-sm",
                  level === 1 && "text-base font-semibold",
                  level === 2 && "text-sm font-semibold",
                  level === 3 && "text-sm font-medium",
                )}
              >
                {HEADING_LABELS[level]}
              </span>
              {state.heading === level ? <CheckIcon className="ml-auto size-4" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Separator orientation="vertical" className="mx-1.5 h-5" />

      <ToolbarButton
        label="Bold"
        active={state.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <BoldIcon />
      </ToolbarButton>
      <ToolbarButton
        label="Italic"
        active={state.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <ItalicIcon />
      </ToolbarButton>
      <ToolbarButton
        label="Underline"
        active={state.underline}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <UnderlineIcon />
      </ToolbarButton>

      <Separator orientation="vertical" className="mx-1.5 h-5" />

      <ToolbarButton
        label="Bullet list"
        active={state.bulletList}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <ListIcon />
      </ToolbarButton>
      <ToolbarButton
        label="Numbered list"
        active={state.orderedList}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrderedIcon />
      </ToolbarButton>
      <ToolbarButton
        label="Blockquote"
        active={state.blockquote}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <QuoteIcon />
      </ToolbarButton>

      <Separator orientation="vertical" className="mx-1.5 h-5" />

      <ToolbarButton label="Link" active={state.link} onClick={openLinkDialog}>
        <Link2Icon />
      </ToolbarButton>
      {state.link ? (
        <ToolbarButton
          label="Remove link"
          onClick={() => editor.chain().focus().unsetLink().run()}
        >
          <Link2OffIcon />
        </ToolbarButton>
      ) : null}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Text alignment"
            className="text-muted-foreground hover:text-foreground"
          >
            {alignIcon}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-40">
          <DropdownMenuLabel>Alignment</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => editor.chain().focus().setTextAlign("left").run()}>
            <AlignLeftIcon className="size-4" /> Left
            {state.align === "left" ? <CheckIcon className="ml-auto size-4" /> : null}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => editor.chain().focus().setTextAlign("center").run()}>
            <AlignCenterIcon className="size-4" /> Center
            {state.align === "center" ? <CheckIcon className="ml-auto size-4" /> : null}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => editor.chain().focus().setTextAlign("right").run()}>
            <AlignRightIcon className="size-4" /> Right
            {state.align === "right" ? <CheckIcon className="ml-auto size-4" /> : null}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Add a link</DialogTitle>
            <DialogDescription>
              Paste a URL. Links open in a new tab for readers.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Input
              autoFocus
              value={linkUrl}
              onChange={(event) => {
                setLinkUrl(event.target.value);
                setLinkError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  applyLink();
                }
              }}
              placeholder="https://example.com"
              aria-label="Link URL"
              aria-invalid={Boolean(linkError)}
            />
            {linkError ? <p className="text-xs text-destructive">{linkError}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setLinkOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={applyLink}>
              Apply link
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </fieldset>
  );
}
