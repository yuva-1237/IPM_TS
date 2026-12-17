import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "../../app/providers/AuthProvider";
import { useToast } from "../../app/providers/ToastProvider";
import { authApi } from "../../services/endpoints";
import { Button, Card, FormField, Input } from "../../components/ui/DesignSystem";
import { extractApiErrorMessage, formatDate, formatRoleLabel } from "../../utils/format";

const pwSchema = z
  .object({
    current_password: z.string().min(6, "Enter your current password"),
    new_password: z.string().min(8, "New password must be at least 8 characters"),
    confirm_password: z.string().min(8, "Confirm your new password"),
  })
  .refine((v) => v.new_password === v.confirm_password, {
    message: "New passwords do not match",
    path: ["confirm_password"],
  });

export function ProfileSettingsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof pwSchema>>({
    resolver: zodResolver(pwSchema),
  });

  const onSubmit = async (values: z.infer<typeof pwSchema>) => {
    try {
      const resp = await authApi.changePassword(values.current_password, values.new_password);
      showToast("Password updated", "success", resp.message);
      reset();
    } catch (err) {
      showToast("Password update failed", "error", extractApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold text-[#172033]">Profile &amp; Account Security</h1>
        <p className="text-xs text-[#64748B]">
          View your assigned role details and update your account password.
        </p>
      </div>

      <Card title="Account Details">
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
          <div>
            <dt className="text-[#64748B]">Full Name</dt>
            <dd className="mt-0.5 text-sm font-semibold text-[#172033]">{user?.name}</dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Official Email</dt>
            <dd className="mt-0.5 text-sm font-semibold text-[#172033]">{user?.email}</dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Assigned Role</dt>
            <dd className="mt-0.5 text-sm font-semibold text-[#142B4A]">
              {user ? formatRoleLabel(user.role) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Department &amp; Designation</dt>
            <dd className="mt-0.5 text-sm font-semibold text-[#172033]">
              {[user?.designation, user?.department].filter(Boolean).join(" • ") || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Account Created</dt>
            <dd className="mt-0.5 text-sm font-medium text-[#172033]">
              {formatDate(user?.created_at)}
            </dd>
          </div>
        </dl>
      </Card>

      <Card title="Change Password">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 max-w-md" noValidate>
          <FormField
            label="Current Password"
            error={errors.current_password?.message}
            required
          >
            <Input type="password" {...register("current_password")} />
          </FormField>
          <FormField label="New Password" error={errors.new_password?.message} required>
            <Input type="password" {...register("new_password")} />
          </FormField>
          <FormField
            label="Confirm New Password"
            error={errors.confirm_password?.message}
            required
          >
            <Input type="password" {...register("confirm_password")} />
          </FormField>
          <Button type="submit" loading={isSubmitting}>
            Update Password
          </Button>
        </form>
      </Card>
    </div>
  );
}
