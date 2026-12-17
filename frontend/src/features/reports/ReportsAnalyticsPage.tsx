import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { categoriesApi, reportsApi } from "../../services/endpoints";
import { useToast } from "../../app/providers/ToastProvider";
import {
  Button,
  Card,
  ErrorState,
  Input,
  LoadingSkeleton,
  Select,
} from "../../components/ui/DesignSystem";
import {
  CategoryBarChart,
  OfficialWorkloadChart,
  StatusPieChart,
  TrendsChart,
} from "../../components/charts/DashboardCharts";
import type {
  CategoryDistributionItem,
  OfficialWorkloadItem,
  TrendPoint,
} from "../../types";
import { extractApiErrorMessage } from "../../utils/format";

interface PetitionReportData {
  total_received: number;
  pending_count: number;
  resolved_count: number;
  rejected_count: number;
  overdue_count: number;
  reassignment_count: number;
  petitions_with_reassignments: number;
  by_category: CategoryDistributionItem[];
  by_status: { status: string; count: number }[];
  monthly_trends: TrendPoint[];
}

interface ProcessingReportData {
  overall_average_pending_days: number;
  overall_average_resolution_days: number;
  by_category: {
    category_name: string;
    total_cases: number;
    resolved_cases: number;
    average_pending_days: number;
    average_resolution_days: number;
    overdue_cases: number;
  }[];
}

export function ReportsAnalyticsPage() {
  const { showToast } = useToast();
  const [categoryId, setCategoryId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const categoriesQ = useQuery({
    queryKey: ["categories"],
    queryFn: () => categoriesApi.list(false),
  });

  const filterParams = {
    category_id: categoryId || undefined,
    date_from: dateFrom ? `${dateFrom}T00:00:00Z` : undefined,
    date_to: dateTo ? `${dateTo}T23:59:59Z` : undefined,
  };

  const reportQ = useQuery<PetitionReportData>({
    queryKey: ["reports", "petitions", filterParams],
    queryFn: () => reportsApi.petitions(filterParams),
  });

  const workloadQ = useQuery<{ officials: OfficialWorkloadItem[] }>({
    queryKey: ["reports", "workload"],
    queryFn: reportsApi.workload,
  });

  const processingQ = useQuery<ProcessingReportData>({
    queryKey: ["reports", "processing", filterParams],
    queryFn: () => reportsApi.processingTime(filterParams),
  });

  const handleExport = async () => {
    try {
      const blob = await reportsApi.exportCsv(filterParams);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "janaseva-analytics-report.csv";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Report CSV downloaded", "success");
    } catch (err) {
      showToast("Export failed", "error", extractApiErrorMessage(err));
    }
  };

  if (reportQ.isLoading || processingQ.isLoading) return <LoadingSkeleton rows={6} />;
  if (reportQ.isError || !reportQ.data) {
    return (
      <ErrorState
        message={extractApiErrorMessage(reportQ.error)}
        onRetry={() => reportQ.refetch()}
      />
    );
  }

  const r = reportQ.data;
  const pt = processingQ.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#172033]">Administrative Reports &amp; Analytics</h1>
          <p className="text-xs text-[#64748B]">
            Backend-aggregated statistics filtered by date range and category.
          </p>
        </div>
        <Button size="sm" onClick={handleExport}>
          <Download className="h-4 w-4" /> Export CSV Report
        </Button>
      </div>

      {/* Filter Bar */}
      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">All Categories</option>
            {(categoriesQ.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          <Button
            variant="outline"
            onClick={() => {
              setCategoryId("");
              setDateFrom("");
              setDateTo("");
            }}
          >
            Reset Filters
          </Button>
        </div>
      </Card>

      {/* Key Metric Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Total Received</p>
          <p className="mt-1 text-2xl font-bold text-[#172033]">{r.total_received}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Open / Pending</p>
          <p className="mt-1 text-2xl font-bold text-[#2563EB]">{r.pending_count}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Resolved</p>
          <p className="mt-1 text-2xl font-bold text-[#16A34A]">{r.resolved_count}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Overdue</p>
          <p className="mt-1 text-2xl font-bold text-[#DC2626]">{r.overdue_count}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Avg. Pending Duration</p>
          <p className="mt-1 text-2xl font-bold text-[#142B4A]">
            {pt?.overall_average_pending_days ?? 0}d
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-[#64748B]">Reassignments</p>
          <p className="mt-1 text-2xl font-bold text-[#0D9488]">{r.reassignment_count}</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Monthly Petition Trends">
          <TrendsChart data={r.monthly_trends} />
        </Card>
        <Card title="Status Distribution">
          <StatusPieChart
            data={r.by_status.map((s) => ({ name: s.status, value: s.count }))}
          />
        </Card>
        <Card title="Category Performance">
          <CategoryBarChart data={r.by_category} />
        </Card>
        <Card title="Official Workload">
          <OfficialWorkloadChart data={workloadQ.data?.officials ?? []} />
        </Card>
      </div>

      {/* Processing Time Table */}
      <Card title="Processing Duration by Category">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[#64748B]">
              <tr>
                <th className="py-2.5 pr-3 font-semibold">Category</th>
                <th className="py-2.5 pr-3 font-semibold">Total Cases</th>
                <th className="py-2.5 pr-3 font-semibold">Resolved Cases</th>
                <th className="py-2.5 pr-3 font-semibold">Avg. Pending Days</th>
                <th className="py-2.5 pr-3 font-semibold">Avg. Resolution Days</th>
                <th className="py-2.5 font-semibold">Overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(pt?.by_category ?? []).map((row) => (
                <tr key={row.category_name}>
                  <td className="py-2.5 pr-3 font-semibold text-[#172033]">{row.category_name}</td>
                  <td className="py-2.5 pr-3">{row.total_cases}</td>
                  <td className="py-2.5 pr-3 text-[#16A34A]">{row.resolved_cases}</td>
                  <td className="py-2.5 pr-3">{row.average_pending_days}d</td>
                  <td className="py-2.5 pr-3">{row.average_resolution_days}d</td>
                  <td className={`py-2.5 font-semibold ${row.overdue_cases > 0 ? "text-[#DC2626]" : "text-[#64748B]"}`}>
                    {row.overdue_cases}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
