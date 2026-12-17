export type UserRole = "administrator" | "office_staff" | "concerned_official";

export type PetitionStatus =
  | "Registered"
  | "Under Review"
  | "Assigned"
  | "Under Enquiry"
  | "Awaiting Documents"
  | "Ready for Closure"
  | "Resolved"
  | "Rejected";

export type PetitionPriority = "Low" | "Normal" | "High" | "Urgent";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department?: string | null;
  designation?: string | null;
  active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface Category {
  id: string;
  name: string;
  description?: string | null;
  pending_threshold_days: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DocumentSummary {
  id: string;
  original_filename: string;
  file_type: string;
  mime_type: string;
  file_size: number;
  ocr_status: string;
  ocr_confidence?: number | null;
  ocr_engine?: string | null;
  uploaded_at: string;
}

export interface DocumentDetail extends DocumentSummary {
  petition_id?: string | null;
  checksum: string;
  ocr_raw_text?: string | null;
  ocr_extracted_fields?: ExtractedFields | null;
  ocr_error?: string | null;
  uploaded_by: string;
}

export interface ExtractedFields {
  petitioner_name?: string | null;
  subject?: string | null;
  address?: string | null;
  contact_number?: string | null;
  description?: string | null;
  district?: string | null;
  taluk?: string | null;
  village?: string | null;
  keywords: string[];
}

export interface DocumentExtractionResponse {
  document_id: string;
  ocr_status: string;
  ocr_engine: string;
  raw_text: string;
  confidence?: number | null;
  extracted_fields: ExtractedFields;
  warning?: string | null;
}

export interface ClassifyResponse {
  suggested_category: string;
  confidence: number;
  prediction_source: "trained_model" | "uncertain" | "rule_based_fallback" | "unclassified";
  top_candidates: { category: string; confidence: number }[];
  normalized_text_preview: string;
  disclaimer: string;
}

export interface PetitionSummary {
  id: string;
  reference_number: string;
  petitioner_name: string;
  contact_information: string;
  district: string;
  taluk: string;
  village: string;
  subject: string;
  category_id: string;
  category_name: string;
  status: PetitionStatus;
  priority: PetitionPriority;
  assigned_official_id?: string | null;
  assigned_official_name?: string | null;
  pending_days: number;
  threshold_days: number;
  is_overdue: boolean;
  registered_at: string;
  resolved_at?: string | null;
  updated_at: string;
}

export interface PetitionDetail extends PetitionSummary {
  address: string;
  description: string;
  registration_remarks?: string | null;
  ai_suggested_category?: string | null;
  ai_confidence?: number | null;
  ai_prediction_source?: string | null;
  ocr_reviewed: boolean;
  created_by: string;
  created_by_name: string;
  documents: DocumentSummary[];
  allowed_next_statuses: PetitionStatus[];
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface StatusHistoryItem {
  id: string;
  petition_id: string;
  previous_status?: string | null;
  new_status: string;
  remarks: string;
  changed_by: string;
  changed_by_name: string;
  changed_by_role: string;
  changed_at: string;
}

export interface AssignmentItem {
  id: string;
  petition_id: string;
  official_id: string;
  official_name: string;
  official_designation?: string | null;
  assigned_by: string;
  assigned_by_name: string;
  assignment_reason: string;
  assigned_at: string;
  ended_at?: string | null;
}

export interface DashboardActivityItem {
  id: string;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  occurred_at: string;
}

export interface DashboardSummary {
  total_petitions: number;
  registered_petitions: number;
  under_review_petitions: number;
  assigned_petitions: number;
  under_enquiry_petitions: number;
  awaiting_documents_petitions: number;
  ready_for_closure_petitions: number;
  resolved_petitions: number;
  rejected_petitions: number;
  overdue_petitions: number;
  average_pending_days: number;
  recent_petitions: PetitionSummary[];
  recently_updated_petitions: PetitionSummary[];
  recent_activities: DashboardActivityItem[];
  evaluation_reference_date: string;
}

export interface TrendPoint {
  period: string;
  registered: number;
  resolved: number;
  pending: number;
}

export interface CategoryDistributionItem {
  category_id: string;
  category_name: string;
  total: number;
  pending: number;
  resolved: number;
  overdue: number;
  threshold_days: number;
}

export interface OfficialWorkloadItem {
  official_id: string;
  official_name: string;
  designation?: string | null;
  department?: string | null;
  active_petitions: number;
  newly_assigned: number;
  under_enquiry: number;
  awaiting_documents: number;
  ready_for_closure: number;
  completed_petitions: number;
  overdue_petitions: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  notification_type: string;
  related_petition_id?: string | null;
  related_reference_number?: string | null;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface AuditEventItem {
  id: string;
  actor_id?: string | null;
  actor_name?: string | null;
  actor_role?: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata_json: Record<string, unknown>;
  ip_address?: string | null;
  occurred_at: string;
}

export interface WorkflowTransitionItem {
  id: string;
  from_status: string;
  to_status: string;
  allowed_roles: string[];
  requires_remark: boolean;
  active: boolean;
}

export interface SystemSettingItem {
  key: string;
  value_json: Record<string, unknown>;
  description?: string | null;
  updated_at: string;
}
