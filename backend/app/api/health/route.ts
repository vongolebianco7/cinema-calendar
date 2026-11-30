import { prisma } from "../../../lib/prisma";
import { json, rateLimited, options } from "../../../lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const limited = rateLimited(request, 60); if (limited) return limited;
    await prisma.$queryRaw`SELECT 1`;
    return json({
      ok: true,
      database: "up",
      database_binding: Boolean(process.env.DATABASE_URL),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    const rawCode = error && typeof error === "object" && "code" in error
      ? String(error.code)
      : "";
    const errorCode = /^[A-Za-z0-9_.-]{1,32}$/.test(rawCode) ? rawCode : "unknown";
    const rawName = error instanceof Error ? error.name : typeof error;
    const errorName = /^[A-Za-z0-9_.-]{1,48}$/.test(rawName) ? rawName : "unknown";
    console.error("Cinelva database health check failed", JSON.stringify({
      code: errorCode,
      name: errorName,
      databaseBinding: Boolean(process.env.DATABASE_URL),
    }));
    return json(
      {
        ok: false,
        database: "down",
        database_binding: Boolean(process.env.DATABASE_URL),
        database_error_code: errorCode,
        database_error_name: errorName,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}

export async function OPTIONS(request: Request) { return options(request); }
