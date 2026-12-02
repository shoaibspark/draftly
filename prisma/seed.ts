import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Permission } from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const text = (value: string) => ({ type: "text", text: value });
const bold = (value: string) => ({ type: "text", text: value, marks: [{ type: "bold" }] });
const p = (...nodes: object[]) =>
  nodes.length ? { type: "paragraph", content: nodes } : { type: "paragraph" };
const heading = (level: number, value: string) => ({
  type: "heading",
  attrs: { level },
  content: [text(value)],
});
const bulletList = (...items: string[]) => ({
  type: "bulletList",
  content: items.map((item) => ({
    type: "listItem",
    content: [p(text(item))],
  })),
});
const orderedList = (...items: string[]) => ({
  type: "orderedList",
  content: items.map((item) => ({
    type: "listItem",
    content: [p(text(item))],
  })),
});
const quote = (value: string) => ({
  type: "blockquote",
  content: [p(text(value))],
});

const productStrategy = {
  type: "doc",
  content: [
    heading(1, "Product Strategy 2026"),
    p(
      text("Draftly's 2026 plan focuses on a single outcome: "),
      bold("make writing feel effortless"),
      text(" for small teams. Everything below ladders up to that."),
    ),
    heading(2, "Where we are today"),
    p(
      text(
        "We shipped collaborative drafts, a clean editor, and dependable autosave. Activation is healthy, but weekly retention flattens after the first week.",
      ),
    ),
    bulletList(
      "Drafts created per active team grew 18% quarter over quarter.",
      "Document sharing is used in 42% of accounts.",
      "Support tickets are dominated by formatting and importing questions.",
    ),
    heading(2, "Three bets for the year"),
    orderedList(
      "Frictionless import: bring existing work into Draftly in one step.",
      "Confidence while writing: visible save state and conflict handling.",
      "Sharing that people understand: clear roles, clear ownership.",
    ),
    quote("If a feature does not reduce the time between an idea and a shared draft, it is not on the roadmap."),
    heading(3, "How we will measure success"),
    p(
      text(
        "We will review activation, week-four retention, and the share rate every other week. Targets are intentionally conservative until the import work lands.",
      ),
    ),
  ],
};

const engineeringRoadmap = {
  type: "doc",
  content: [
    heading(1, "Engineering Roadmap"),
    p(
      text(
        "A working list of the platform work required to support the 2026 product bets. Owners are listed per initiative.",
      ),
    ),
    heading(2, "Now"),
    bulletList(
      "Document permissions: owner, editor, and viewer enforcement on every endpoint.",
      "Autosave reliability: versioned writes with conflict detection.",
      "File import for plain text, markdown, and Word documents.",
    ),
    heading(2, "Next"),
    bulletList(
      "Full-text search across document bodies.",
      "Workspace-level folders and pinned documents.",
      "Audit trail for sharing changes.",
    ),
    heading(2, "Explicitly not now"),
    p(
      text(
        "Real-time co-editing, comments, and version history are out of scope for this cycle. We will revisit once retention work is complete.",
      ),
    ),
  ],
};

const marketingNotes = {
  type: "doc",
  content: [
    heading(1, "Marketing Campaign Notes"),
    p(text("Working notes for the spring launch. Keep this document factual and shareable.")),
    heading(2, "Positioning"),
    p(
      text("Draftly is the calm place to write and share a first draft with a small team. "),
      text("No setup ceremony, no heavy workspace to configure."),
    ),
    heading(2, "Launch checklist"),
    bulletList(
      "Draft the announcement post.",
      "Record a two minute walkthrough.",
      "Prepare the changelog entry.",
      "Schedule the customer newsletter.",
    ),
    heading(2, "Open questions"),
    quote("Do we lead with import, or with sharing? Test both headlines with the waitlist."),
  ],
};

const q4Planning = {
  type: "doc",
  content: [
    heading(1, "Q4 Planning"),
    heading(2, "Goals"),
    orderedList(
      "Close the quarter with a stable release candidate.",
      "Reduce time to first shared document to under five minutes.",
      "Publish the import workflow to all customers.",
    ),
    heading(2, "Risks"),
    bulletList(
      "Permission edge cases around shared links.",
      "Large document imports timing out.",
      "Support load during the launch week.",
    ),
    p(text("Owner: James Wilson. Review every Friday at 10:00.")),
  ],
};

async function main() {
  const alex = await prisma.user.upsert({
    where: { email: "alex@draftly.demo" },
    update: { name: "Alex Morgan", title: "Product Lead", avatarColor: "#4f46e5" },
    create: {
      name: "Alex Morgan",
      email: "alex@draftly.demo",
      title: "Product Lead",
      avatarColor: "#4f46e5",
    },
  });

  const sarah = await prisma.user.upsert({
    where: { email: "sarah@draftly.demo" },
    update: { name: "Sarah Chen", title: "Marketing Manager", avatarColor: "#0891b2" },
    create: {
      name: "Sarah Chen",
      email: "sarah@draftly.demo",
      title: "Marketing Manager",
      avatarColor: "#0891b2",
    },
  });

  const james = await prisma.user.upsert({
    where: { email: "james@draftly.demo" },
    update: { name: "James Wilson", title: "Engineering Manager", avatarColor: "#b45309" },
    create: {
      name: "James Wilson",
      email: "james@draftly.demo",
      title: "Engineering Manager",
      avatarColor: "#b45309",
    },
  });

  const documents = [
    {
      id: "doc_product_strategy_2026",
      title: "Product Strategy 2026",
      content: productStrategy,
      ownerId: alex.id,
    },
    {
      id: "doc_engineering_roadmap",
      title: "Engineering Roadmap",
      content: engineeringRoadmap,
      ownerId: alex.id,
    },
    {
      id: "doc_marketing_campaign_notes",
      title: "Marketing Campaign Notes",
      content: marketingNotes,
      ownerId: sarah.id,
    },
    {
      id: "doc_q4_planning",
      title: "Q4 Planning",
      content: q4Planning,
      ownerId: james.id,
    },
  ];

  for (const document of documents) {
    await prisma.document.upsert({
      where: { id: document.id },
      update: {
        title: document.title,
        content: document.content,
        ownerId: document.ownerId,
      },
      create: document,
    });

    // Give every seeded document a baseline snapshot. Existing snapshots are
    // left untouched so reseeding never rewrites history.
    await prisma.documentVersion.upsert({
      where: {
        documentId_versionNumber: { documentId: document.id, versionNumber: 1 },
      },
      update: {},
      create: {
        documentId: document.id,
        versionNumber: 1,
        title: document.title,
        content: document.content,
        authorId: document.ownerId,
      },
    });
  }

  const shares: { documentId: string; userId: string; permission: Permission }[] = [
    { documentId: "doc_product_strategy_2026", userId: sarah.id, permission: "EDITOR" },
    { documentId: "doc_engineering_roadmap", userId: james.id, permission: "VIEWER" },
  ];

  for (const share of shares) {
    await prisma.documentShare.upsert({
      where: { documentId_userId: { documentId: share.documentId, userId: share.userId } },
      update: { permission: share.permission },
      create: share,
    });
  }

  console.log(
    `Seeded 3 users, ${documents.length} documents, their baseline versions and ${shares.length} sharing records.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
