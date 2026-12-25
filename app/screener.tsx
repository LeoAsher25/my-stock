"use client";
import { Fragment, useState } from "react";
import { DEFAULTS, screen, type Filters, type ScreenedStock } from "../lib/screen";
import type { Notes, ScreenerData } from "../lib/data";
import Financials from "./financials";
import { InfoTip, NumberField, SelectField, SearchField, GuideDialog, Pagination } from "./components";

const num = (x: number | null | undefined, d = 0) =>
  x === null || x === undefined ? "—" : x.toLocaleString("vi-VN", { maximumFractionDigits: d });
const pct = (x: number | null) => (x === null ? "—" : `${num(x * 100, 1)}%`);

type Column = {
  key: string;
  label: string;
  render: (r: ScreenedStock) => React.ReactNode;
  tip: string;
};

const COLUMNS: Column[] = [
  {
    key: "code",
    label: "Mã",
    render: (r) => <strong>{r.code}{r.note ? " ★" : ""}</strong>,
    tip: "Mã chứng khoán. ★ = đã có phân tích của Claude.",
  },
  {
    key: "tier",
    label: "Nhóm",
    render: (r) => <span className={`tier t${r.tier === "Ưu tiên" ? 1 : r.tier === "Theo dõi" ? 2 : 3}`}>{r.tier}</span>,
    tip: "Ưu tiên: Yield TB ≥10%. Theo dõi: 7–10%. Khác: dưới 7% nhưng vẫn qua được bộ lọc.",
  },
  {
    key: "warn",
    label: "Cảnh báo",
    render: (r) => r.warn.join(" · "),
    tip: "Các rủi ro tự động phát hiện: trả vượt lợi nhuận, dòng tiền không đủ, lợi nhuận giảm, cổ tức đột biến, giá giảm mạnh, thanh khoản thấp, thiếu số liệu.",
  },
  {
    key: "yield",
    label: "Yield TB",
    render: (r) => pct(r.yield),
    tip: "Trung bình cộng cổ tức tiền mặt/cp trong N năm, chia cho giá hiện tại. Dễ bị lệch nếu có 1 năm chi trả đột biến.",
  },
  {
    key: "lastYearYield",
    label: "Yield năm gần nhất",
    render: (r) => pct(r.lastYearYield),
    tip: "Cổ tức tiền mặt/cp của năm gần nhất, chia cho giá hiện tại. Khác Yield TB (trung bình nhiều năm) ở chỗ chỉ phản ánh đúng 1 năm, dễ cao/thấp bất thường.",
  },
  {
    key: "streak",
    label: "Năm liên tiếp",
    render: (r) => (r.streak >= 5 ? "≥5" : String(r.streak)),
    tip: "Số năm liên tiếp gần nhất có trả cổ tức tiền mặt, tính đến năm gần nhất.",
  },
  {
    key: "price",
    label: "Giá",
    render: (r) => num(r.price),
    tip: "Giá cổ phiếu hiện tại (hoặc giá cập nhật lần gần nhất).",
  },
  {
    key: "buyPrice",
    label: "Giá mua tối đa",
    render: (r) => num(r.buyPrice),
    tip: "Giá tối đa nên mua để đạt đúng mức Yield tối thiểu đã đặt trong bộ lọc, dựa trên Yield TB.",
  },
  {
    key: "payout",
    label: "Chi trả/LN",
    render: (r) => pct(r.payout),
    tip: "Tỷ lệ tổng cổ tức tiền mặt đã chi / tổng lợi nhuận sau thuế trong N năm. Trên 100% nghĩa là trả vượt lợi nhuận làm ra.",
  },
  {
    key: "roe",
    label: "ROE TB",
    render: (r) => pct(r.roe),
    tip: "Trung bình ROE (lợi nhuận sau thuế / vốn chủ sở hữu) các năm có số liệu trong N năm.",
  },
  {
    key: "debt",
    label: "Nợ vay/VCSH",
    render: (r) => num(r.debt, 2),
    tip: "Tổng nợ vay (ngắn + dài hạn) / vốn chủ sở hữu, tại thời điểm gần nhất. Bỏ qua với nhóm Tài chính (Ngân hàng, Bảo hiểm, Dịch vụ tài chính).",
  },
  {
    key: "fcfCover",
    label: "Dòng tiền/cổ tức",
    render: (r) => num(r.fcfCover, 1),
    tip: "Dòng tiền tự do ước tính (CFO + Capex + lợi nhuận) / cổ tức đã chi trong N năm. Dưới 1 nghĩa là dòng tiền tự do không đủ trả cổ tức.",
  },
  {
    key: "value",
    label: "GTGD (tỷ/ngày)",
    render: (r) => num(r.value, 1),
    tip: "Giá trị giao dịch bình quân mỗi ngày, đơn vị tỷ đồng. Thấp = thanh khoản kém, khó mua/bán số lượng lớn.",
  },
  { key: "floor", label: "Sàn", render: (r) => r.floor, tip: "Sàn niêm yết: HOSE, HNX hoặc UPCOM." },
  {
    key: "industry",
    label: "Ngành",
    render: (r) => r.industry,
    tip: "Ngành nghề kinh doanh chính theo phân loại của VNDirect.",
  },
];

