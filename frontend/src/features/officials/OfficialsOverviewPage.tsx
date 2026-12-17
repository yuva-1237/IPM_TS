import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { dashboardApi } from "../../services/endpoints";
import { Card, ErrorState, LoadingSkeleton } from "../../components/ui/DesignSystem";
import { OfficialWorkloadChart } from "../../components/charts/DashboardCharts";
import { extractApiErrorMessage } from "../../utils/format";

export function OfficialsOverviewPage() {
  const workloadQ = useQuery({
    queryKey: ["dashboard", "workload"],
    queryFn: dashboardApi.workload,
  });

  if (workloadQ.isLoading) return <LoadingSkeleton rows={6} />;
  if (workloadQ.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(workloadQ.error)}
        onRetry={() => workloadQ.refetch()}
      />
    );
  }

  const officials = workloadQ.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#172033]">Officials &amp; Workload Overview</h1>
        <p className="text-xs text-[#64748B]">
          Real-time caseload distribution across active Concerned Officials.
        </p>
      </div>

      <Card title="Caseload Comparison">
        <OfficialWorkloadChart data={officials} />
      </Card>

      <Card title="Official Caseload Directory">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[#64748B]">
              <tr>
                <th className="py-2.5 pr-3 font-semibold">Official</th>
                <th className="py-2.5 pr-3 font-semibold">Department</th>
                <th className="py-2.5 pr-3 font-semibold">Active</th>
                <th className="py-2.5 pr-3 font-semibold">Assigned</th>
                <th className="py-2.5 pr-3 font-semibold">Enquiry</th>
                <th className="py-2.5 pr-3 font-semibold">Awaiting Docs</th>
                <th className="py-2.5 pr-3 font-semibold">Overdue</th>
                <th className="py-2.5 pr-3 font-semibold">Completed</th>
                <th className="py-2.5 font-semibold text-right">Cases</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {officials.map((o) => (
                <tr key={o.official_id} className="hover:bg-slate-50">
                  <td className="py-3 pr-3 font-semibold text-[#172033]">
                    <div>{o.official_name}</div>
                    <div className="text-[11px] font-normal text-[#64748B]">{o.designation}</div>
                  </td>
                  <td className="py-3 pr-3 text-[#64748B]">{o.department || "—"}</td>
                  <td className="py-3 pr-3 font-bold text-[#142B4A]">{o.active_petitions}</td>
                  <td className="py-3 pr-3">{o.newly_assigned}</td>
                  <td className="py-3 pr-3">{o.under_enquiry}</td>
                  <td className="py-3 pr-3">{o.awaiting_documents}</td>
                  <td className={`py-3 pr-3 font-semibold ${o.overdue_petitions > 0 ? "text-[#DC2626]" : "text-[#64748B]"}`}>
                    {o.overdue_petitions}
                  </td>
                  <td className="py-3 pr-3 text-[#16A34A] font-semibold">{o.completed_petitions}</td>
                  <td className="py-3 text-right">
                    <Link
                      to={`/petitions?official_id=${o.official_id}`}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      Filter Cases
                    </Link>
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
