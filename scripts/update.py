#!/usr/bin/env python3
"""Fetch VNDirect public data and build public/data.json. Stdlib only."""
import datetime as dt, json, statistics, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

API = "https://api-finfo.vndirect.com.vn/v4"
OUT = Path(__file__).resolve().parent.parent / "public" / "data.json"
TODAY = dt.date.today()
END = TODAY.year if TODAY.month == 12 else TODAY.year - 1   # last (nearly) complete dividend year
DIV_YEARS = list(range(END - 4, END + 1))
FS_YEARS = list(range(END - 5, END))
ITEMS = {23003: "profit", 14000: "equity", 33600: "divPaid", 600142: "divPaid",
         32000: "cfo", 32100: "capex", 32700: "income", 13110: "debtS", 13340: "debtL"}

def get(path, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(f"{API}/{path}", headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)["data"]
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))

def adjusted_dividends(cash, stock):
    """Cash DPS per calendar year of ex-date, restated for later stock dividends."""
    out = {y: 0.0 for y in DIV_YEARS}
    for e in cash:
        date = e["effectiveDate"]
        year = int(date[:4])
        if year not in out or date > TODAY.isoformat():
            continue
        factor = 1.0
        for s in stock:
            if date <= s["effectiveDate"] <= TODAY.isoformat():
                factor *= 1 + (s.get("ratio") or 0) / 100
        out[year] += (e.get("dividend") or 0) / factor
    return [round(out[y]) for y in DIV_YEARS]

def financials(code):
    q = f"financial_statements?q=code:{code}~reportType:ANNUAL~fiscalDate:gte:{FS_YEARS[0]}-01-01&size=8000"
    rows = {k: [None] * len(FS_YEARS) for k in set(ITEMS.values())}
    for r in get(q):
        key, year = ITEMS.get(int(r["itemCode"])), int(r["fiscalDate"][:4])
        if key and year in FS_YEARS:
            rows[key][FS_YEARS.index(year)] = round(r["numericValue"] / 1e9, 1)  # billion VND
    return rows

def change_3m(code):
    """Price change over about 3 months, adjusted for splits and stock dividends."""
    now = int(time.time())
    url = f"https://dchart-api.vndirect.com.vn/dchart/history?resolution=D&symbol={code}&from={now - 92 * 86400}&to={now}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=40) as r:
            close = json.load(r)["c"]
        return round(close[-1] / close[0] - 1, 3)
    except Exception:
        return None

def main():
    since = f"{DIV_YEARS[0]}-01-01"
    events = {}
    for kind in ("DIVIDEND", "STOCKDIV", "KINDDIV"):
        data = get(f"events?q=type:{kind}~locale:VN~effectiveDate:gte:{since}&size=20000")
        print(kind, len(data))
        for e in data:
            bucket = events.setdefault(e["code"], {"cash": [], "stock": []})
            bucket["cash" if kind == "DIVIDEND" else "stock"].append(e)

    stocks = {s["code"]: s for s in get("stocks?q=type:STOCK~status:listed&size=5000")
              if s.get("floor") in ("HOSE", "HNX", "UPCOM")}
    industry = {}
    for ind in get("industry_classification?q=industryLevel:2&size=100"):
        for c in ind["codeList"].split(","):
            industry[c.strip()] = ind["vietnameseName"]

    # Latest price plus average traded value over the last 20 sessions.
    prices, values, sessions, day = {}, {}, 0, TODAY
    while sessions < 20 and (TODAY - day).days < 45:
        rows = get(f"stock_prices?q=date:{day.isoformat()}&size=5000")
        if rows:
            sessions += 1
            for r in rows:
                if r.get("close"):
                    prices.setdefault(r["code"], (r["close"] * 1000, r["date"]))
                values[r["code"]] = values.get(r["code"], 0) + (r.get("nmValue") or 0)
        day -= dt.timedelta(days=1)

    picked = {}
    for code, ev in events.items():
        if code in stocks and code in prices:
            dps = adjusted_dividends(ev["cash"], ev["stock"])
            if sum(1 for d in dps if d > 0) >= 3:
                picked[code] = dps
    print("candidates", len(picked))

    def build(code):
        try:
            fin = financials(code)
        except Exception as exc:
            print("skip financials", code, exc, file=sys.stderr)
            fin = {}
        s = stocks[code]
        return {"code": code, "name": s.get("shortName") or s.get("companyName"), "floor": s["floor"],
                "industry": industry.get(code, "Khác"), "price": round(prices[code][0]),
                "value": round(values.get(code, 0) / max(sessions, 1) / 1e9, 2),
                "dps": picked[code], "chg3m": change_3m(code), "fin": fin}

    with ThreadPoolExecutor(6) as pool:
        result = list(pool.map(build, sorted(picked)))
    missing = sum(1 for r in result if not r["fin"])
    if not result or missing > len(result) * 0.05:
        sys.exit(f"Too much missing data ({missing}/{len(result)}), data.json left unchanged")
    OUT.write_text(json.dumps({"updated": TODAY.isoformat(), "priceDate": max(p[1] for p in prices.values()),
                               "divYears": DIV_YEARS, "fsYears": FS_YEARS, "stocks": result},
                              ensure_ascii=False, separators=(",", ":")))
    print("wrote", len(result), "stocks,", OUT.stat().st_size // 1024, "KB, missing financials:", missing)

if __name__ == "__main__":
    main()
