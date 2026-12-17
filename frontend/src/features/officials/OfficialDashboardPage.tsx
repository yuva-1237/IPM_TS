import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileWarning,
  FolderOpen,
  Sparkles,
} from "lucide-react";
import { useAuth } from "../../app/providers/AuthProvider";
import { dashboardApi, petitionsApi } from "../../services/endpoints";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PriorityBadge,
  StatusBadge,
} from "../../components/ui/DesignSystem";
import { extractApiErrorMessage, formatDate } from "../../utils/format";

export function OfficialDashboardPage({ pendingOnly = false }: { pendingOnly?: boolean }) {
  const { user } = useAuth();
  const workloadQ = useQuery({
    queryKey: ["dashboard", "workload"],
    queryFn: dashboardApi.workload,
  });
  const petitionsQ = useQuery({
    queryKey: ["petitions", "official-workspace", pendingOnly],
    queryFn: () =>
      petitionsApi.list({
        page: 1,
        page_size: 40,
        sort_by: "pending_days",
        sort_order: "desc",
      }),
  });

  if (workloadQ.isLoading || petitionsQ.isLoading) return <LoadingSkeleton rows={6} />;
  if (workloadQ.isError || petitionsQ.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(workloadQ.error || petitionsQ.error)}
        onRetry={() => {
          workloadQ.refetch();
          petitionsQ.refetch();
        }}
      />
    );
  }

  const myStats = workloadQ.data?.[0];
  const allCases = petitionsQ.data?.items ?? [];
  const visibleCases = pendingOnly
    ? allCases.filter((p) => p.status !== "Resolved" && p.status !== "Rejected")
    : allCases;

  const cards = [
    { label: "Total Assigned", value: allCases.length, icon: <ClipboardList className="h-4 w-4 text-[#142B4A]" />, bg: "bg-slate-50" },
    { label: "Newly Assigned", value: myStats?.newly_assigned ?? 0, icon: <Sparkles className="h-4 w-4 text-[#2563EB]" />, bg: "bg-blue-50" },
    { label: "Active Cases", value: myStats?.active_petitions ?? 0, icon: <FolderOpen className="h-4 w-4 text-[#0D9488]" />, bg: "bg-teal-50" },
    { label: "Awaiting Documents", value: myStats?.awaiting_documents ?? 0, icon: <FileWarning className="h-4 w-4 text-orange-600" />, bg: "bg-orange-50" },
    { label: "Under Enquiry", value: myStats?.under_enquiry ?? 0, icon: <Clock className="h-4 w-4 text-[#D97706]" />, bg: "bg-amber-50" },
    { label: "Completed", value: myStats?.completed_petitions ?? 0, icon: <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />, bg: "bg-green-50" },
    { label: "Overdue Cases", value: myStats?.overdue_petitions ?? 0, icon: <AlertTriangle className="h-4 w-4 text-[#DC2626]" />, bg: "bg-red-50" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#172033]">
          {pendingOnly ? "Pending Official Actions" : `Official Workspace — ${user?.name}`}
        </h1>
        <p className="text-xs text-[#64748B]">
          {user?.designation || "Concerned Official"} • Review assigned citizen petitions, record enquiries, and update progress.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#64748B]">{c.label}</span>
              <span className={`rounded-md p-1.5 ${c.bg}`}>{c.icon}</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-[#172033]">{c.value}</p>
          </div>
        ))}
      </div>

      <Card
        title={pendingOnly ? "Action-Required Petitions" : "Assigned Petitions"}
        subtitle="Only petitions currently assigned to your account are accessible"
      >
        {!visibleCases.length ? (
          <EmptyState
            title="No assigned petitions"
            description="You currently have no petitions matching this view."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[#64748B]">
                <tr>
                  <th className="py-2.5 pr-3 font-semibold">Reference</th>
                  <th className="py-2.5 pr-3 font-semibold">Subject</th>
                  <th className="py-2.5 pr-3 font-semibold">Petitioner</th>
                  <th className="py-2.5 pr-3 font-semibold">Category</th>
                  <th className="py-2.5 pr-3 font-semibold">Registered</th>
                  <th className="py-2.5 pr-3 font-semibold">Status</th>
                  <th className="py-2.5 pr-3 font-semibold">Pending</th>
                  <th className="py-2.5 pr-3 font-semibold">Priority</th>
                  <th className="py-2.5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleCases.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-3 font-semibold text-[#2563EB]">
                      <Link to={`/petitions/${p.id}`} className="hover:underline">
                        {p.reference_number}
                      </Link>
                    </td>
                    <td className="py-3 pr-3 max-w-[220px] truncate text-[#172033]">
                      {p.subject}
                    </td>
                    <td className="py-3 pr-3 text-[#64748B]">{p.petitioner_name}</td>
                    <td className="py-3 pr-3 text-[#64748B]">{p.category_name}</td>
                    <td className="py-3 pr-3 text-[#64748B]">{formatDate(p.registered_at)}</td>
                    <td className="py-3 pr-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className={`py-3 pr-3 font-semibold ${p.is_overdue ? "text-[#DC2626]" : "text-[#172033]"}`}>
                      {p.pending_days}d / {p.threshold_days}d
                    </td>
                    <td className="py-3 pr-3">
                      <PriorityBadge priority={p.priority} />
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <Link
                        to={`/petitions/${p.id}`}
                        className="inline-block whitespace-nowrap rounded-md bg-[#142B4A] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0B1930]"
                      >
                        Process Case
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
