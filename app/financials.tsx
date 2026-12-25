"use client";
import { useEffect, useState } from "react";

type Tab = "balance" | "income" | "cash";
type Item = { id: string; name: string; level: number; values: (number | null)[] };
type Report = { periods: string[]; statements: Record<Tab, Item[]> };
const TABS: [Tab, string][] = [["balance", "Cân đối kế toán"], ["income", "Kết quả kinh doanh"], ["cash", "Lưu chuyển tiền tệ"]];
const PER_SHARE = /trên (mỗi )?cổ phiếu/i;

const label = (date: string, type: string) => (type === "ANNUAL" ? `Năm ${date.slice(0, 4)}` : `Q${Math.ceil(Number(date.slice(5, 7)) / 3)}/${date.slice(0, 4)}`);

/** Rows below level 1 stay hidden until their parent is expanded. */
function visibleRows(items: Item[], toggled: Set<string>) {
  const rows: (Item & { parent: boolean; open: boolean })[] = [];
  let hiddenBelow: number | null = null;
  items.forEach((item, i) => {
    if (hiddenBelow !== null && item.level > hiddenBelow) return;
    hiddenBelow = null;
    const parent = items[i + 1]?.level > item.level;
    const open = parent && (item.level < 2) !== toggled.has(item.id);
    if (parent && !open) hiddenBelow = item.level;
    rows.push({ ...item, parent, open });
  });
  return rows;
}

export default function Financials({ code }: { code: string }) {
  const [type, setType] = useState("ANNUAL");
  const [tab, setTab] = useState<Tab>("balance");
  const [count, setCount] = useState(5);
  const [unit, setUnit] = useState(1e9);
  const [toggled, setToggled] = useState(new Set<string>());
  const [state, setState] = useState<{ data?: Report; error?: boolean }>({});

  useEffect(() => {
    let stale = false;
    setState({});
    fetch(`/api/financials?code=${code}&type=${type}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data) => !stale && setState({ data }))
      .catch(() => !stale && setState({ error: true }));
    return () => { stale = true; };
  }, [code, type]);

  const toggle = (id: string) => {
    const next = new Set(toggled);
    next.has(id) ? next.delete(id) : next.add(id);
    setToggled(next);
  };
  const format = (value: number | null, name: string) => {
    if (value === null) return "";
    if (value === 0) return "-";
    return (Math.round(PER_SHARE.test(name) ? value : value / unit) || 0).toLocaleString("vi-VN", { maximumFractionDigits: 0 });
  };
  const periods = state.data?.periods.slice(0, count) ?? [];

  return (
    <section className="report">
      <div className="tabs">
        {TABS.map(([key, text]) => <button type="button" key={key} className={key === tab ? "active" : ""} onClick={() => setTab(key)}>{text}</button>)}
      </div>
      <div className="options">
        <label>Kỳ báo cáo<select value={type} onChange={(e) => setType(e.target.value)}><option value="ANNUAL">Cả năm</option><option value="QUARTER">Theo quý</option></select></label>
        <label>Số kỳ<select value={count} onChange={(e) => setCount(Number(e.target.value))}>{[5, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <label>Đơn vị (VND)<select value={unit} onChange={(e) => setUnit(Number(e.target.value))}><option value={1e9}>Tỷ đồng</option><option value={1e6}>Triệu đồng</option></select></label>
      </div>
      {state.error && <p role="alert">Không lấy được báo cáo, đóng mã rồi mở lại để thử.</p>}
      {!state.error && !state.data && <p role="status">Đang tải báo cáo…</p>}
      {state.data && periods.length === 0 && <p>Không có dữ liệu cho kỳ này.</p>}
      {periods.length > 0 && (
        <div className="report-scroll">
          <table>
            <thead><tr><th />{periods.map((p) => <th key={p}>{label(p, type)}</th>)}</tr></thead>
            <tbody>
              {visibleRows(state.data.statements[tab], toggled).map((row) => (
                <tr key={row.id} className={row.level < (tab === "cash" ? 1 : 2) ? "main" : ""}>
                  <td style={{ paddingLeft: 8 + Math.max(row.level - 1, 0) * 18 }}>
                    {row.parent && row.level > 0
                      ? <button type="button" className="toggle" aria-expanded={row.open} onClick={() => toggle(row.id)}>{row.open ? "−" : "+"}</button>
                      : <span className="toggle" />}
                    {row.name}
                  </td>
                  {periods.map((p, i) => <td key={p}>{format(row.values[i], row.name)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
