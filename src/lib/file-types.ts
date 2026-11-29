// Validación de archivos permitidos (se usa en cliente y servidor).
export const ALLOWED: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
  gif: "image/gif",
  pdf: "application/pdf",
  mp4: "video/mp4",
  mov: "video/quicktime",
  m4v: "video/x-m4v",
  webm: "video/webm",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  opus: "audio/opus",
  flac: "audio/flac",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  odt: "application/vnd.oasis.opendocument.text",
  rtf: "application/rtf",
  txt: "text/plain",
  md: "text/markdown",
  srt: "text/plain",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  csv: "text/csv",
  zip: "application/zip",
};

export const ACCEPT_ATTR = Object.keys(ALLOWED)
  .map((e) => "." + e)
  .join(",");

export function extOf(name: string) {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return m ? m[1].toLowerCase() : "";
}

export function validateFileName(name: string): { ok: true; mime: string } | { ok: false; error: string } {
  const ext = extOf(name);
  const mime = ALLOWED[ext];
  if (!mime) return { ok: false, error: `Formato no permitido (.${ext || "sin extensión"})` };
  return { ok: true, mime };
}

export type Kind = "image" | "video" | "audio" | "pdf" | "text" | "office" | "other";
export function kindOf(mime: string): Kind {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime === "application/pdf") return "pdf";
  if (mime.startsWith("text/")) return "text";
  if (mime.includes("word") || mime.includes("opendocument") || mime.includes("sheet") || mime.includes("excel")) return "office";
  return "other";
}

/** Formatos que el navegador puede reproducir/mostrar sin descargar */
export function isPreviewable(mime: string) {
  return (
    ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mime) ||
    ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"].includes(mime) ||
    mime.startsWith("audio/") ||
    mime === "application/pdf" ||
    mime.startsWith("text/")
  );
}

/** Verifica la firma binaria de formatos donde es sencillo hacerlo (evita archivos renombrados). */
export function checkMagic(mime: string, head: Buffer): boolean {
  const hex = head.subarray(0, 12).toString("hex");
  switch (mime) {
    case "application/pdf":
      return head.subarray(0, 5).toString("latin1") === "%PDF-";
    case "image/png":
      return hex.startsWith("89504e470d0a1a0a");
    case "image/jpeg":
      return hex.startsWith("ffd8ff");
    case "image/gif":
      return head.subarray(0, 4).toString("latin1") === "GIF8";
    case "image/webp":
      return head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP";
    case "video/mp4":
    case "video/quicktime":
    case "video/x-m4v":
    case "audio/mp4":
      return head.subarray(4, 8).toString("latin1") === "ftyp" || ["moov", "mdat", "wide", "free"].includes(head.subarray(4, 8).toString("latin1"));
    default:
      return true;
  }
}
