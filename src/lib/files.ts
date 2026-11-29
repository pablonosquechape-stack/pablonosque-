import "server-only";
import type { FileRow } from "@/db/schema";
import type { FileCardData } from "@/components/client/file-viewer";
import { fmtDateTime } from "./utils";

export function toFileCard(f: FileRow, ctx?: { clients?: Map<string, string>; jobs?: Map<string, string> }): FileCardData {
  const parts = [f.clientId ? ctx?.clients?.get(f.clientId) : null, f.jobId ? ctx?.jobs?.get(f.jobId) : null].filter(Boolean);
  return {
    id: f.id,
    originalName: f.originalName,
    mimeType: f.mimeType,
    sizeBytes: f.sizeBytes,
    category: f.category,
    documentDate: f.documentDate,
    uploadedAt: fmtDateTime(f.createdAt),
    description: f.description,
    clientId: f.clientId,
    projectId: f.projectId,
    jobId: f.jobId,
    visibleToClient: f.visibleToClient,
    context: parts.join(" · ") || undefined,
    sha256: f.sha256,
  };
}

export const maxUploadMb = () => Number(process.env.MAX_UPLOAD_MB ?? 4096);
