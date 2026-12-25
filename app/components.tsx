"use client";
import { useRef, type ReactNode } from "react";

/** Small "i" icon that shows `text` in a tooltip on hover/focus. */
export function InfoTip({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <span className="tip" tabIndex={0}>
      i
      <span className="tip-bubble" role="tooltip">{text}</span>
    </span>
  );
}

/** Label + control + optional info tip, shared layout for every filter field. */
export function Field({ label, tip, children }: { label: string; tip?: string; children: ReactNode }) {
  return (
    <label>
      <span className="field-label">{label}<InfoTip text={tip} /></span>
      {children}
    </label>
  );
}

export function NumberField({
  label,
  tip,
  value,
  onChange,
  min = "0",
  step = 1,
  placeholder = "không giới hạn",
}: {
  label: string;
  tip?: string;
  value: number | "";
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  min?: string;
  step?: number;
  placeholder?: string;
}) {
  return (
    <Field label={label} tip={tip}>
      <input type="number" min={min} step={step} value={value} onChange={onChange} placeholder={placeholder} />
    </Field>
  );
}

export function SelectField({
  label,
  tip,
  value,
  onChange,
  children,
}: {
  label: string;
  tip?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  children: ReactNode;
}) {
  return (
    <Field label={label} tip={tip}>
      <select value={value} onChange={onChange}>{children}</select>
    </Field>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder = "Tìm theo mã hoặc tên công ty…",
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
}) {
  return (
    <label className="search">
      <span className="field-label">Tìm kiếm</span>
      <input type="search" value={value} onChange={onChange} placeholder={placeholder} />
    </label>
  );
}

/** Button that opens a native <dialog> modal, e.g. a guide explaining the screening criteria. */
export function GuideDialog({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="guide-btn" onClick={() => ref.current?.showModal()} title={label}>
        📖 {label}
      </button>
      <dialog ref={ref} className="guide-dialog" onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
        <div className="guide-dialog-content">
          <div className="guide-dialog-head">
            <h2>{title}</h2>
            <button type="button" onClick={() => ref.current?.close()} aria-label="Đóng">✕</button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}

export function Pagination({
  page,
  pageCount,
  pageSize,
  total,
  onPage,
  onPageSize,
}: {
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) {
  if (total === 0) return null;
  return (
    <div className="pagination">
      <span className="sub">
        {Math.min((page - 1) * pageSize + 1, total)}–{Math.min(page * pageSize, total)} / {total} mã
      </span>
      <div className="pagination-controls">
        <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1}>‹ Trước</button>
        <span className="sub">Trang {page}/{pageCount}</span>
        <button type="button" onClick={() => onPage(page + 1)} disabled={page >= pageCount}>Sau ›</button>
        <select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))}>
          {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}/trang</option>)}
        </select>
      </div>
    </div>
  );
}