function exportCsv(rows: ScreenedStock[]) {
  const head = ["Mã", "Tên", "Nhóm", "Yield %", "Giá", "Chi trả %", "ROE %", "Nợ/VCSH", "Sàn", "Ngành", "Cảnh báo"];
  const p = (x: number | null) => (x === null ? "" : (x * 100).toFixed(1));
  const body = rows.map((r) => [
    r.code,
    r.name,
    r.tier,
    p(r.yield),
    r.price,
    p(r.payout),
    p(r.roe),
    r.debt?.toFixed(2) ?? "",
    r.floor,
    r.industry,
    r.warn.join("; "),
  ]);
  const csv = [head, ...body].map((line) => line.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = "co-tuc.csv";
  a.click();
  URL.revokeObjectURL(a.href);
}

type LivePrices = { date: string; fetchedAt: number; prices: Record<string, number> };
type Status = "idle" | "loading" | "cooldown" | "error";
type SortState = [string, 1 | -1];

export default function Screener({ data, notes }: { data: ScreenerData; notes: Notes }) {
  const [draft, setDraft] = useState<Filters>(DEFAULTS);
  const [applied, setApplied] = useState<Filters | null>(null);
  const [sort, setSort] = useState<SortState>(["yield", -1]);
  const [open, setOpen] = useState<string | null>(null);
  const [live, setLive] = useState<LivePrices | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState("");

  async function refresh() {
    setStatus("loading");
    try {
      const res = await fetch("/api/prices");
      if (!res.ok) throw new Error(String(res.status));
      setLive(await res.json());
      setStatus("cooldown");
      setTimeout(() => setStatus("idle"), 60_000);
    } catch {
      setStatus("error");
    }
  }
  const stocks = live ? data.stocks.map((s) => ({ ...s, price: live.prices[s.code] ?? s.price })) : data.stocks;

  const set = (key: keyof Filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const t = e.target;
    const value =
      t instanceof HTMLInputElement && t.type === "checkbox"
        ? t.checked
        : t instanceof HTMLInputElement && t.type === "number"
          ? t.value === ""
            ? ""
            : Number(t.value)
          : t.value;
    setDraft({ ...draft, [key]: value });
  };
  const industries = [...new Set(data.stocks.map((s) => s.industry))].sort((a, b) => a.localeCompare(b, "vi"));
  const maxYears = data.divYears.length;

  const [key, dir] = sort;
  const q = search.trim().toLowerCase();
  const allRows: ScreenedStock[] = applied
    ? screen(stocks, applied)
        .map((r) => ({ ...r, note: notes.stocks[r.code] }))
        .filter((r) => !q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q))
        .sort((a, b) => {
          const x = key === "warn" ? a.warn.length : (a as Record<string, unknown>)[key];
          const y = key === "warn" ? b.warn.length : (b as Record<string, unknown>)[key];
          if (x === null || x === undefined) return 1;
          if (y === null || y === undefined) return -1;
          return (typeof x === "string" && typeof y === "string" ? x.localeCompare(y, "vi") : (x as number) - (y as number)) * dir;
        })
    : [];
  const pageCount = Math.max(1, Math.ceil(allRows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const rows = allRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  function applyFilters() {
    setApplied(draft);
    setOpen(null);
    setPage(1);
  }
  function changePageSize(n: number) {
    setPageSize(n);
    setPage(1);
  }

  return (
    <main>
      <div className="title-row">
        <h1>my-stock</h1>
        <GuideDialog label="Giải thích tiêu chí" title="Tiêu chí đánh giá cổ phiếu cổ tức">
          <p>
            Công cụ này lọc theo <b>cổ tức tiền mặt</b> ổn định nhiều năm, không phải điểm số toàn diện về doanh nghiệp. Một mã không lọt danh sách
            (ví dụ do GTGD thấp, hoặc Yield TB dưới ngưỡng bạn đặt) không có nghĩa là mã xấu — chỉ là không khớp các ngưỡng đang chọn. Hãy hạ bớt
            ngưỡng filter hoặc dùng ô Tìm kiếm để xem trực tiếp một mã cụ thể.
          </p>
          <h3>Các tiêu chí đang dùng</h3>
          <ul>
            <li><b>Yield TB:</b> trung bình cộng cổ tức tiền mặt/cp trong N năm ÷ giá hiện tại. Ổn định hơn, nhưng có thể che năm gần nhất tốt/xấu bất thường.</li>
            <li><b>Yield năm gần nhất:</b> chỉ cổ tức năm gần nhất ÷ giá hiện tại — bổ sung góc nhìn thời điểm hiện tại, dễ bị 1 năm đột biến làm lệch.</li>
            <li><b>Chi trả/LN:</b> tỷ lệ cổ tức tiền mặt đã chi so với lợi nhuận sau thuế. Trên 100% là trả vượt khả năng.</li>
            <li><b>ROE TB:</b> hiệu quả sinh lời trên vốn chủ sở hữu, trung bình N năm.</li>
            <li><b>Nợ vay/VCSH:</b> đòn bẩy tài chính, bỏ qua với nhóm Tài chính (Ngân hàng, Bảo hiểm, Dịch vụ tài chính) vì đặc thù ngành.</li>
            <li><b>Dòng tiền/cổ tức:</b> dòng tiền tự do ước tính có đủ trả cổ tức đã chi hay không.</li>
            <li><b>GTGD (tỷ/ngày):</b> thanh khoản — giá trị giao dịch bình quân mỗi ngày.</li>
          </ul>
          <h3>Vì sao mentor gợi ý một mã mà không thấy ở đây?</h3>
          <p>
            Thường do mã đó không đạt một trong các ngưỡng mặc định (hay gặp nhất: Yield TB &lt; 10%/năm, hoặc GTGD &lt; 0,5 tỷ/ngày — tức thanh
            khoản thấp). Hạ các ngưỡng tương ứng trong form lọc, hoặc gõ mã vào ô Tìm kiếm sau khi bấm Tìm với bộ lọc rộng hơn, để kiểm tra số liệu
            thực tế của mã đó.
          </p>
          <p className="sub">Đây là công cụ tham khảo, không phải khuyến nghị đầu tư. Luôn đối chiếu báo cáo tài chính gốc trước khi quyết định.</p>
        </GuideDialog>
      </div>
      <p className="sub">
        Lọc cổ phiếu giữ lâu ăn cổ tức tiền mặt · {data.stocks.length} mã · giá ngày {live?.date ?? data.priceDate} · cổ tức{" "}
        {data.divYears[0]}–{data.divYears.at(-1)} · BCTC đến năm {data.fsYears.at(-1)}
      </p>

      <div className="refresh">
        <button type="button" onClick={refresh} disabled={status === "loading" || status === "cooldown"}>
          {status === "loading" ? "Đang lấy giá…" : "Cập nhật giá"}
        </button>
        <span className="sub" role="status">
          {status === "error"
            ? "Không lấy được giá, thử lại sau. Đang dùng giá cũ."
            : live
              ? `Giá lấy lúc ${new Date(live.fetchedAt).toLocaleTimeString("vi-VN")}. Bấm lại được sau 1 phút.`
              : ""}
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          applyFilters();
        }}>
        <NumberField
          label="Số năm theo dõi"
          tip={`Số năm cổ tức/BCTC gần nhất dùng để tính các chỉ số (tối đa ${maxYears} năm có dữ liệu).`}
          min="1"
          value={draft.years}
          onChange={set("years")}
        />
        <NumberField
          label="Yield tối thiểu (%)"
          tip="Loại các mã có Yield TB dưới mức này."
          step={0.5}
          value={draft.minYield}
          onChange={set("minYield")}
        />
        <NumberField
          label="Chi trả/LN tối đa (%)"
          tip="Loại các mã trả cổ tức vượt quá % lợi nhuận này (phòng trả vượt khả năng)."
          step={5}
          value={draft.maxPayout}
          onChange={set("maxPayout")}
        />
        <NumberField label="ROE tối thiểu (%)" tip="Loại các mã có ROE trung bình dưới mức này." value={draft.minRoe} onChange={set("minRoe")} />
        <NumberField
          label="Nợ vay/VCSH tối đa"
          tip="Loại các mã có tỷ lệ Nợ vay/Vốn chủ sở hữu cao hơn mức này. Không áp dụng cho nhóm Tài chính."
          step={0.1}
          value={draft.maxDebt}
          onChange={set("maxDebt")}
        />
        <NumberField
          label="GTGD tối thiểu (tỷ/ngày)"
          tip="Loại các mã có giá trị giao dịch bình quân/ngày thấp hơn mức này (thanh khoản kém)."
          step={0.1}
          value={draft.minValue}
          onChange={set("minValue")}
        />
        <SelectField label="Sàn" tip="Lọc theo sàn niêm yết." value={draft.floor} onChange={set("floor")}>
          <option value="">Tất cả</option>
          <option>HOSE</option>
          <option>HNX</option>
          <option>UPCOM</option>
        </SelectField>
        <SelectField label="Ngành" tip="Lọc theo ngành nghề kinh doanh chính." value={draft.industry} onChange={set("industry")}>
          <option value="">Tất cả</option>
          {industries.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </SelectField>
        <label className="check">
          <input type="checkbox" checked={draft.needFcf} onChange={set("needFcf")} />
          Dòng tiền đủ trả cổ tức
          <InfoTip text="Chỉ giữ các mã có dòng tiền tự do ước tính ≥ cổ tức đã chi trong N năm." />
        </label>
        <button type="submit">Tìm</button>
      </form>

      {applied && (
        <>
          <div className="bar">
            <SearchField
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            <span>{allRows.length} mã đạt</span>
            {allRows.length > 0 && <button onClick={() => exportCsv(allRows)}>Xuất CSV</button>}
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {COLUMNS.map(({ key: k, label, tip }) => (
                    <th key={k} onClick={() => setSort([k, k === key ? ((-dir) as 1 | -1) : -1])}>
                      {label}
                      {k === key ? (dir < 0 ? " ▼" : " ▲") : ""}
                      <InfoTip text={tip} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Fragment key={r.code}>
                    <tr onClick={() => setOpen(open === r.code ? null : r.code)} className={open === r.code ? "on" : ""}>
                      {COLUMNS.map(({ key: k, render }) => (
                        <td key={k} className={k}>
                          {render(r)}
                        </td>
                      ))}
                    </tr>
                    {open === r.code && (
                      <tr className="detail">
                        <td colSpan={COLUMNS.length}>
                          <div>
                            <h2>
                              {r.code} · {r.name}
                            </h2>
                            <p>
                              <b>Cổ tức tiền mặt/cp (đã điều chỉnh cổ tức cổ phiếu):</b>{" "}
                              {data.divYears.map((y, i) => `${y}: ${num(r.dpsAll[i])}đ`).join(" · ")}
                            </p>
                            <p>
                              <b>Lợi nhuận sau thuế (tỷ):</b>{" "}
                              {data.fsYears.map((y, i) => `${y}: ${num(r.fin.profit?.[i] ?? null)}`).join(" · ")}
                            </p>
                            <h3>Phân tích của Claude</h3>
                            {r.note ? (
                              <>
                                <p>{r.note}</p>
                                <small>Viết ngày {notes.date}, chỉ dựa trên số liệu, chưa đọc thuyết minh BCTC hay tin tức.</small>
                              </>
                            ) : (
                              <p>Chưa có. Nhờ Claude Code viết thêm cho mã này.</p>
                            )}
                            <h3>Báo cáo tài chính</h3>
                            <Financials key={r.code} code={r.code} />
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={safePage} pageCount={pageCount} pageSize={pageSize} total={allRows.length} onPage={setPage} onPageSize={changePageSize} />
        </>
      )}
      <footer>
        Công cụ lọc để tham khảo, không phải khuyến nghị đầu tư. Cổ tức quá khứ không bảo đảm tương lai. Yield chưa trừ thuế 5%. Nguồn: VNDirect. Kiểm
        tra báo cáo gốc trước khi mua.
      </footer>
    </main>
  );
}
