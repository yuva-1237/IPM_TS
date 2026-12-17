import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { UserPlus } from "lucide-react";
import { usersApi } from "../../services/endpoints";
import { useAuth } from "../../app/providers/AuthProvider";
import { useToast } from "../../app/providers/ToastProvider";
import {
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  FormField,
  Input,
  LoadingSkeleton,
  Modal,
  Select,
} from "../../components/ui/DesignSystem";
import type { User } from "../../types";
import { extractApiErrorMessage, formatDate, formatRoleLabel } from "../../utils/format";

const createUserSchema = z.object({
  name: z.string().min(2, "Full name is required"),
  email: z.string().email("Valid email address required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  role: z.enum(["administrator", "office_staff", "concerned_official"]),
  department: z.string().optional(),
  designation: z.string().optional(),
});

export function UserManagementPage() {
  const { user: me } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState<User | null>(null);
  const [toggling, setToggling] = useState(false);

  const usersQ = useQuery({
    queryKey: ["users", "all"],
    queryFn: () => usersApi.list(),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof createUserSchema>>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { role: "concerned_official" },
  });

  const onCreateUser = async (values: z.infer<typeof createUserSchema>) => {
    try {
      await usersApi.create(values);
      showToast("User account created", "success", values.email);
      reset({ role: "concerned_official" });
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ["users"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard", "workload"] });
    } catch (err) {
      showToast("Failed to create user", "error", extractApiErrorMessage(err));
    }
  };

  const handleToggleActive = async (target: User) => {
    setToggling(true);
    try {
      if (target.active) {
        await usersApi.deactivate(target.id);
        showToast("Account deactivated", "info", target.email);
      } else {
        await usersApi.update(target.id, { active: true });
        showToast("Account reactivated", "success", target.email);
      }
      setConfirmDeactivate(null);
      queryClient.invalidateQueries({ queryKey: ["users"] });
    } catch (err) {
      showToast("Update failed", "error", extractApiErrorMessage(err));
    } finally {
      setToggling(false);
    }
  };

  if (usersQ.isLoading) return <LoadingSkeleton rows={6} />;
  if (usersQ.isError) {
    return <ErrorState message={extractApiErrorMessage(usersQ.error)} onRetry={() => usersQ.refetch()} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#172033]">User &amp; Role Management</h1>
          <p className="text-xs text-[#64748B]">
            Provision Administrator, Office Staff, and Concerned Official accounts.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <UserPlus className="h-4 w-4" /> Create User Account
        </Button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[#64748B]">
              <tr>
                <th className="py-2.5 pr-3 font-semibold">Name</th>
                <th className="py-2.5 pr-3 font-semibold">Email</th>
                <th className="py-2.5 pr-3 font-semibold">Role</th>
                <th className="py-2.5 pr-3 font-semibold">Department / Designation</th>
                <th className="py-2.5 pr-3 font-semibold">Status</th>
                <th className="py-2.5 pr-3 font-semibold">Created</th>
                <th className="py-2.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(usersQ.data ?? []).map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-3 font-semibold text-[#172033]">{u.name}</td>
                  <td className="py-3 pr-3 text-[#64748B]">{u.email}</td>
                  <td className="py-3 pr-3">
                    <span className="rounded bg-blue-50 px-2 py-0.5 font-medium text-[#142B4A]">
                      {formatRoleLabel(u.role)}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-[#64748B]">
                    {[u.designation, u.department].filter(Boolean).join(" • ") || "—"}
                  </td>
                  <td className="py-3 pr-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        u.active ? "bg-green-50 text-[#16A34A]" : "bg-red-50 text-[#DC2626]"
                      }`}
                    >
                      {u.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-[#64748B]">{formatDate(u.created_at)}</td>
                  <td className="py-3 text-right">
                    {u.id !== me?.id && (
                      <Button
                        size="sm"
                        variant={u.active ? "outline" : "secondary"}
                        onClick={() =>
                          u.active ? setConfirmDeactivate(u) : handleToggleActive(u)
                        }
                      >
                        {u.active ? "Deactivate" : "Reactivate"}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create User Account">
        <form onSubmit={handleSubmit(onCreateUser)} className="space-y-3.5" noValidate>
          <FormField label="Full Name" error={errors.name?.message} required>
            <Input placeholder="Officer / Staff name" {...register("name")} />
          </FormField>
          <FormField label="Email Address" error={errors.email?.message} required>
            <Input type="email" placeholder="official@janaseva.demo" {...register("email")} />
          </FormField>
          <FormField label="Initial Password" error={errors.password?.message} required>
            <Input type="password" placeholder="Minimum 8 characters" {...register("password")} />
          </FormField>
          <FormField label="Role" error={errors.role?.message} required>
            <Select {...register("role")}>
              <option value="concerned_official">Concerned Official</option>
              <option value="office_staff">Office Staff</option>
              <option value="administrator">Administrator</option>
            </Select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Department">
              <Input placeholder="e.g. Revenue" {...register("department")} />
            </FormField>
            <FormField label="Designation">
              <Input placeholder="e.g. Tahsildar" {...register("designation")} />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Create User
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDeactivate)}
        onClose={() => setConfirmDeactivate(null)}
        onConfirm={() => confirmDeactivate && handleToggleActive(confirmDeactivate)}
        loading={toggling}
        variant="danger"
        title="Deactivate User Account"
        description={`Deactivate ${confirmDeactivate?.name} (${confirmDeactivate?.email})? They will immediately lose sign-in access.`}
        confirmLabel="Deactivate"
      />
    </div>
  );
}
