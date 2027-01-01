"""Offline K-Tech-inspired inventory reconciliation simulator. Synthetic records only."""
from __future__ import annotations

import csv
import tkinter as tk
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from pathlib import Path
from tkinter import filedialog, messagebox, ttk


@dataclass
class Item:
    code: str
    chinese: str
    english: str
    system_qty: Decimal
    invoice_qty: Decimal
    remaining_qty: Decimal
    system_weight: Decimal
    invoice_weight: Decimal
    remaining_weight: Decimal
    count: Decimal | None = None
    count_weight: Decimal | None = None
    verified: bool = False


def sample_items() -> list[Item]:
    """Invented demo products and quantities; not company records."""
    data = [
        ("10001", "示例牛肉", "DEMO BEEF", "100", "12", "88", "950", "115", "835"),
        ("10002", "示例鸡肉", "DEMO CHICKEN", "75", "10", "65", "600", "80", "520"),
        ("10003", "示例鱼片", "DEMO FISH FILLET", "44", "4", "40", "330", "30", "300"),
        ("10004", "示例面条", "DEMO NOODLES", "210", "25", "185", "480", "55", "425"),
        ("10005", "示例饺子", "DEMO DUMPLINGS", "60", "3", "57", "270", "15", "255"),
        ("10006", "示例海带", "DEMO SEAWEED", "120", "20", "100", "180", "30", "150"),
        ("10007", "示例调味料", "DEMO SEASONING", "80", "8", "72", "400", "40", "360"),
        ("10008", "示例羊肉", "DEMO LAMB", "35", "5", "30", "350", "50", "300"),
    ]
    return [Item(c, zh, en, *(Decimal(n) for n in nums)) for c, zh, en, *nums in data]


def parse_optional_nonnegative(value: str) -> Decimal | None:
    value = value.strip()
    if not value:
        return None
    try:
        result = Decimal(value)
    except InvalidOperation as exc:
        raise ValueError("Enter a valid numeric value.") from exc
    if not result.is_finite() or result < 0:
        raise ValueError("Values must be finite and nonnegative.")
    return result


def adjustment(item: Item) -> tuple[Decimal | None, Decimal | None]:
    return (
        None if item.count is None else item.count - item.remaining_qty,
        None if item.count_weight is None else item.count_weight - item.remaining_weight,
    )


