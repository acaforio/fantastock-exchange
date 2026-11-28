import { readSessionUserId } from "@/lib/session";
import { getCurrentUser } from "@/lib/auth";
import { searchBenchmarkSymbols, searchEquities } from "@/lib/stocks";
import { getTranslations } from "@/i18n/server";

// Ricerca titoli per l'editor del portafoglio: /api/search?q=ferrari
// Per i benchmark del Master (/api/search?q=vwce&tipo=benchmark) anche ETF e indici
export async function GET(req: Request) {
  if (!(await readSessionUserId())) return Response.json({ error: (await getTranslations("stockErrors"))("unauthorized") }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const q = params.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 60) return Response.json({ results: [] });
  const benchmark = params.get("tipo") === "benchmark" && (await getCurrentUser())?.role === "master";
  try {
    return Response.json({ results: benchmark ? await searchBenchmarkSymbols(q.toLowerCase()) : await searchEquities(q.toLowerCase()) });
  } catch {
    return Response.json({ results: [], error: (await getTranslations("stockErrors"))("searchDown") });
  }
}
