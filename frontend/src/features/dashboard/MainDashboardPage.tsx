import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileCheck2,
  FilePlus2,
  Files,
  Search,
  UserCheck,
} from "lucide-react";
import { dashboardApi } from "../../services/endpoints";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PriorityBadge,
  StatusBadge,
} from "../../components/ui/DesignSystem";
import {
  CategoryBarChart,
  OfficialWorkloadChart,
  StatusPieChart,
  TrendsChart,
} from "../../components/charts/DashboardCharts";
import { extractApiErrorMessage, formatDate, formatDateTime } from "../../utils/format";

export function MainDashboardPage() {
  const summaryQ = useQuery({
    queryKey: ["dashboard", "summary"],
    queryFn: dashboardApi.summary,
  });
  const trendsQ = useQuery({
    queryKey: ["dashboard", "trends"],
    queryFn: dashboardApi.trends,
  });
  const catQ = useQuery({
    queryKey: ["dashboard", "categories"],
    queryFn: dashboardApi.categories,
  });
  const workloadQ = useQuery({
    queryKey: ["dashboard", "workload"],
    queryFn: dashboardApi.workload,
  });
  const overdueQ = useQuery({
    queryKey: ["dashboard", "overdue"],
    queryFn: dashboardApi.overdue,
  });

  if (summaryQ.isLoading) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (summaryQ.isError || !summaryQ.data) {
    return (
      <ErrorState
        message={extractApiErrorMessage(summaryQ.error)}
        onRetry={() => summaryQ.refetch()}
      />
    );
  }

  const s = summaryQ.data;
  const statusPieData = [
    { name: "Registered", value: s.registered_petitions },
    { name: "Under Review", value: s.under_review_petitions },
    { name: "Assigned", value: s.assigned_petitions },
    { name: "Under Enquiry", value: s.under_enquiry_petitions },
    { name: "Awaiting Docs", value: s.awaiting_documents_petitions },
    { name: "Ready for Closure", value: s.ready_for_closure_petitions },
    { name: "Resolved", value: s.resolved_petitions },
    { name: "Rejected", value: s.rejected_petitions },
  ];

  const kpiCards = [
    { label: "Total Registered", value: s.total_petitions, icon: <Files className="h-4 w-4 text-[#142B4A]" />, tone: "bg-slate-50" },
    { label: "New (Registered)", value: s.registered_petitions, icon: <FilePlus2 className="h-4 w-4 text-[#2563EB]" />, tone: "bg-blue-50" },
    { label: "Under Review", value: s.under_review_petitions, icon: <Search className="h-4 w-4 text-indigo-600" />, tone: "bg-indigo-50" },
    { label: "Assigned", value: s.assigned_petitions, icon: <UserCheck className="h-4 w-4 text-[#2563EB]" />, tone: "bg-blue-50" },
    { label: "Under Enquiry", value: s.under_enquiry_petitions, icon: <FileCheck2 className="h-4 w-4 text-[#D97706]" />, tone: "bg-amber-50" },
    { label: "Resolved", value: s.resolved_petitions, icon: <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />, tone: "bg-green-50" },
    { label: "Overdue Cases", value: s.overdue_petitions, icon: <AlertTriangle className="h-4 w-4 text-[#DC2626]" />, tone: "bg-red-50" },
    { label: "Avg. Pending Days", value: `${s.average_pending_days}d`, icon: <Clock className="h-4 w-4 text-[#0D9488]" />, tone: "bg-teal-50" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#172033]">Administrative Overview</h1>
          <p className="text-xs text-[#64748B]">
            Live metrics calculated from PostgreSQL records • Evaluation Date:{" "}
            {formatDate(s.evaluation_reference_date)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/petitions">
            <Button variant="outline" size="sm">
              View All Petitions
            </Button>
          </Link>
          <Link to="/register">
            <Button size="sm">
              <FilePlus2 className="h-4 w-4" /> Register Petition
            </Button>
          </Link>
        </div>
      </div>

      {/* 8 Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm flex items-start justify-between"
          >
            <div>
              <p className="text-xs font-medium text-[#64748B]">{card.label}</p>
              <p className="mt-1.5 text-2xl font-bold text-[#172033]">{card.value}</p>
            </div>
            <div className={`rounded-lg p-2 ${card.tone}`}>{card.icon}</div>
          </div>
        ))}
      </div>

      {s.total_petitions === 0 ? (
        <EmptyState
          title="No petitions registered yet"
          description="Register the first citizen petition or run the demonstration seed script to populate analytics."
          action={
            <Link to="/register">
              <Button size="sm">Register First Petition</Button>
            </Link>
          }
        />
      ) : (
        <>
          {/* Analytics Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card
              title="Monthly Registration & Resolution Trends"
              subtitle="Petitions received, resolved, and open per month"
            >
              <TrendsChart data={trendsQ.data ?? []} />
            </Card>
            <Card
              title="Petitions by Category & Overdue Count"
              subtitle="Pending, resolved, and SLA-exceeded cases per category"
            >
              <CategoryBarChart data={catQ.data ?? []} />
            </Card>
            <Card
              title="Petitions by Current Status"
              subtitle="Distribution across lifecycle states"
            >
              <StatusPieChart data={statusPieData} />
            </Card>
            <Card
              title="Official-Wise Workload Distribution"
              subtitle="Active, overdue, and completed petitions per official"
            >
              <OfficialWorkloadChart data={workloadQ.data ?? []} />
            </Card>
          </div>

          {/* Overdue Case Alerts & Recent Activity */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card
              title="Overdue Case Alerts"
              subtitle={`${overdueQ.data?.total_overdue ?? 0} open cases exceeding category SLA threshold`}
              className="lg:col-span-2"
              action={
                <Link to="/petitions?overdue=true" className="text-xs font-semibold text-[#2563EB] hover:underline">
                  View all overdue
                </Link>
              }
            >
              {!overdueQ.data?.items.length ? (
                <p className="text-xs text-[#64748B]">No overdue petitions at this time.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-[#64748B]">
                      <tr>
                        <th className="py-2 pr-3 font-semibold">Reference</th>
                        <th className="py-2 pr-3 font-semibold">Subject</th>
                        <th className="py-2 pr-3 font-semibold">Official</th>
                        <th className="py-2 pr-3 font-semibold">Status</th>
                        <th className="py-2 font-semibold text-right">Pending / SLA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overdueQ.data.items.slice(0, 6).map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-2.5 pr-3 font-semibold text-[#2563EB]">
                            <Link to={`/petitions/${p.id}`} className="hover:underline">
                              {p.reference_number}
                            </Link>
                          </td>
                          <td className="py-2.5 pr-3 max-w-[200px] truncate text-[#172033]">
                            {p.subject}
                          </td>
                          <td className="py-2.5 pr-3 text-[#64748B]">
                            {p.assigned_official_name || "Unassigned"}
                          </td>
                          <td className="py-2.5 pr-3">
                            <StatusBadge status={p.status} />
                          </td>
                          <td className="py-2.5 text-right font-semibold text-[#DC2626]">
                            {p.pending_days}d / {p.threshold_days}d
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card
              title="Latest Administrative Activities"
              subtitle="Verified audit trail events"
            >
              {!s.recent_activities.length ? (
                <p className="text-xs text-[#64748B]">No recent audit events recorded.</p>
              ) : (
                <div className="space-y-3">
                  {s.recent_activities.slice(0, 7).map((act) => (
                    <div
                      key={act.id}
                      className="border-l-2 border-[#2563EB] pl-3 py-0.5 text-xs"
                    >
                      <p className="font-medium text-[#172033]">{act.summary}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {act.actor_name} • {formatDateTime(act.occurred_at)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Recently Registered & Recently Updated */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title="Recently Registered Petitions">
              <div className="space-y-2.5">
                {s.recent_petitions.map((p) => (
                  <Link
                    key={p.id}
                    to={`/petitions/${p.id}`}
                    className="flex items-center justify-between rounded-lg border border-slate-100 p-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="text-xs font-semibold text-[#2563EB]">
                        {p.reference_number}{" "}
                        <span className="font-normal text-[#64748B]">• {p.category_name}</span>
                      </p>
                      <p className="truncate text-sm font-medium text-[#172033]">{p.subject}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {p.petitioner_name} • Registered {formatDate(p.registered_at)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <StatusBadge status={p.status} />
                      <PriorityBadge priority={p.priority} />
                    </div>
                  </Link>
                ))}
              </div>
            </Card>

            <Card title="Recently Updated Petitions">
              <div className="space-y-2.5">
                {s.recently_updated_petitions.map((p) => (
                  <Link
                    key={p.id}
                    to={`/petitions/${p.id}`}
                    className="flex items-center justify-between rounded-lg border border-slate-100 p-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="text-xs font-semibold text-[#142B4A]">
                        {p.reference_number}{" "}
                        <span className="font-normal text-[#64748B]">
                          • {p.assigned_official_name || "Unassigned"}
                        </span>
                      </p>
                      <p className="truncate text-sm font-medium text-[#172033]">{p.subject}</p>
                      <p className="text-[11px] text-[#64748B]">
                        Pending {p.pending_days} days • Updated {formatDateTime(p.updated_at)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <StatusBadge status={p.status} />
                      {p.is_overdue && (
                        <span className="text-[10px] font-semibold text-[#DC2626]">OVERDUE</span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
