import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Clock,
  Download,
  Eye,
  FileText,
  MapPin,
  MessageSquarePlus,
  Phone,
  Send,
  UserCheck,
  UserCog,
} from "lucide-react";
import { useAuth } from "../../app/providers/AuthProvider";
import { useToast } from "../../app/providers/ToastProvider";
import {
  documentsApi,
  petitionsApi,
  usersApi,
} from "../../services/endpoints";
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
import type { DocumentDetail, PetitionStatus } from "../../types";
import {
  extractApiErrorMessage,
  formatDate,
  formatDateTime,
  formatFileSize,
  formatRoleLabel,
} from "../../utils/format";

export function PetitionDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const petitionQ = useQuery({
    queryKey: ["petition", id],
    queryFn: () => petitionsApi.get(id!),
    enabled: Boolean(id),
  });
  const historyQ = useQuery({
    queryKey: ["petition", id, "history"],
    queryFn: () => petitionsApi.history(id!),
    enabled: Boolean(id),
  });
  const assignmentsQ = useQuery({
    queryKey: ["petition", id, "assignments"],
    queryFn: () => petitionsApi.assignments(id!),
    enabled: Boolean(id),
  });
  const officialsQ = useQuery({
    queryKey: ["users", "concerned_official"],
    queryFn: () => usersApi.list({ role: "concerned_official", active: true }),
    enabled: user?.role === "administrator",
  });

  // Modals & action states
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [isReassignMode, setIsReassignMode] = useState(false);
  const [selectedOfficialId, setSelectedOfficialId] = useState("");
  const [assignmentReason, setAssignmentReason] = useState("");
  const [confirmAssignOpen, setConfirmAssignOpen] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);

  const [nextStatus, setNextStatus] = useState<string>("");
  const [statusRemarks, setStatusRemarks] = useState("");
  const [confirmStatusOpen, setConfirmStatusOpen] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const [remarkText, setRemarkText] = useState("");
  const [isAddingRemark, setIsAddingRemark] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<DocumentDetail | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
    };
  }, [previewBlobUrl]);

  const invalidateCase = () => {
    queryClient.invalidateQueries({ queryKey: ["petition", id] });
    queryClient.invalidateQueries({ queryKey: ["petitions"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  if (petitionQ.isLoading) return <LoadingSkeleton rows={8} />;
  if (petitionQ.isError || !petitionQ.data) {
    return (
      <ErrorState
        message={extractApiErrorMessage(petitionQ.error)}
        onRetry={() => petitionQ.refetch()}
      />
    );
  }

  const p = petitionQ.data;
  const assignments = assignmentsQ.data ?? [];
  const history = historyQ.data ?? [];
  const activeAssignment = assignments.find((a) => a.ended_at === null);
  const previousAssignments = assignments.filter((a) => a.ended_at !== null);

  const openAssignDialog = (reassign: boolean) => {
    setIsReassignMode(reassign);
    setSelectedOfficialId("");
    setAssignmentReason("");
    setAssignModalOpen(true);
  };

  const handleConfirmAssignment = async () => {
    if (!selectedOfficialId || assignmentReason.trim().length < 3) return;
    setIsAssigning(true);
    try {
      if (isReassignMode) {
        await petitionsApi.reassign(p.id, selectedOfficialId, assignmentReason);
        showToast("Petition reassigned", "success", "Previous assignment history preserved.");
      } else {
        await petitionsApi.assign(p.id, selectedOfficialId, assignmentReason);
        showToast("Petition assigned", "success");
      }
      setConfirmAssignOpen(false);
      setAssignModalOpen(false);
      invalidateCase();
    } catch (err) {
      showToast("Assignment failed", "error", extractApiErrorMessage(err));
    } finally {
      setIsAssigning(false);
    }
  };

  const handleStatusSubmit = async () => {
    if (!nextStatus || statusRemarks.trim().length < 3) return;
    setIsUpdatingStatus(true);
    try {
      await petitionsApi.updateStatus(p.id, nextStatus as PetitionStatus, statusRemarks);
      showToast(`Status updated to ${nextStatus}`, "success");
      setNextStatus("");
      setStatusRemarks("");
      setConfirmStatusOpen(false);
      invalidateCase();
    } catch (err) {
      showToast("Status update failed", "error", extractApiErrorMessage(err));
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleAddRemark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (remarkText.trim().length < 2) return;
    setIsAddingRemark(true);
    try {
      await petitionsApi.addRemark(p.id, remarkText, "enquiry_update");
      showToast("Remark recorded on timeline", "success");
      setRemarkText("");
      invalidateCase();
    } catch (err) {
      showToast("Failed to record remark", "error", extractApiErrorMessage(err));
    } finally {
      setIsAddingRemark(false);
    }
  };

  const handlePreviewDocument = async (docId: string) => {
    try {
      const [docMeta, blob] = await Promise.all([
        documentsApi.get(docId),
        documentsApi.downloadBlob(docId, true),
      ]);
      if (previewBlobUrl) URL.revokeObjectURL(previewBlobUrl);
      setPreviewBlobUrl(URL.createObjectURL(blob));
      setPreviewDoc(docMeta);
    } catch (err) {
      showToast("Unable to open document", "error", extractApiErrorMessage(err));
    }
  };

  const handleDownloadDocument = async (docId: string, filename: string) => {
    try {
      const blob = await documentsApi.downloadBlob(docId, false);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast("Download failed", "error", extractApiErrorMessage(err));
    }
  };

  const regDateMs = new Date(p.registered_at).getTime();
  const computeDayLabel = (ts: string) => {
    const diff = Math.max(0, Math.floor((new Date(ts).getTime() - regDateMs) / 86400000));
    return `Day ${diff + 1}`;
  };

  const isTerminal = p.status === "Resolved" || p.status === "Rejected";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/petitions"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#172033]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Petitions
        </Link>
        {user?.role === "administrator" && !isTerminal && (
          <div className="flex items-center gap-2">
            {!activeAssignment ? (
              <Button size="sm" onClick={() => openAssignDialog(false)}>
                <UserCheck className="h-4 w-4" /> Assign Official
              </Button>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => openAssignDialog(true)}>
                <UserCog className="h-4 w-4" /> Reassign Official
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Header Summary Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-[#142B4A] px-2.5 py-1 text-xs font-bold tracking-wider text-white">
                {p.reference_number}
              </span>
              <StatusBadge status={p.status} />
              <PriorityBadge priority={p.priority} />
              {p.is_overdue && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-[#DC2626]">
                  <AlertTriangle className="h-3.5 w-3.5" /> OVERDUE ({p.pending_days}d / SLA{" "}
                  {p.threshold_days}d)
                </span>
              )}
            </div>
            <h1 className="text-xl font-bold text-[#172033]">{p.subject}</h1>
            <p className="text-xs text-[#64748B]">
              Category: <strong className="text-[#172033]">{p.category_name}</strong> • Registered{" "}
              {formatDate(p.registered_at)} by {p.created_by_name}
            </p>
          </div>

          <div className="flex items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
            <div>
              <p className="text-[#64748B]">Elapsed Pending</p>
              <p
                className={`text-lg font-bold ${
                  p.is_overdue ? "text-[#DC2626]" : "text-[#142B4A]"
                }`}
              >
                {p.pending_days} days
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div>
              <p className="text-[#64748B]">Category SLA</p>
              <p className="text-lg font-bold text-[#172033]">{p.threshold_days} days</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main Case Details & Timeline */}
        <div className="space-y-6 lg:col-span-8">
          <Card title="Petition Description & Citizen Particulars">
            <div className="space-y-4">
              <div className="rounded-lg bg-slate-50 p-4 text-sm leading-relaxed text-[#172033] whitespace-pre-wrap">
                {p.description}
              </div>

              {p.registration_remarks && (
                <div className="rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-[#64748B]">Intake Remarks: </span>
                  <span className="text-[#172033]">{p.registration_remarks}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 text-xs">
                <div className="space-y-1.5">
                  <p className="font-semibold uppercase tracking-wide text-[#64748B]">
                    Petitioner Details
                  </p>
                  <p className="text-sm font-semibold text-[#172033]">{p.petitioner_name}</p>
                  <p className="flex items-center gap-1.5 text-[#64748B]">
                    <Phone className="h-3.5 w-3.5" /> {p.contact_information}
                  </p>
                  <p className="flex items-start gap-1.5 text-[#64748B]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" /> {p.address}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <p className="font-semibold uppercase tracking-wide text-[#64748B]">
                    Administrative Jurisdiction
                  </p>
                  <p className="text-[#172033]">
                    <span className="text-[#64748B]">District:</span> <strong>{p.district}</strong>
                  </p>
                  <p className="text-[#172033]">
                    <span className="text-[#64748B]">Taluk:</span> <strong>{p.taluk}</strong>
                  </p>
                  <p className="text-[#172033]">
                    <span className="text-[#64748B]">Village / Locality:</span>{" "}
                    <strong>{p.village}</strong>
                  </p>
                </div>
              </div>
            </div>
          </Card>

          {/* Supporting Documents */}
          <Card
            title="Supporting Documents & OCR Records"
            subtitle="Access is verified server-side for authorized personnel only"
          >
            {!p.documents.length ? (
              <p className="text-xs text-[#64748B]">
                No supporting documents were attached to this petition.
              </p>
            ) : (
              <div className="space-y-2.5">
                {p.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="h-5 w-5 text-[#2563EB] shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#172033]">
                          {doc.original_filename}
                        </p>
                        <p className="text-[#64748B]">
                          {doc.file_type.toUpperCase()} • {formatFileSize(doc.file_size)} • OCR:{" "}
                          {doc.ocr_status}
                          {doc.ocr_confidence !== null && doc.ocr_confidence !== undefined
                            ? ` (${Math.round(doc.ocr_confidence * 100)}%)`
                            : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handlePreviewDocument(doc.id)}
                      >
                        <Eye className="h-3.5 w-3.5" /> Preview
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDownloadDocument(doc.id, doc.original_filename)}
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Visual Activity Timeline */}
          <Card
            title="Case Activity Timeline"
            subtitle="Chronological record of registration, assignments, remarks, and status updates"
          >
            {!history.length ? (
              <p className="text-xs text-[#64748B]">No timeline events recorded.</p>
            ) : (
              <ol className="relative border-l-2 border-slate-200 ml-3 space-y-5">
                {history.map((item) => (
                  <li key={item.id} className="ml-5">
                    <span className="absolute -left-[9px] mt-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-[#2563EB] bg-white" />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-[#142B4A]">
                        {computeDayLabel(item.changed_at)}
                      </span>
                      <StatusBadge status={item.new_status} />
                      <span className="text-[11px] text-[#64748B]">
                        {formatDateTime(item.changed_at)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-[#172033]">{item.remarks}</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      Recorded by {item.changed_by_name} ({formatRoleLabel(item.changed_by_role)})
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        {/* Right Column: Progress, Assignment History, Actions */}
        <div className="space-y-6 lg:col-span-4">
          {/* Workflow Status & Remark Actions */}
          <Card title="Workflow Actions" subtitle="Permitted actions based on role & state">
            <div className="space-y-5">
              {p.allowed_next_statuses.length > 0 ? (
                <div className="space-y-3">
                  <FormField label="Transition Status">
                    <Select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                    >
                      <option value="">Select next status...</option>
                      {p.allowed_next_statuses.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Action / Transition Remarks" required>
                    <Textarea
                      rows={3}
                      placeholder="Enter verified findings, survey request, or disposal remarks..."
                      value={statusRemarks}
                      onChange={(e) => setStatusRemarks(e.target.value)}
                    />
                  </FormField>
                  <Button
                    className="w-full"
                    disabled={!nextStatus || statusRemarks.trim().length < 3}
                    onClick={() => setConfirmStatusOpen(true)}
                  >
                    <Send className="h-3.5 w-3.5" /> Update Case Status
                  </Button>
                </div>
              ) : (
                <p className="rounded-lg bg-slate-50 p-3 text-xs text-[#64748B]">
                  No status transitions are available for your role in the current{" "}
                  <strong>{p.status}</strong> state.
                </p>
              )}

              {!isTerminal && (
                <form
                  onSubmit={handleAddRemark}
                  className="space-y-3 border-t border-slate-100 pt-4"
                >
                  <FormField label="Record Enquiry Update / Remark">
                    <Textarea
                      rows={2}
                      placeholder="Add progress note without changing status..."
                      value={remarkText}
                      onChange={(e) => setRemarkText(e.target.value)}
                    />
                  </FormField>
                  <Button
                    type="submit"
                    variant="outline"
                    className="w-full"
                    loading={isAddingRemark}
                    disabled={remarkText.trim().length < 2}
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" /> Record Remark
                  </Button>
                </form>
              )}
            </div>
          </Card>

          {/* Assignment & Reassignment History */}
          <Card
            title="Assignment History"
            subtitle="Original registration date & prior officers preserved"
          >
            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Current Assigned Official
                </p>
                {activeAssignment ? (
                  <div className="mt-1.5 rounded-lg border border-blue-200 bg-blue-50/50 p-3 text-xs">
                    <p className="font-semibold text-[#142B4A]">
                      {activeAssignment.official_name}
                    </p>
                    {activeAssignment.official_designation && (
                      <p className="text-[#64748B]">{activeAssignment.official_designation}</p>
                    )}
                    <p className="mt-1 text-[#172033]">{activeAssignment.assignment_reason}</p>
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-[#64748B]">
                      <Calendar className="h-3 w-3" /> Assigned{" "}
                      {formatDateTime(activeAssignment.assigned_at)}
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-xs italic text-[#64748B]">Not yet assigned.</p>
                )}
              </div>

              {previousAssignments.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Previous Assignments ({previousAssignments.length})
                  </p>
                  <div className="mt-2 space-y-2">
                    {previousAssignments.map((prev) => (
                      <div
                        key={prev.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
                      >
                        <p className="font-semibold text-[#172033]">{prev.official_name}</p>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          {prev.assignment_reason}
                        </p>
                        <p className="mt-1 flex items-center gap-1 text-[10px] text-[#64748B]">
                          <Clock className="h-3 w-3" /> {formatDate(prev.assigned_at)} →{" "}
                          {formatDate(prev.ended_at)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Progress & AI Metadata */}
          <Card title="Case Metadata">
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#64748B]">Last Updated</dt>
                <dd className="font-medium text-[#172033]">{formatDateTime(p.updated_at)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B]">OCR Verified</dt>
                <dd className="font-medium text-[#172033]">{p.ocr_reviewed ? "Yes" : "No"}</dd>
              </div>
              {p.ai_suggested_category && (
                <div className="flex justify-between">
                  <dt className="text-[#64748B]">AI Suggestion</dt>
                  <dd className="font-medium text-[#172033]">
                    {p.ai_suggested_category} (
                    {p.ai_confidence ? `${Math.round(p.ai_confidence * 100)}%` : "—"})
                  </dd>
                </div>
              )}
            </dl>
          </Card>
        </div>
      </div>

      {/* Assign / Reassign Modal */}
      <Modal
        open={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title={isReassignMode ? "Reassign Petition to Official" : "Assign Petition to Official"}
      >
        <div className="space-y-4">
          {isReassignMode && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Reassignment preserves the original registration date, pending duration, and all
              previous assignment records.
            </div>
          )}
          <FormField label="Select Concerned Official" required>
            <Select
              value={selectedOfficialId}
              onChange={(e) => setSelectedOfficialId(e.target.value)}
            >
              <option value="">Choose an active official...</option>
              {(officialsQ.data ?? [])
                .filter((off) => off.id !== activeAssignment?.official_id)
                .map((off) => (
                  <option key={off.id} value={off.id}>
                    {off.name} ({off.designation || off.department || "Official"})
                  </option>
                ))}
            </Select>
          </FormField>
          <FormField label="Assignment / Transfer Reason" required>
            <Textarea
              rows={3}
              placeholder="Explain jurisdiction or operational reason for assignment..."
              value={assignmentReason}
              onChange={(e) => setAssignmentReason(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAssignModalOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!selectedOfficialId || assignmentReason.trim().length < 3}
              onClick={() => setConfirmAssignOpen(true)}
            >
              Continue
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmAssignOpen}
        onClose={() => setConfirmAssignOpen(false)}
        onConfirm={handleConfirmAssignment}
        loading={isAssigning}
        title={isReassignMode ? "Confirm Petition Reassignment" : "Confirm Petition Assignment"}
        description={
          isReassignMode
            ? `Transfer ${p.reference_number} to the selected official and notify both officers?`
            : `Assign ${p.reference_number} to the selected official and send notification?`
        }
        confirmLabel={isReassignMode ? "Confirm Reassignment" : "Confirm Assignment"}
      />

      <ConfirmDialog
        open={confirmStatusOpen}
        onClose={() => setConfirmStatusOpen(false)}
        onConfirm={handleStatusSubmit}
        loading={isUpdatingStatus}
        variant={nextStatus === "Rejected" ? "danger" : "primary"}
        title="Confirm Workflow Status Change"
        description={`Move ${p.reference_number} from '${p.status}' to '${nextStatus}' with your recorded remarks?`}
        confirmLabel="Confirm Status Update"
      />

      {/* Document Preview Modal */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.original_filename || "Document Preview"}
        maxWidth="max-w-3xl"
      >
        {previewDoc && previewBlobUrl && (
          <div className="space-y-4">
            {previewDoc.file_type === "pdf" ? (
              <iframe
                src={previewBlobUrl}
                title={previewDoc.original_filename}
                className="h-[440px] w-full rounded border border-slate-200"
              />
            ) : (
              <img
                src={previewBlobUrl}
                alt={previewDoc.original_filename}
                className="max-h-[440px] w-full rounded border border-slate-200 object-contain bg-slate-50"
              />
            )}
            {previewDoc.ocr_raw_text && (
              <div>
                <p className="text-xs font-semibold text-[#64748B]">OCR Extracted Text</p>
                <pre className="mt-1 max-h-36 overflow-y-auto whitespace-pre-wrap rounded border border-slate-200 bg-slate-50 p-3 text-xs text-[#172033]">
                  {previewDoc.ocr_raw_text}
                </pre>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
