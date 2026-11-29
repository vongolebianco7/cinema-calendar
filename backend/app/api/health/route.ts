import { prisma } from "../../../lib/prisma";
import { json, rateLimited, options } from "../../../lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = rateLimited(request, 60); if (limited) return limited;
  try {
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
    const frames = error && typeof error === "object" && "stack" in error
      ? String(error.stack).split("\n").slice(1, 6).map((line) =>
          line.replace(/[^A-Za-z0-9_./@:$ ()-]/g, "").slice(0, 180)
        )
      : [];
    console.error("Cinelva database health check failed", JSON.stringify({
      code: errorCode,
      databaseBinding: Boolean(process.env.DATABASE_URL),
      frames,
    }));
    return json(
      {
        ok: false,
        database: "down",
        database_binding: Boolean(process.env.DATABASE_URL),
        database_error_code: errorCode,
        database_error_frames: frames,
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}

export async function OPTIONS(request: Request) { return options(request); }
