import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import {
  aiApi,
  categoriesApi,
  documentsApi,
  petitionsApi,
} from "../../services/endpoints";
import { useToast } from "../../app/providers/ToastProvider";
import {
  Button,
  Card,
  FormField,
  Input,
  Select,
  Textarea,
} from "../../components/ui/DesignSystem";
import type {
  ClassifyResponse,
  DocumentDetail,
  DocumentExtractionResponse,
  PetitionDetail,
} from "../../types";
import { extractApiErrorMessage, formatFileSize } from "../../utils/format";

const petitionSchema = z.object({
  petitioner_name: z.string().min(2, "Petitioner name is required"),
  contact_information: z.string().min(5, "Valid phone or contact detail is required"),
  address: z.string().min(5, "Address is required"),
  district: z.string().min(2, "District is required"),
  taluk: z.string().min(2, "Taluk is required"),
  village: z.string().min(2, "Village or locality is required"),
  subject: z.string().min(4, "Subject is required"),
  description: z.string().min(10, "Description must be at least 10 characters"),
  category_id: z.string().min(1, "Select a petition category"),
  priority: z.enum(["Low", "Normal", "High", "Urgent"]),
  submission_date: z.string().optional(),
  registration_remarks: z.string().optional(),
});

type PetitionFormValues = z.infer<typeof petitionSchema>;

