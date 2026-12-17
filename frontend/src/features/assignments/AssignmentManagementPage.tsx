import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UserCheck, UserCog } from "lucide-react";
import { dashboardApi, petitionsApi, usersApi } from "../../services/endpoints";
import { useToast } from "../../app/providers/ToastProvider";
import {
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  FormField,
  LoadingSkeleton,
  Modal,
  PriorityBadge,
  Select,
  StatusBadge,
  Textarea,
} from "../../components/ui/DesignSystem";
import type { PetitionSummary } from "../../types";
import { extractApiErrorMessage, formatDate } from "../../utils/format";

export function AssignmentManagementPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const petitionsQ = useQuery({
    queryKey: ["petitions", "assignment-workspace"],
    queryFn: () => petitionsApi.list({ page: 1, page_size: 50, sort_by: "registered_at", sort_order: "desc" }),
  });
  const workloadQ = useQuery({
    queryKey: ["dashboard", "workload"],
    queryFn: dashboardApi.workload,
  });
  const officialsQ = useQuery({
    queryKey: ["users", "concerned_official"],
    queryFn: () => usersApi.list({ role: "concerned_official", active: true }),
  });

  const [targetPetition, setTargetPetition] = useState<PetitionSummary | null>(null);
  const [officialId, setOfficialId] = useState("");
  const [reason, setReason] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const openModal = (p: PetitionSummary) => {
    setTargetPetition(p);
    setOfficialId("");
    setReason("");
  };

  const isReassign = Boolean(targetPetition?.assigned_official_id);

  const handleConfirm = async () => {
    if (!targetPetition || !officialId || reason.trim().length < 3) return;
    setSubmitting(true);
    try {
      if (isReassign) {
        await petitionsApi.reassign(targetPetition.id, officialId, reason);
        showToast("Petition reassigned", "success", targetPetition.reference_number);
      } else {
        await petitionsApi.assign(targetPetition.id, officialId, reason);
        showToast("Petition assigned", "success", targetPetition.reference_number);
      }
      setConfirmOpen(false);
      setTargetPetition(null);
      queryClient.invalidateQueries({ queryKey: ["petitions"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err) {
      showToast("Operation failed", "error", extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (petitionsQ.isLoading) return <LoadingSkeleton rows={6} />;
  if (petitionsQ.isError) {
    return <ErrorState message={extractApiErrorMessage(petitionsQ.error)} onRetry={() => petitionsQ.refetch()} />;
  }

  const openPetitions = (petitionsQ.data?.items ?? []).filter(
    (p) => p.status !== "Resolved" && p.status !== "Rejected"
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#172033]">Assignment &amp; Reassignment Management</h1>
        <p className="text-xs text-[#64748B]">
          Allocate unassigned petitions or transfer active cases while preserving registration age and assignment history.
        </p>
      </div>

      {/* Official Workload Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(workloadQ.data ?? []).map((w) => (
          <div key={w.official_id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-sm font-semibold text-[#142B4A]">{w.official_name}</p>
            <p className="text-[11px] text-[#64748B]">{w.designation || w.department}</p>
            <div className="mt-3 flex items-center justify-between text-xs">
              <span>
                Active: <strong>{w.active_petitions}</strong>
              </span>
              <span className={w.overdue_petitions > 0 ? "text-[#DC2626] font-semibold" : "text-[#64748B]"}>
                Overdue: {w.overdue_petitions}
              </span>
              <span className="text-[#16A34A]">Done: {w.completed_petitions}</span>
            </div>
          </div>
        ))}
      </div>

      <Card title="Open Petitions Queue" subtitle={`${openPetitions.length} active cases eligible for allocation`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[#64748B]">
              <tr>
                <th className="py-2.5 pr-3 font-semibold">Reference</th>
                <th className="py-2.5 pr-3 font-semibold">Subject</th>
                <th className="py-2.5 pr-3 font-semibold">Category</th>
                <th className="py-2.5 pr-3 font-semibold">Current Official</th>
                <th className="py-2.5 pr-3 font-semibold">Status</th>
                <th className="py-2.5 pr-3 font-semibold">Pending</th>
                <th className="py-2.5 pr-3 font-semibold">Priority</th>
                <th className="py-2.5 font-semibold text-right">Allocation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {openPetitions.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-3 font-semibold text-[#2563EB]">
                    <Link to={`/petitions/${p.id}`} className="hover:underline">
                      {p.reference_number}
                    </Link>
                  </td>
                  <td className="py-3 pr-3 max-w-[220px] truncate text-[#172033]">
                    <div>{p.subject}</div>
                    <div className="text-[11px] text-[#64748B]">Reg: {formatDate(p.registered_at)}</div>
                  </td>
                  <td className="py-3 pr-3 text-[#64748B]">{p.category_name}</td>
                  <td className="py-3 pr-3">
                    {p.assigned_official_name || (
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-[#D97706]">
                        Unassigned
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className={`py-3 pr-3 font-semibold ${p.is_overdue ? "text-[#DC2626]" : "text-[#172033]"}`}>
                    {p.pending_days}d
                  </td>
                  <td className="py-3 pr-3">
                    <PriorityBadge priority={p.priority} />
                  </td>
                  <td className="py-3 text-right">
                    <Button
                      size="sm"
                      variant={p.assigned_official_id ? "outline" : "primary"}
                      onClick={() => openModal(p)}
                    >
                      {p.assigned_official_id ? (
                        <>
                          <UserCog className="h-3.5 w-3.5" /> Reassign
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" /> Assign
                        </>
                      )}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={Boolean(targetPetition)}
        onClose={() => setTargetPetition(null)}
        title={
          targetPetition
            ? `${isReassign ? "Reassign" : "Assign"} ${targetPetition.reference_number}`
            : ""
        }
      >
        {targetPetition && (
          <div className="space-y-4">
            <p className="text-xs text-[#64748B]">
              Subject: <strong className="text-[#172033]">{targetPetition.subject}</strong>
            </p>
            <FormField label="Target Concerned Official" required>
              <Select value={officialId} onChange={(e) => setOfficialId(e.target.value)}>
                <option value="">Select official...</option>
                {(officialsQ.data ?? [])
                  .filter((o) => o.id !== targetPetition.assigned_official_id)
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.designation || o.department || "Official"})
                    </option>
                  ))}
              </Select>
            </FormField>
            <FormField label="Allocation / Reassignment Reason" required>
              <Textarea
                rows={3}
                placeholder="State jurisdiction or inquiry reason..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setTargetPetition(null)}>
                Cancel
              </Button>
              <Button
                disabled={!officialId || reason.trim().length < 3}
                onClick={() => setConfirmOpen(true)}
              >
                Continue
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirm}
        loading={submitting}
        title={isReassign ? "Confirm Reassignment" : "Confirm Assignment"}
        description="This action will be recorded in the immutable assignment history and notify the responsible official."
        confirmLabel="Confirm"
      />
    </div>
  );
}
