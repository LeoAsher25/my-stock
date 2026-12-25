export const dynamic = "force-dynamic";

const API = "https://api-finfo.vndirect.com.vn/v4";
// modelType per company form: normal, bank, securities, insurance
const MODELS = { balance: [1, 101, 89, 411], income: [2, 102, 90, 412], cash: [3, 103, 91, 413] };
const PERIODS = 10;

type Model = { modelType: number; itemCode: number; itemVnName: string; displayOrder: number; displayLevel: number };
type Value = { modelType: number; itemCode: number; numericValue: number; fiscalDate: string };

async function get<T>(path: string): Promise<T[]> {
  const res = await fetch(`${API}/${path}`, { headers: { "User-Agent": "Mozilla/5.0" }, cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`VNDirect ${res.status}`);
  return (await res.json()).data;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code") || "";
  const type = params.get("type") === "QUARTER" ? "QUARTER" : "ANNUAL";
  if (!/^[A-Z0-9]{3}$/.test(code)) return Response.json({ error: "Mã không hợp lệ" }, { status: 400 });

  try {
    const wanted = Object.values(MODELS).flat();
    const since = new Date().getFullYear() - (type === "ANNUAL" ? PERIODS + 1 : 4);
    const [models, values] = await Promise.all([
      get<Model>(`financial_models?q=codeList:${code}&size=5000`),
      get<Value>(`financial_statements?q=code:${code}~reportType:${type}~modelType:${wanted.join(",")}~fiscalDate:gte:${since}-01-01&size=20000`),
    ]);
    const periods = [...new Set(values.map((v) => v.fiscalDate))].sort().reverse().slice(0, PERIODS);
    const byItem = new Map<string, number>();
    for (const v of values) byItem.set(`${v.modelType}:${v.itemCode}:${v.fiscalDate}`, v.numericValue);

    const statements = Object.fromEntries(
      Object.entries(MODELS).map(([key, types]) => [
        key,
        models
          .filter((m) => types.includes(m.modelType))
          .sort((a, b) => a.displayOrder - b.displayOrder)
          .map((m) => ({
            id: `${m.modelType}:${m.itemCode}`,
            name: m.itemVnName,
            level: m.displayLevel,
            values: periods.map((p) => byItem.get(`${m.modelType}:${m.itemCode}:${p}`) ?? null),
          })),
      ]),
    );
    return Response.json({ periods, statements }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=3600" } });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Không lấy được báo cáo" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
