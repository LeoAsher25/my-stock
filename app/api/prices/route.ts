export const dynamic = "force-dynamic";

const API = "https://api-finfo.vndirect.com.vn/v4/stock_prices";
const TTL = 60_000;

type LivePrices = { date: string; fetchedAt: number; prices: Record<string, number> };

let cached: LivePrices | null = null; // second guard: the CDN cache can be bypassed with a query string

async function latestPrices(): Promise<LivePrices> {
  const day = new Date(Date.now() + 7 * 3600_000); // Vietnam time
  for (let i = 0; i < 12; i++, day.setUTCDate(day.getUTCDate() - 1)) {
    const res = await fetch(`${API}?q=date:${day.toISOString().slice(0, 10)}&size=5000`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`VNDirect ${res.status}`);
    const rows = ((await res.json()).data as { code: string; date: string; close: number }[]).filter((r) => r.close > 0);
    if (rows.length) {
      return { date: rows[0].date, fetchedAt: Date.now(), prices: Object.fromEntries(rows.map((r) => [r.code, Math.round(r.close * 1000)])) };
    }
  }
  throw new Error("No price data");
}

export async function GET() {
  try {
    if (!cached || Date.now() - cached.fetchedAt > TTL) cached = await latestPrices();
    return Response.json(cached, { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Không lấy được giá" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
