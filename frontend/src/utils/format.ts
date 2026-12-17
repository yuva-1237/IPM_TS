export function formatDate(isoString?: string | null): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
}

export function formatDateTime(isoString?: string | null): string {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRoleLabel(role: string): string {
  switch (role) {
    case "administrator":
      return "Administrator";
    case "office_staff":
      return "Office Staff";
    case "concerned_official":
      return "Concerned Official";
    default:
      return role;
  }
}

export function extractApiErrorMessage(err: unknown): string {
  if (typeof err === "object" && err !== null) {
    const maybeAxios = err as {
      response?: { data?: { error?: { message?: string }; detail?: string } };
      message?: string;
    };
    const apiMsg = maybeAxios.response?.data?.error?.message;
    if (apiMsg) return apiMsg;
    const detailMsg = maybeAxios.response?.data?.detail;
    if (typeof detailMsg === "string") return detailMsg;
    if (maybeAxios.message) return maybeAxios.message;
  }
  return "An unexpected error occurred while communicating with the server.";
}
