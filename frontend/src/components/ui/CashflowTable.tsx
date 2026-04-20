import { YearlyRow } from "@/lib/api";

const cols: { key: keyof YearlyRow; label: string; highlight?: boolean }[] = [
  { key: "year",                 label: "YR"           },
  { key: "inplace_gri",          label: "In-Place GRI" },
  { key: "vacant_gri",           label: "Vacant GRI"   },
  { key: "vacancy_loss",         label: "Vac. Loss"    },
  { key: "gri",                  label: "GRI"          },
  { key: "opex",                 label: "OpEx"         },
  { key: "noi",                  label: "NOI",         highlight: true },
  { key: "debt_service",         label: "Debt Svc"     },
  { key: "cash_flow",            label: "Cash Flow",   highlight: true },
  { key: "cumulative_cash_flow", label: "Cum. CF"      },
];

const fmt = (key: keyof YearlyRow, v: number) =>
  key === "year"
    ? v.toString()
    : v.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

export default function CashflowTable({ rows }: { rows: YearlyRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs border-collapse" style={{ borderSpacing: 0 }}>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.key}
                className="px-3 py-2.5 text-right first:text-left whitespace-nowrap font-semibold"
                style={{
                  background: "var(--bg-surface)",
                  color: c.highlight ? "var(--gold)" : "var(--text-label)",
                  borderBottom: "1px solid var(--border-mid)",
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  fontSize: "10px",
                }}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.year}
              className="group transition-colors"
              style={{ background: i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.015)" }}>
              {cols.map((c) => {
                const val = row[c.key] as number;
                const isNeg     = c.key !== "year" && c.key !== "vacancy_loss" && val < 0;
                const isVacLoss = c.key === "vacancy_loss" && val > 0;
                const isHighlight = c.highlight;
                return (
                  <td key={c.key}
                    className="px-3 py-2 text-right first:text-left tabular-nums"
                    style={{
                      color: isNeg       ? "var(--red)"
                           : isVacLoss   ? "var(--amber)"
                           : isHighlight ? "var(--text-primary)"
                           : "var(--text-label)",
                      fontWeight: isHighlight ? 600 : 400,
                      borderBottom: "1px solid var(--border-dim)",
                    }}>
                    {fmt(c.key, val)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
