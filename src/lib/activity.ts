import "server-only";
import { headers } from "next/headers";
import { db } from "@/db";
import { activityLog } from "@/db/schema";
import { clientIp, type SessionUser } from "./auth";

export async function logActivity(
  user: SessionUser | null,
  action: string,
  entity: string,
  entityId: string | null,
  summary: string,
  details?: Record<string, unknown>,
) {
  let ip: string | null = null;
  try {
    ip = clientIp(await headers());
  } catch {}
  await db.insert(activityLog).values({
    userId: user?.id ?? null,
    userName: user?.name ?? null,
    action,
    entity,
    entityId,
    summary,
    details: details ?? null,
    ip,
  });
}
