import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check } from "lucide-react";
import { notificationsApi } from "../../services/endpoints";
import { useToast } from "../../app/providers/ToastProvider";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "../../components/ui/DesignSystem";
import { extractApiErrorMessage, formatDateTime } from "../../utils/format";

export function NotificationCentrePage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const notifQ = useQuery({
    queryKey: ["notifications"],
    queryFn: notificationsApi.list,
  });

  const markReadMut = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (err) => {
      showToast("Could not update notification", "error", extractApiErrorMessage(err));
    },
  });

  if (notifQ.isLoading) return <LoadingSkeleton rows={5} />;
  if (notifQ.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(notifQ.error)}
        onRetry={() => notifQ.refetch()}
      />
    );
  }

  const items = notifQ.data?.items ?? [];
  const unread = notifQ.data?.unread_count ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#172033]">Notification Centre</h1>
          <p className="text-xs text-[#64748B]">
            Internal assignment, status update, and overdue alerts ({unread} unread)
          </p>
        </div>
      </div>

      <Card>
        {!items.length ? (
          <EmptyState
            title="No notifications"
            description="Notifications about assignments, reassignments, and workflow transitions appear here."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((n) => (
              <div
                key={n.id}
                className={`flex flex-wrap items-start justify-between gap-3 py-3.5 px-2 rounded-lg ${
                  n.is_read ? "opacity-80" : "bg-blue-50/40"
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className={`mt-0.5 rounded-lg p-2 ${
                      n.is_read ? "bg-slate-100 text-slate-500" : "bg-[#2563EB]/10 text-[#2563EB]"
                    }`}
                  >
                    <Bell className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-[#172033]">{n.title}</p>
                      {!n.is_read && (
                        <span className="rounded-full bg-[#2563EB] px-2 py-0.5 text-[10px] font-bold text-white">
                          NEW
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#64748B]">{n.message}</p>
                    <div className="mt-1.5 flex items-center gap-3 text-[11px] text-[#64748B]">
                      <span>{formatDateTime(n.created_at)}</span>
                      {n.related_petition_id && (
                        <Link
                          to={`/petitions/${n.related_petition_id}`}
                          className="font-semibold text-[#2563EB] hover:underline"
                        >
                          Open {n.related_reference_number || "Petition"}
                        </Link>
                      )}
                    </div>
                  </div>
                </div>

                {!n.is_read && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => markReadMut.mutate(n.id)}
                    loading={markReadMut.isPending}
                  >
                    <Check className="h-3.5 w-3.5" /> Mark Read
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