class Simulator(tk.Tk):
    def __init__(self) -> None:
        super().__init__()
        self.title("Inventory Reconciliation Simulator · 存貨盤點")
        self.geometry("1120x640")
        self.minsize(940, 560)
        self.items = sample_items()
        self.lookup = {item.code: item for item in self.items}
        self.selected_code: str | None = None
        self.query = tk.StringVar()
        self.count_var = tk.StringVar()
        self.weight_var = tk.StringVar()
        self.verified_var = tk.BooleanVar()
        self.status_var = tk.StringVar(value="Offline simulator · synthetic data only · no database connection")
        self.make_ui()
        self.refresh()

    def make_ui(self) -> None:
        outer = ttk.Frame(self, padding=14)
        outer.pack(fill="both", expand=True)
        ttk.Label(outer, text="存貨盤點  |  Inventory Reconciliation", font=("Segoe UI", 17, "bold")).pack(anchor="w")
        ttk.Label(outer, text="SIMULATION ONLY — Not connected to K-Tech or any real accounting system", foreground="#b45309").pack(anchor="w", pady=(2, 10))
        toolbar = ttk.Frame(outer)
        toolbar.pack(fill="x", pady=(0, 8))
        ttk.Label(toolbar, text="Find code / product:").pack(side="left")
        search = ttk.Entry(toolbar, textvariable=self.query, width=38)
        search.pack(side="left", padx=(8, 12))
        self.query.trace_add("write", lambda *_: self.refresh())
        ttk.Button(toolbar, text="Clear search", command=lambda: self.query.set("")).pack(side="left")
        ttk.Button(toolbar, text="Preview adjustments", command=self.preview).pack(side="right")
        ttk.Button(toolbar, text="Export verified CSV", command=self.export_csv).pack(side="right", padx=8)

        frame = ttk.Frame(outer)
        frame.pack(fill="both", expand=True)
        cols = ("code", "name", "system_qty", "invoice_qty", "remaining_qty", "count", "count_delta", "remaining_weight", "count_weight", "weight_delta", "ok")
        self.tree = ttk.Treeview(frame, columns=cols, show="headings", selectmode="browse")
        settings = [
            ("code", "貨碼 · Code", 90), ("name", "名稱 · Product", 190),
            ("system_qty", "System qty", 85), ("invoice_qty", "Invoice qty", 85),
            ("remaining_qty", "Remaining qty", 105), ("count", "Physical count", 105),
            ("count_delta", "Qty Δ", 68), ("remaining_weight", "Remaining weight", 105),
            ("count_weight", "Count weight", 100), ("weight_delta", "Weight Δ", 78),
            ("ok", "OK", 45)
        ]
        for col, name, size in settings:
            self.tree.heading(col, text=name)
            self.tree.column(col, width=size, minwidth=50 if col != "ok" else 30, anchor="w" if col == "name" else "center")
        self.tree.pack(side="left", fill="both", expand=True)
        bar = ttk.Scrollbar(frame, orient="vertical", command=self.tree.yview)
        bar.pack(side="right", fill="y")
        self.tree.configure(yscrollcommand=bar.set)
        self.tree.bind("<<TreeviewSelect>>", self.selection_changed)

        editor = ttk.LabelFrame(outer, text="Selected item · Physical count entry (demo)", padding=10)
        editor.pack(fill="x", pady=(12, 7))
        ttk.Label(editor, text="Physical quantity:").grid(row=0, column=0, sticky="w")
        ttk.Entry(editor, textvariable=self.count_var, width=15).grid(row=0, column=1, padx=8)
        ttk.Label(editor, text="Physical weight:").grid(row=0, column=2, sticky="w", padx=(16, 0))
        ttk.Entry(editor, textvariable=self.weight_var, width=15).grid(row=0, column=3, padx=8)
        ttk.Checkbutton(editor, text="OK · Verified", variable=self.verified_var).grid(row=0, column=4, padx=15)
        ttk.Button(editor, text="Apply to simulator", command=self.apply).grid(row=0, column=5, padx=8)
        ttk.Button(editor, text="Clear entry", command=self.clear_entry).grid(row=0, column=6)
        ttk.Label(outer, textvariable=self.status_var).pack(anchor="w")

    @staticmethod
    def display(value: Decimal | None) -> str:
        return "" if value is None else str(value)

    def refresh(self) -> None:
        prev = self.selected_code
        self.tree.delete(*self.tree.get_children())
        query = self.query.get().strip().casefold()
        for item in self.items:
            if query and query not in f"{item.code} {item.chinese} {item.english}".casefold():
                continue
            dq, dw = adjustment(item)
            self.tree.insert("", "end", iid=item.code, values=(
                item.code, f"{item.chinese} / {item.english}", item.system_qty,
                item.invoice_qty, item.remaining_qty, self.display(item.count),
                self.display(dq), item.remaining_weight, self.display(item.count_weight),
                self.display(dw), "✓" if item.verified else ""
            ))
        children = self.tree.get_children()
        if prev in children:
            self.tree.selection_set(prev)
            self.tree.focus(prev)
        elif children:
            self.tree.selection_set(children[0])
            self.tree.focus(children[0])
        else:
            self.selected_code = None
            self.count_var.set("")
            self.weight_var.set("")
            self.verified_var.set(False)

    def selection_changed(self, _event=None) -> None:
        selected = self.tree.selection()
        if not selected:
            return
        code = selected[0]
        self.selected_code = code
        item = self.lookup[code]
        self.count_var.set(self.display(item.count))
        self.weight_var.set(self.display(item.count_weight))
        self.verified_var.set(item.verified)
        self.status_var.set(f"Selected {code}: {item.chinese} / {item.english}")

    def apply(self) -> None:
        if not self.selected_code:
            messagebox.showwarning("Select item", "Select a product first.")
            return
        try:
            count = parse_optional_nonnegative(self.count_var.get())
            weight = parse_optional_nonnegative(self.weight_var.get())
        except ValueError as exc:
            messagebox.showerror("Invalid entry", str(exc))
            return
        if self.verified_var.get() and count is None and weight is None:
            messagebox.showwarning("Missing values", "Enter a quantity or weight before verifying.")
            return
        item = self.lookup[self.selected_code]
        item.count, item.count_weight, item.verified = count, weight, self.verified_var.get()
        self.refresh()
        self.status_var.set(f"Updated {item.code} in simulator memory only.")

    def clear_entry(self) -> None:
        self.count_var.set("")
        self.weight_var.set("")
        self.verified_var.set(False)
        self.apply()

    def verified_items(self) -> list[Item]:
        return [x for x in self.items if x.verified and (x.count is not None or x.count_weight is not None)]

    def preview(self) -> None:
        rows = self.verified_items()
        if not rows:
            messagebox.showinfo("Simulated posting preview", "No verified entries yet. Nothing to post.")
            return
        win = tk.Toplevel(self)
        win.title("Simulated adjustment preview — never posts")
        win.geometry("680x340")
        ttk.Label(win, text="PREVIEW ONLY — No live posting or database changes", foreground="#b45309").pack(pady=10)
        text = tk.Text(win, wrap="none", font=("Consolas", 11))
        text.pack(fill="both", expand=True, padx=10, pady=8)
        for item in rows:
            dq, dw = adjustment(item)
            text.insert("end", f"{item.code} {item.english}: Quantity Δ={self.display(dq) or 'N/A'}; Weight Δ={self.display(dw) or 'N/A'}\n")
        text.configure(state="disabled")

    def export_csv(self) -> None:
        rows = self.verified_items()
        if not rows:
            messagebox.showinfo("Nothing to export", "Verify at least one record first.")
            return
        target = filedialog.asksaveasfilename(
            title="Export synthetic sample adjustment report", defaultextension=".csv",
            filetypes=[("CSV files", "*.csv")], initialfile="simulation-adjustments.csv"
        )
        if not target:
            return
        path = Path(target)
        try:
            with path.open("w", encoding="utf-8-sig", newline="") as handle:
                writer = csv.writer(handle)
                writer.writerow(["SIMULATION ONLY", "Product code", "Chinese name", "English name", "Remaining qty", "Physical qty", "Qty delta", "Remaining weight", "Physical weight", "Weight delta"])
                for item in rows:
                    dq, dw = adjustment(item)
                    writer.writerow(["DEMO", item.code, item.chinese, item.english, item.remaining_qty,
                                     self.display(item.count), self.display(dq), item.remaining_weight,
                                     self.display(item.count_weight), self.display(dw)])
        except OSError as exc:
            messagebox.showerror("Export failed", str(exc))
            return
        self.status_var.set(f"Exported simulated report to {path}")


if __name__ == "__main__":
    Simulator().mainloop()
