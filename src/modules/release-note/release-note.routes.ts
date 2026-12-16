import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { asyncHandler } from "../../utils/asyncHandler";
import { isSuperAdmin, requireAdminAuth, requireSuperAdmin } from "../../middleware/auth";
import { deleteUploadedFile, upload, uploadFile } from "../../middleware/upload";
import { BadRequestError, NotFoundError } from "../../utils/httpError";
import { parseId } from "../../utils/parseId";

// Pocket's "What's new" notes. Everyone signed in reads the published ones;
// super admins write them (and also see drafts with ?all=1).

export const releaseNoteItemSchema = z.object({
  kind: z.enum(["new", "improved", "fixed"]),
  title: z.string().trim().min(1, "Required").max(60),
  // One short line after the title; optional.
  text: z.string().trim().max(300).default(""),
  // A picture shown with it, uploaded first (POST /images).
  imageUrl: z.string().regex(/^\/api\/files\/\d+$/, "Upload the image first").optional(),
});

export const releaseNoteSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  // e.g. "1.10.0"; empty means a live update with no version.
  version: z
    .string()
    .trim()
    .max(20)
    .nullish()
    .transform((value) => value || null),
  items: z.array(releaseNoteItemSchema).min(1, "Add at least one item").max(20),
  isPublished: z.boolean().default(true),
});

// The pictures of a note's items, as stored (the items are plain JSON).
export function releaseNoteImages(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items.map((item) => item?.imageUrl).filter((url): url is string => typeof url === "string");
}

async function list(req: Request, res: Response) {
  const withDrafts = req.query.all === "1" && isSuperAdmin(req.admin);
  const rows = await prisma.releaseNote.findMany({
    where: withDrafts ? {} : { isPublished: true },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take: 50,
  });
  res.json({ data: rows });
}

async function create(req: Request, res: Response) {
  const data = releaseNoteSchema.parse(req.body);
  const row = await prisma.releaseNote.create({ data });
  res.status(201).json({ data: row });
}

// Multipart: an "image" file. Returns the path to put on an item.
async function uploadImage(req: Request, res: Response) {
  // `upload` lets PDFs through too (resumes).
  if (!req.file?.mimetype.startsWith("image/")) throw BadRequestError("Choose an image");
  res.status(201).json({ data: { url: await uploadFile(req.file) } });
}

async function update(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const data = releaseNoteSchema.parse(req.body);
  const existing = await prisma.releaseNote.findUnique({ where: { id } });
  if (!existing) throw NotFoundError("Release note not found");
  const row = await prisma.releaseNote.update({ where: { id }, data });
  // Pictures taken off or replaced.
  const kept = new Set(releaseNoteImages(data.items));
  await Promise.all(releaseNoteImages(existing.items).filter((url) => !kept.has(url)).map(deleteUploadedFile));
  res.json({ data: row });
}

async function remove(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const existing = await prisma.releaseNote.findUnique({ where: { id }, select: { items: true } });
  await prisma.releaseNote.deleteMany({ where: { id } });
  await Promise.all(releaseNoteImages(existing?.items).map(deleteUploadedFile));
  res.status(204).send();
}

const manage = [...requireAdminAuth, requireSuperAdmin];

export const releaseNoteAdminRouter = Router();
releaseNoteAdminRouter.get("/", ...requireAdminAuth, asyncHandler(list));
releaseNoteAdminRouter.post("/", ...manage, asyncHandler(create));
releaseNoteAdminRouter.post("/images", ...manage, upload.single("image"), asyncHandler(uploadImage));
releaseNoteAdminRouter.put("/:id", ...manage, asyncHandler(update));
releaseNoteAdminRouter.delete("/:id", ...manage, asyncHandler(remove));
