import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { auditApi, settingsApi } from "../../services/endpoints";
import { useToast } from "../../app/providers/ToastProvider";
import {
  Button,
  Card,
  ErrorState,
  FormField,
  Input,
  LoadingSkeleton,
} from "../../components/ui/DesignSystem";
import { extractApiErrorMessage, formatDateTime } from "../../utils/format";

export function SystemSettingsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const settingsQ = useQuery({
    queryKey: ["settings"],
    queryFn: settingsApi.list,
  });
  const transitionsQ = useQuery({
    queryKey: ["settings", "transitions"],
    queryFn: settingsApi.listTransitions,
  });
  const auditQ = useQuery({
    queryKey: ["audit"],
    queryFn: () => auditApi.list({ limit: 50 }),
  });

  const [officeName, setOfficeName] = useState("");
  const [demoDate, setDemoDate] = useState("");
  const [savingSetting, setSavingSetting] = useState(false);

  useEffect(() => {
    const list = settingsQ.data ?? [];
    const office = list.find((s) => s.key === "office_profile");
    if (office && typeof office.value_json.office_name === "string") {
      setOfficeName(office.value_json.office_name);
    }
    const demo = list.find((s) => s.key === "demo_reference_date");
    if (demo && typeof demo.value_json.iso_date === "string") {
      setDemoDate(demo.value_json.iso_date.slice(0, 10));
    } else {
      setDemoDate("");
    }
  }, [settingsQ.data]);

  const handleSaveOffice = async () => {
    setSavingSetting(true);
    try {
      await settingsApi.upsert(
        "office_profile",
        { office_name: officeName, ai_assistance_enabled: true },
        "Administrative office display configuration"
      );
      showToast("Office profile saved", "success");
      queryClient.invalidateQueries({ queryKey: ["settings"] });
    } catch (err) {
      showToast("Save failed", "error", extractApiErrorMessage(err));
    } finally {
      setSavingSetting(false);
    }
  };

  const handleSaveDemoDate = async (clear = false) => {
    setSavingSetting(true);
    try {
      const isoVal = !clear && demoDate ? `${demoDate}T12:00:00+00:00` : null;
      await settingsApi.upsert(
        "demo_reference_date",
        { iso_date: isoVal, enabled: Boolean(isoVal) },
        "Controlled evaluation timestamp for demonstration timeline"
      );
      if (clear) setDemoDate("");
      showToast(
        clear ? "Switched to live calendar date" : "Evaluation reference date updated",
        "success"
      );
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["petitions"] });
    } catch (err) {
      showToast("Update failed", "error", extractApiErrorMessage(err));
    } finally {
      setSavingSetting(false);
    }
  };

  const handleToggleTransition = async (
    id: string,
    allowed_roles: string[],
    requires_remark: boolean,
    active: boolean
  ) => {
    try {
      await settingsApi.updateTransition(id, {
        allowed_roles,
        requires_remark,
        active: !active,
      });
      showToast("Workflow rule updated", "success");
      queryClient.invalidateQueries({ queryKey: ["settings", "transitions"] });
    } catch (err) {
      showToast("Update failed", "error", extractApiErrorMessage(err));
    }
  };

  if (settingsQ.isLoading || transitionsQ.isLoading) return <LoadingSkeleton rows={6} />;
  if (settingsQ.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(settingsQ.error)}
        onRetry={() => settingsQ.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#172033]">System Settings &amp; Audit Records</h1>
        <p className="text-xs text-[#64748B]">
          Configure office parameters, workflow transitions, evaluation date, and inspect audit logs.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Office Configuration">
          <div className="space-y-4">
            <FormField label="Administrative Office Name">
              <Input
                value={officeName}
                onChange={(e) => setOfficeName(e.target.value)}
                placeholder="District Petition Facilitation Office"
              />
            </FormField>
            <Button size="sm" onClick={handleSaveOffice} loading={savingSetting}>
              Save Office Profile
            </Button>
          </div>
        </Card>

        <Card
          title="Demo Evaluation Reference Date"
          subtitle="Allows deterministic Day 9 evaluation (8 elapsed days for JS-2026-000042)"
        >
          <div className="space-y-4">
            <FormField label="Evaluation Reference Date (Leave empty for live clock)">
              <Input
                type="date"
                value={demoDate}
                onChange={(e) => setDemoDate(e.target.value)}
              />
            </FormField>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => handleSaveDemoDate(false)} loading={savingSetting}>
                Apply Reference Date
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleSaveDemoDate(true)}
                loading={savingSetting}
              >
                Use Real System Clock
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <Card
        title="Workflow Status Transitions"
        subtitle="Control permitted state transitions enforced server-side"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[#64748B]">
              <tr>
                <th className="py-2 pr-3 font-semibold">From Status</th>
                <th className="py-2 pr-3 font-semibold">To Status</th>
                <th className="py-2 pr-3 font-semibold">Permitted Roles</th>
                <th className="py-2 pr-3 font-semibold">Remark Required</th>
                <th className="py-2 pr-3 font-semibold">State</th>
                <th className="py-2 font-semibold text-right">Toggle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(transitionsQ.data ?? []).map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-3 font-medium text-[#172033]">{t.from_status}</td>
                  <td className="py-2.5 pr-3 font-medium text-[#2563EB]">{t.to_status}</td>
                  <td className="py-2.5 pr-3 text-[#64748B]">{t.allowed_roles.join(", ")}</td>
                  <td className="py-2.5 pr-3">{t.requires_remark ? "Yes" : "No"}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        t.active ? "bg-green-50 text-[#16A34A]" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {t.active ? "Enabled" : "Disabled"}
                    </span>
                  </td>
                  <td className="py-2.5 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        handleToggleTransition(t.id, t.allowed_roles, t.requires_remark, t.active)
                      }
                    >
                      {t.active ? "Disable" : "Enable"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        title="Recent Audit Trail"
        subtitle="Immutable administrative and security event log (last 50 entries)"
      >
        {auditQ.isLoading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[#64748B]">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Timestamp</th>
                  <th className="py-2 pr-3 font-semibold">Actor</th>
                  <th className="py-2 pr-3 font-semibold">Action</th>
                  <th className="py-2 pr-3 font-semibold">Entity</th>
                  <th className="py-2 font-semibold">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(auditQ.data ?? []).map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 pr-3 text-[#64748B] whitespace-nowrap">
                      {formatDateTime(ev.occurred_at)}
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-[#172033]">
                      {ev.actor_name || "System"}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#142B4A]">
                      {ev.action}
                    </td>
                    <td className="py-2.5 pr-3 text-[#64748B]">
                      {ev.entity_type} ({ev.entity_id.slice(0, 8)}…)
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-[#64748B] max-w-md truncate">
                      {JSON.stringify(ev.metadata_json)}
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
