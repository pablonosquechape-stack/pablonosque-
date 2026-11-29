import { NextResponse, type NextRequest } from "next/server";
import { Readable } from "stream";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { files } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { driver, presignedGet, readLocal, statObject, verifyFileToken } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Entrega un archivo. Acceso permitido a:
 *  - administradores con sesión;
 *  - usuarios cliente con sesión, solo para archivos de SU cliente marcados como visibles;
 *  - cualquiera con un enlace temporal firmado vigente (?token=...).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("No encontrado", { status: 404 });
  const [f] = await db.select().from(files).where(eq(files.id, id));
  if (!f || f.status !== "ready") return new NextResponse("No encontrado", { status: 404 });

  const token = req.nextUrl.searchParams.get("token");
  let allowed = verifyFileToken(f.id, token);
  if (!allowed) {
    const u = await getCurrentUser();
    if (u?.role === "admin") allowed = true;
    else if (u?.role === "client" && f.clientId === u.clientId && f.visibleToClient && !f.deletedAt) allowed = true;
  }
  if (!allowed) return new NextResponse("No autorizado", { status: 403 });

  const download = req.nextUrl.searchParams.get("download") === "1";
  const disposition = `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(f.originalName)}`;

  if (driver() === "s3") {
    const url = await presignedGet(f.storageKey, f.originalName, f.mimeType, download, 600);
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store" } });
  }

  const size = await statObject(f.storageKey);
  if (size === null) return new NextResponse("El archivo no se encuentra en el almacenamiento", { status: 410 });
  const headers: Record<string, string> = {
    "Content-Type": f.mimeType,
    "Content-Disposition": disposition,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff",
  };
  if (f.mimeType.startsWith("text/")) headers["Content-Security-Policy"] = "sandbox";
  const range = req.headers.get("range");
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m?.[1] ? Number(m[1]) : 0;
    let end = m?.[2] ? Number(m[2]) : size - 1;
    if (!m?.[1] && m?.[2]) {
      start = Math.max(0, size - Number(m[2]));
      end = size - 1;
    }
    if (start >= size || end >= size || start > end) return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    const stream = await readLocal(f.storageKey, { start, end });
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  const stream = await readLocal(f.storageKey);
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, { headers: { ...headers, "Content-Length": String(size) } });
}
