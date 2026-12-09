import { NextResponse } from "next/server";
import { fetchAiNews } from "@/lib/news";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const force = searchParams.get("fresh") === "1";
  try {
    const data = await fetchAiNews(force);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "public, max-age=300" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: `Failed to load AI news: ${(err as Error).message}`,
        errorCode: "unknown",
      },
      { status: 502 }
    );
  }
}
