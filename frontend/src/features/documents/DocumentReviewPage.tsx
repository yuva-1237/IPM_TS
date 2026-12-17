import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSearch, FileText, RefreshCw } from "lucide-react";
import { documentsApi } from "../../services/endpoints";
import { useToast } from "../../app/providers/ToastProvider";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  Modal,
} from "../../components/ui/DesignSystem";
import type { DocumentDetail } from "../../types";
import { extractApiErrorMessage, formatDateTime, formatFileSize } from "../../utils/format";

export function DocumentReviewPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [selectedDoc, setSelectedDoc] = useState<DocumentDetail | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [runningOcrId, setRunningOcrId] = useState<string | null>(null);

  const docsQ = useQuery({
    queryKey: ["documents"],
    queryFn: () => documentsApi.list(),
  });

  const handleOpenPreview = async (doc: DocumentDetail) => {
    try {
      const blob = await documentsApi.downloadBlob(doc.id, true);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(blob));
      setSelectedDoc(doc);
    } catch (err) {
      showToast("Preview failed", "error", extractApiErrorMessage(err));
    }
  };

  const handleReRunOcr = async (docId: string) => {
    setRunningOcrId(docId);
    try {
      const res = await documentsApi.extract(docId);
      showToast(`OCR ${res.ocr_status}`, res.ocr_status === "completed" ? "success" : "warning", res.warning || undefined);
      queryClient.invalidateQueries({ queryKey: ["documents"] });
    } catch (err) {
      showToast("OCR processing failed", "error", extractApiErrorMessage(err));
    } finally {
      setRunningOcrId(null);
    }
  };

  if (docsQ.isLoading) return <LoadingSkeleton rows={6} />;
  if (docsQ.isError) {
    return <ErrorState message={extractApiErrorMessage(docsQ.error)} onRetry={() => docsQ.refetch()} />;
  }

  const docs = docsQ.data ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#172033]">Document &amp; OCR Review Queue</h1>
          <p className="text-xs text-[#64748B]">
            Inspect uploaded scans, review OCR confidence, or start registration from an unattached document.
          </p>
        </div>
        <Link to="/register">
          <Button size="sm">Upload &amp; Register New</Button>
        </Link>
      </div>

      <Card>
        {!docs.length ? (
          <EmptyState
            title="No documents uploaded yet"
            description="Upload a petition scan or PDF in the registration workflow to review OCR output."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[#64748B]">
                <tr>
                  <th className="py-2.5 pr-3 font-semibold">Filename</th>
                  <th className="py-2.5 pr-3 font-semibold">Type / Size</th>
                  <th className="py-2.5 pr-3 font-semibold">OCR Status</th>
                  <th className="py-2.5 pr-3 font-semibold">Confidence</th>
                  <th className="py-2.5 pr-3 font-semibold">Linked Petition</th>
                  <th className="py-2.5 pr-3 font-semibold">Uploaded</th>
                  <th className="py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-3 font-semibold text-[#172033]">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[#2563EB]" />
                        <span>{doc.original_filename}</span>
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-[#64748B]">
                      {doc.file_type.toUpperCase()} • {formatFileSize(doc.file_size)}
                    </td>
                    <td className="py-3 pr-3">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-[#172033]">
                        {doc.ocr_status}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-[#172033]">
                      {doc.ocr_confidence !== null && doc.ocr_confidence !== undefined
                        ? `${Math.round(doc.ocr_confidence * 100)}%`
                        : "—"}
                    </td>
                    <td className="py-3 pr-3">
                      {doc.petition_id ? (
                        <Link
                          to={`/petitions/${doc.petition_id}`}
                          className="font-semibold text-[#2563EB] hover:underline"
                        >
                          View Petition
                        </Link>
                      ) : (
                        <Link
                          to={`/register?documentId=${doc.id}`}
                          className="font-semibold text-[#0D9488] hover:underline"
                        >
                          Register with Document
                        </Link>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-[#64748B]">{formatDateTime(doc.uploaded_at)}</td>
                    <td className="py-3 text-right space-x-2 whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenPreview(doc)}
                      >
                        <FileSearch className="h-3.5 w-3.5" /> Inspect
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={runningOcrId === doc.id}
                        onClick={() => handleReRunOcr(doc.id)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Re-run OCR
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(selectedDoc)}
        onClose={() => setSelectedDoc(null)}
        title={selectedDoc?.original_filename || "Document Review"}
        maxWidth="max-w-3xl"
      >
        {selectedDoc && (
          <div className="space-y-4">
            {previewUrl &&
              (selectedDoc.file_type === "pdf" ? (
                <iframe src={previewUrl} title="Preview" className="h-80 w-full rounded border" />
              ) : (
                <img
                  src={previewUrl}
                  alt={selectedDoc.original_filename}
                  className="max-h-80 w-full rounded border object-contain bg-slate-50"
                />
              ))}
            <div>
              <p className="text-xs font-semibold text-[#64748B]">Extracted Text</p>
              <pre className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap rounded border border-slate-200 bg-slate-50 p-3 text-xs">
                {selectedDoc.ocr_raw_text || selectedDoc.ocr_error || "No OCR text extracted."}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
