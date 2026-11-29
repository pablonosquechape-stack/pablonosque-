import "server-only";
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { createReadStream, createWriteStream, promises as fs } from "fs";
import path from "path";
import { Readable, Transform } from "stream";
import { pipeline } from "stream/promises";
import { S3Client, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export type PutResult = { size: number; sha256: string; head: Buffer };

/** Cuenta bytes y calcula SHA-256 mientras el archivo pasa, y corta si supera el máximo. */
function meter(maxBytes: number) {
  const hash = createHash("sha256");
  let size = 0;
  let head = Buffer.alloc(0);
  const t = new Transform({
    transform(chunk, _enc, cb) {
      size += chunk.length;
      if (size > maxBytes) return cb(new Error("El archivo supera el tamaño máximo permitido"));
      if (head.length < 16) head = Buffer.concat([head, chunk.subarray(0, 16 - head.length)]);
      hash.update(chunk);
      cb(null, chunk);
    },
  });
  return { t, result: () => ({ size, sha256: hash.digest("hex"), head }) };
}

export const maxUploadBytes = () => Number(process.env.MAX_UPLOAD_MB ?? 4096) * 1024 * 1024;

// ---------------- Driver local (disco) ----------------
const baseDir = () => path.resolve(process.env.STORAGE_DIR ?? "./storage");
function safePath(key: string) {
  const p = path.resolve(baseDir(), key);
  if (!p.startsWith(baseDir() + path.sep)) throw new Error("Ruta inválida");
  return p;
}

// ---------------- Driver S3 (Supabase Storage / S3 compatible) ----------------
let s3: S3Client | null = null;
function s3c() {
  if (!s3)
    s3 = new S3Client({
      endpoint: process.env.S3_ENDPOINT,
      region: process.env.S3_REGION ?? "us-east-1",
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
      },
    });
  return s3;
}
const bucket = () => process.env.S3_BUCKET ?? "evidencias";
export const driver = () => (process.env.STORAGE_DRIVER === "s3" ? "s3" : "local");

export async function putObject(key: string, body: Readable, contentType: string): Promise<PutResult> {
  const m = meter(maxUploadBytes());
  if (driver() === "local") {
    const dest = safePath(key);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    const tmp = dest + ".part";
    try {
      await pipeline(body, m.t, createWriteStream(tmp, { flags: "wx" }));
      await fs.rename(tmp, dest);
    } catch (e) {
      await fs.rm(tmp, { force: true });
      throw e;
    }
    return m.result();
  }
  const pass = body.pipe(m.t);
  body.on("error", (e) => pass.destroy(e));
  await new Upload({
    client: s3c(),
    params: { Bucket: bucket(), Key: key, Body: pass, ContentType: contentType },
    queueSize: 4,
    partSize: 8 * 1024 * 1024,
  }).done();
  return m.result();
}

export async function statObject(key: string): Promise<number | null> {
  try {
    if (driver() === "local") return (await fs.stat(safePath(key))).size;
    const r = await s3c().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return r.ContentLength ?? 0;
  } catch {
    return null;
  }
}

/** Abre el archivo (local) con soporte de rangos para reproducir videos */
export async function readLocal(key: string, range?: { start: number; end: number }) {
  return createReadStream(safePath(key), range);
}

export async function readObjectFully(key: string): Promise<Buffer> {
  if (driver() === "local") return fs.readFile(safePath(key));
  const r = await s3c().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  return Buffer.from(await r.Body!.transformToByteArray());
}

/** URL prefirmada y temporal del proveedor S3 */
export async function presignedGet(key: string, filename: string, mime: string, download: boolean, seconds = 600) {
  return getSignedUrl(
    s3c(),
    new GetObjectCommand({
      Bucket: bucket(),
      Key: key,
      ResponseContentType: mime,
      ResponseContentDisposition: `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(filename)}`,
    }),
    { expiresIn: seconds },
  );
}

export async function deleteObject(key: string) {
  if (driver() === "local") await fs.rm(safePath(key), { force: true });
  else await s3c().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

// ---------------- Enlaces temporales firmados ----------------
const secret = () => {
  const s = process.env.APP_SECRET;
  if (!s || s.length < 16) throw new Error("APP_SECRET no está configurado");
  return s;
};

export function signFileToken(fileId: string, expiresAtMs: number) {
  const payload = `${fileId}.${expiresAtMs}`;
  const sig = createHmac("sha256", secret()).update(payload).digest("base64url");
  return `${expiresAtMs}.${sig}`;
}

export function verifyFileToken(fileId: string, token: string | null) {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const expected = createHmac("sha256", secret()).update(`${fileId}.${exp}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
