const FINANCIAL = ["Ngân hàng", "Bảo hiểm", "Dịch vụ tài chính"];
const sum = (a: number[]) => a.reduce((t, x) => t + x, 0);

export type Financials = Partial<
  Record<"profit" | "equity" | "divPaid" | "cfo" | "capex" | "income" | "debtS" | "debtL", (number | null)[]>
>;

export type Stock = {
  code: string;
  name: string;
  floor: string;
  industry: string;
  price: number;
  value: number;
  dps: number[];
  chg3m: number | null;
  fin: Financials;
};

export type Filters = {
  years: number | "";
  minYield: number | "";
  maxPayout: number | "";
  minRoe: number | "";
  maxDebt: number | "";
  needFcf: boolean;
  minValue: number | "";
  floor: string;
  industry: string;
};

export type Metrics = {
  dps: number[];
  paidYears: number;
  streak: number;
  avgDps: number;
  yield: number;
  lastYearYield: number;
  payout: number | null;
  roe: number | null;
  debt: number | null;
  fcfCover: number | null;
  isFinancial: boolean;
};

export type ScreenedStock = Stock &
  Metrics & {
    dpsAll: number[];
    tier: "Ưu tiên" | "Theo dõi" | "Khác";
    warn: string[];
    buyPrice: number;
    note?: string;
  };

/** Metrics for one stock over the last `n` years. null = not available. */
export function measure(s: Stock, n: number): Metrics {
  const dps = s.dps.slice(-n);
  const fin = s.fin;
  const col = (k: keyof Financials) => (fin[k] || []).slice(-n);
  const years = col("profit")
    .map((profit, i) => ({
      profit,
      equity: col("equity")[i],
      divPaid: col("divPaid")[i],
      cfo: col("cfo")[i],
      capex: col("capex")[i],
      income: col("income")[i],
    }))
    .filter((y): y is typeof y & { profit: number } => y.profit !== null);

  let streak = 0;
  for (let i = s.dps.length - 1; i >= 0 && s.dps[i] > 0; i--) streak++;

  const avgDps = sum(dps) / n;
  const profit = sum(years.map((y) => y.profit));
  const paid = sum(years.map((y) => Math.abs(y.divPaid || 0)));
  const roes = years.filter((y) => (y.equity ?? 0) > 0).map((y) => y.profit / (y.equity as number));
  const isFinancial = FINANCIAL.includes(s.industry);
  const equity = fin.equity?.at(-1);
  const debt = (fin.debtS?.at(-1) || 0) + (fin.debtL?.at(-1) || 0);
  const free = sum(years.map((y) => (y.cfo || 0) + (y.capex || 0) + (y.income || 0)));

  return {
    dps,
    paidYears: dps.filter((d) => d > 0).length,
    streak,
    avgDps,
    yield: avgDps / s.price,
    lastYearYield: dps.at(-1)! / s.price,
    payout: paid > 0 && profit > 0 ? paid / profit : null,
    roe: roes.length ? sum(roes) / roes.length : null,
    debt: !isFinancial && equity != null && equity > 0 ? debt / equity : null,
    fcfCover: !isFinancial && paid > 0 && years.some((y) => y.cfo !== null) ? free / paid : null,
    isFinancial,
  };
}

export function warnings(s: Stock, m: Metrics): string[] {
  const out: string[] = [];
  const profits = (s.fin.profit || []).filter((p): p is number => p !== null);
  const paidDps = m.dps.filter((d) => d > 0).sort((a, b) => a - b);
  const median = paidDps[Math.floor((paidDps.length - 1) / 2)];
  if (m.payout !== null && m.payout > 1) out.push("Trả vượt lợi nhuận");
  if (m.fcfCover !== null && m.fcfCover < 1) out.push("Dòng tiền tự do không đủ trả");
  if (profits.length >= 3 && profits.at(-1)! < profits.at(-3)! * 0.8) out.push("Lợi nhuận giảm");
  if (paidDps.length >= 3 && paidDps.at(-1)! > median * 2.5) out.push("Có năm cổ tức đột biến");
  if (s.chg3m !== null && s.chg3m < -0.25) out.push(`Giá giảm ${Math.round(-s.chg3m * 100)}% trong 3 tháng`);
  if (s.value < 1) out.push("Thanh khoản thấp");
  if (m.payout === null) out.push("Thiếu số liệu chi trả");
  return out;
}

/** A limit that is set but cannot be checked passes; debt/FCF are skipped for financial firms. */
export function screen(stocks: Stock[], f: Filters): ScreenedStock[] {
  const years = Math.max(1, Math.round(Number(f.years)) || 1);
  return stocks.flatMap((s) => {
    const m = measure(s, Math.min(years, s.dps.length));
    const y = m.yield * 100;
    if (m.paidYears < years || y < Number(f.minYield)) return [];
    if (f.maxPayout !== "" && m.payout !== null && m.payout * 100 > f.maxPayout) return [];
    if (f.minRoe !== "" && (m.roe === null || m.roe * 100 < f.minRoe)) return [];
    if (f.maxDebt !== "" && m.debt !== null && m.debt > f.maxDebt) return [];
    if (f.needFcf && m.fcfCover !== null && m.fcfCover < 1) return [];
    if (f.minValue !== "" && s.value < f.minValue) return [];
    if (f.floor && s.floor !== f.floor) return [];
    if (f.industry && s.industry !== f.industry) return [];
    const tier = y >= 10 ? "Ưu tiên" : y >= 7 ? "Theo dõi" : "Khác";
    return [
      {
        ...s,
        ...m,
        dpsAll: s.dps,
        tier,
        warn: warnings(s, m),
        buyPrice: m.avgDps / (Number(f.minYield) / 100 || 0.1),
      } satisfies ScreenedStock,
    ];
  });
}

export const DEFAULTS: Filters = {
  years: 5,
  minYield: 10,
  maxPayout: 100,
  minRoe: 10,
  maxDebt: 1.5,
  needFcf: false,
  minValue: 0.5,
  floor: "",
  industry: "",
};