export function RegisterPetitionPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const preloadedDocId = searchParams.get("documentId");

  const { data: categories = [] } = useQuery({
    queryKey: ["categories", "active"],
    queryFn: () => categoriesApi.list(true),
  });

  const [uploadedDoc, setUploadedDoc] = useState<DocumentDetail | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [ocrResult, setOcrResult] = useState<DocumentExtractionResponse | null>(null);
  const [ocrReviewed, setOcrReviewed] = useState(false);

  const [isClassifying, setIsClassifying] = useState(false);
  const [aiPrediction, setAiPrediction] = useState<ClassifyResponse | null>(null);
  const [createdPetition, setCreatedPetition] = useState<PetitionDetail | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PetitionFormValues>({
    resolver: zodResolver(petitionSchema),
    defaultValues: {
      priority: "Normal",
      submission_date: new Date().toISOString().slice(0, 10),
    },
  });

  useEffect(() => {
    if (!preloadedDocId) return;
    let active = true;
    (async () => {
      try {
        const doc = await documentsApi.get(preloadedDocId);
        if (!active) return;
        setUploadedDoc(doc);
        const blob = await documentsApi.downloadBlob(doc.id, true);
        if (!active) return;
        setPreviewUrl(URL.createObjectURL(blob));
        if (doc.ocr_raw_text || doc.ocr_extracted_fields) {
          setOcrResult({
            document_id: doc.id,
            ocr_status: doc.ocr_status,
            ocr_engine: doc.ocr_engine || "paddleocr",
            raw_text: doc.ocr_raw_text || "",
            confidence: doc.ocr_confidence,
            extracted_fields: doc.ocr_extracted_fields || { keywords: [] },
            warning: doc.ocr_error,
          });
        }
      } catch (err) {
        showToast("Could not load pre-selected document", "error", extractApiErrorMessage(err));
      }
    })();
    return () => {
      active = false;
    };
  }, [preloadedDocId, showToast]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadProgress(10);
    setOcrResult(null);
    setOcrReviewed(false);
    try {
      const doc = await documentsApi.upload(file, undefined, (pct) => setUploadProgress(pct));
      setUploadedDoc(doc);
      const blob = await documentsApi.downloadBlob(doc.id, true);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(blob));
      showToast("Document uploaded securely", "success", doc.original_filename);
    } catch (err) {
      showToast("Upload failed", "error", extractApiErrorMessage(err));
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleRunOCR = async () => {
    if (!uploadedDoc) return;
    setIsExtracting(true);
    try {
      const extraction = await documentsApi.extract(uploadedDoc.id);
      setOcrResult(extraction);
      if (extraction.ocr_status === "completed") {
        showToast("OCR text extracted", "success", "Review and approve fields before applying.");
      } else {
        showToast(
          "OCR could not read document clearly",
          "warning",
          extraction.warning || "Please enter the petition details manually."
        );
      }
    } catch (err) {
      showToast("OCR failed", "error", extractApiErrorMessage(err));
    } finally {
      setIsExtracting(false);
    }
  };

  const handleApplyOCRFields = () => {
    if (!ocrResult) return;
    const f = ocrResult.extracted_fields;
    if (f.petitioner_name) setValue("petitioner_name", f.petitioner_name, { shouldValidate: true });
    if (f.contact_number) setValue("contact_information", f.contact_number, { shouldValidate: true });
    if (f.address) setValue("address", f.address, { shouldValidate: true });
    if (f.district) setValue("district", f.district, { shouldValidate: true });
    if (f.taluk) setValue("taluk", f.taluk, { shouldValidate: true });
    if (f.village) setValue("village", f.village, { shouldValidate: true });
    if (f.subject) setValue("subject", f.subject, { shouldValidate: true });
    if (f.description) setValue("description", f.description, { shouldValidate: true });
    setOcrReviewed(true);
    showToast("Extracted fields populated", "info", "Verify and correct any inaccurate values.");
  };

  const handleRunClassification = async () => {
    const subject = getValues("subject") || "";
    const description = getValues("description") || "";
    if (!subject.trim() && !description.trim()) {
      showToast("Enter subject or description first", "warning");
      return;
    }
    setIsClassifying(true);
    try {
      const result = await aiApi.classify(subject, description);
      setAiPrediction(result);
      const matched = categories.find(
        (c) => c.name.toLowerCase() === result.suggested_category.toLowerCase()
      );
      if (matched && result.prediction_source !== "unclassified") {
        setValue("category_id", matched.id, { shouldValidate: true });
      }
      showToast(
        `AI Suggestion: ${result.suggested_category}`,
        "info",
        `Source: ${result.prediction_source.replace(/_/g, " ")} (${Math.round(
          result.confidence * 100
        )}% confidence)`
      );
    } catch (err) {
      showToast("AI classification unavailable", "warning", extractApiErrorMessage(err));
    } finally {
      setIsClassifying(false);
    }
  };

  const onSubmit = async (values: PetitionFormValues) => {
    try {
      const payload = {
        ...values,
        submission_date: values.submission_date
          ? new Date(`${values.submission_date}T09:00:00Z`).toISOString()
          : undefined,
        document_ids: uploadedDoc ? [uploadedDoc.id] : [],
        ai_suggested_category: aiPrediction?.suggested_category,
        ai_confidence: aiPrediction?.confidence,
        ai_prediction_source: aiPrediction?.prediction_source,
        ocr_reviewed: Boolean(uploadedDoc ? ocrReviewed || true : false),
      };
      const created = await petitionsApi.create(payload);
      setCreatedPetition(created);
      queryClient.invalidateQueries({ queryKey: ["petitions"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      showToast(
        `Petition Registered: ${created.reference_number}`,
        "success",
        "Unique reference generated and logged."
      );
    } catch (err) {
      showToast("Registration failed", "error", extractApiErrorMessage(err));
    }
  };

  const handleResetAll = () => {
    setCreatedPetition(null);
    setUploadedDoc(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setOcrResult(null);
    setOcrReviewed(false);
    setAiPrediction(null);
    reset({
      priority: "Normal",
      submission_date: new Date().toISOString().slice(0, 10),
    });
  };

  if (createdPetition) {
    return (
      <Card>
        <div className="py-8 text-center max-w-lg mx-auto">
          <CheckCircle2 className="mx-auto h-12 w-12 text-[#16A34A]" />
          <h1 className="mt-4 text-xl font-bold text-[#172033]">
            Petition Registered Successfully
          </h1>
          <p className="mt-2 text-sm text-[#64748B]">
            The petition record has been persisted with an immutable audit entry and initial workflow history.
          </p>
          <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50/70 px-6 py-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
              Official Petition Reference Number
            </p>
            <p className="mt-1 text-2xl font-bold tracking-wider text-[#142B4A]">
              {createdPetition.reference_number}
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              {createdPetition.subject} • {createdPetition.category_name}
            </p>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to={`/petitions/${createdPetition.id}`}>
              <Button>Open Petition Details</Button>
            </Link>
            <Button variant="outline" onClick={handleResetAll}>
              Register Another Petition
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#172033]">Register Citizen Petition</h1>
        <p className="text-xs text-[#64748B]">
          Upload supporting documents, review OCR extraction, confirm AI category assistance, and generate a unique petition ID.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left column: Document Upload + OCR Review */}
        <div className="space-y-5 xl:col-span-5">
          <Card
            title="1. Document Upload & OCR Extraction"
            subtitle="Accepted: PDF, JPG, JPEG, PNG (max 10 MB)"
          >
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center hover:border-[#2563EB] hover:bg-blue-50/40 transition-colors">
              <UploadCloud className="h-8 w-8 text-[#2563EB]" />
              <span className="mt-2 text-sm font-semibold text-[#172033]">
                {isUploading ? `Uploading (${uploadProgress}%)...` : "Select petition scan or PDF"}
              </span>
              <span className="mt-1 text-xs text-[#64748B]">
                Files are stored privately and validated by signature
              </span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="sr-only"
                onChange={handleFileSelected}
                disabled={isUploading}
              />
            </label>

            {uploadedDoc && (
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#172033]">
                      {uploadedDoc.original_filename}
                    </p>
                    <p className="text-[#64748B]">
                      {uploadedDoc.file_type.toUpperCase()} • {formatFileSize(uploadedDoc.file_size)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleRunOCR}
                    loading={isExtracting}
                  >
                    <FileSearch className="h-3.5 w-3.5" /> Run OCR
                  </Button>
                </div>

                {previewUrl && (
                  <div className="rounded-lg border border-slate-200 bg-slate-100 p-2">
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                      Original Document Preview
                    </p>
                    {uploadedDoc.file_type === "pdf" ? (
                      <iframe
                        src={previewUrl}
                        title="Document preview"
                        className="h-56 w-full rounded bg-white"
                      />
                    ) : (
                      <img
                        src={previewUrl}
                        alt={uploadedDoc.original_filename}
                        className="max-h-56 w-full rounded object-contain bg-white"
                      />
                    )}
                  </div>
                )}

                {ocrResult && (
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#172033]">
                        OCR Output ({ocrResult.ocr_engine})
                      </span>
                      {ocrResult.confidence !== null && ocrResult.confidence !== undefined ? (
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-[#0D9488]">
                          Confidence: {Math.round(ocrResult.confidence * 100)}%
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-[#64748B]">
                          {ocrResult.ocr_status}
                        </span>
                      )}
                    </div>

                    {ocrResult.warning && (
                      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{ocrResult.warning}</span>
                      </div>
                    )}

                    {ocrResult.raw_text && (
                      <>
                        <div>
                          <p className="text-[11px] font-semibold text-[#64748B]">Extracted Text</p>
                          <pre className="mt-1 max-h-36 overflow-y-auto whitespace-pre-wrap rounded border border-slate-200 bg-slate-50 p-2 text-[11px] text-[#172033]">
                            {ocrResult.raw_text}
                          </pre>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="w-full"
                          onClick={handleApplyOCRFields}
                        >
                          Approve &amp; Populate Form Fields
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* AI Category Suggestion */}
          <Card
            title="2. AI Category Assistance"
            subtitle="Advisory classification — staff retain final decision"
          >
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={handleRunClassification}
              loading={isClassifying}
            >
              <Sparkles className="h-4 w-4 text-[#2563EB]" /> Suggest Category from Text
            </Button>

            {aiPrediction && (
              <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50/50 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#142B4A]">
                    Suggested: {aiPrediction.suggested_category}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#2563EB] border border-blue-200">
                    {Math.round(aiPrediction.confidence * 100)}% •{" "}
                    {aiPrediction.prediction_source.replace(/_/g, " ")}
                  </span>
                </div>
                {aiPrediction.top_candidates.length > 1 && (
                  <div className="text-[11px] text-[#64748B]">
                    Other candidates:{" "}
                    {aiPrediction.top_candidates
                      .slice(1)
                      .map((c) => `${c.category} (${Math.round(c.confidence * 100)}%)`)
                      .join(", ")}
                  </div>
                )}
                <p className="text-[11px] text-[#64748B] italic">{aiPrediction.disclaimer}</p>
              </div>
            )}
          </Card>
        </div>

        {/* Right column: Verified Registration Form */}
        <div className="xl:col-span-7">
          <Card
            title="3. Petition Particulars & Verification"
            subtitle="Review and correct any OCR-populated values before submission"
          >
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  label="Petitioner Name"
                  error={errors.petitioner_name?.message}
                  required
                >
                  <Input placeholder="Full name of citizen" {...register("petitioner_name")} />
                </FormField>

                <FormField
                  label="Contact Information"
                  error={errors.contact_information?.message}
                  required
                >
                  <Input placeholder="+91 98XXX XXXXX" {...register("contact_information")} />
                </FormField>
              </div>

              <FormField label="Residential Address" error={errors.address?.message} required>
                <Input placeholder="Door no., street, locality" {...register("address")} />
              </FormField>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <FormField label="District" error={errors.district?.message} required>
                  <Input placeholder="e.g. Tiruchirappalli" {...register("district")} />
                </FormField>
                <FormField label="Taluk" error={errors.taluk?.message} required>
                  <Input placeholder="e.g. Lalgudi" {...register("taluk")} />
                </FormField>
                <FormField label="Village / Locality" error={errors.village?.message} required>
                  <Input placeholder="e.g. Poovalur" {...register("village")} />
                </FormField>
              </div>

              <FormField label="Petition Subject" error={errors.subject?.message} required>
                <Input placeholder="Concise summary of the grievance" {...register("subject")} />
              </FormField>

              <FormField label="Petition Description" error={errors.description?.message} required>
                <Textarea
                  rows={4}
                  placeholder="Detailed description of the citizen's request or complaint..."
                  {...register("description")}
                />
              </FormField>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <FormField label="Petition Category" error={errors.category_id?.message} required>
                  <Select {...register("category_id")}>
                    <option value="">Select category...</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} (SLA: {cat.pending_threshold_days}d)
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField label="Priority" error={errors.priority?.message} required>
                  <Select {...register("priority")}>
                    <option value="Low">Low</option>
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </Select>
                </FormField>

                <FormField label="Submission Date" error={errors.submission_date?.message}>
                  <Input type="date" {...register("submission_date")} />
                </FormField>
              </div>

              <FormField label="Registration / Verification Remarks">
                <Textarea
                  rows={2}
                  placeholder="Optional intake notes (e.g., corrected spelling from blurred scan)"
                  {...register("registration_remarks")}
                />
              </FormField>

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <Button type="button" variant="outline" onClick={handleResetAll}>
                  Clear Form
                </Button>
                <Button type="submit" loading={isSubmitting}>
                  Submit &amp; Generate Reference ID
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
