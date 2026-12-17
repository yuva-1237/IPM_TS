import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, KeyRound } from "lucide-react";
import { authApi } from "../../services/endpoints";
import { useToast } from "../../app/providers/ToastProvider";
import { Button, FormField, Input } from "../../components/ui/DesignSystem";
import { extractApiErrorMessage } from "../../utils/format";

const forgotSchema = z.object({
  email: z.string().email("Enter a valid email address"),
});

const resetSchema = z.object({
  token: z.string().min(16, "Enter the password reset token"),
  new_password: z.string().min(8, "New password must be at least 8 characters"),
});

export function ForgotPasswordPage() {
  const { showToast } = useToast();
  const [devToken, setDevToken] = useState<string | null>(null);
  const [requestDone, setRequestDone] = useState(false);

  const forgotForm = useForm<z.infer<typeof forgotSchema>>({
    resolver: zodResolver(forgotSchema),
  });
  const resetForm = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
  });

  const onRequestReset = async (values: z.infer<typeof forgotSchema>) => {
    try {
      const resp = await authApi.forgotPassword(values.email);
      setRequestDone(true);
      if (resp.dev_reset_token) {
        setDevToken(resp.dev_reset_token);
        resetForm.setValue("token", resp.dev_reset_token);
      }
      showToast("Reset request submitted", "info", resp.message);
    } catch (err) {
      showToast("Request failed", "error", extractApiErrorMessage(err));
    }
  };

  const onConfirmReset = async (values: z.infer<typeof resetSchema>) => {
    try {
      const resp = await authApi.resetPassword(values.token, values.new_password);
      showToast("Password reset", "success", resp.message);
      resetForm.reset();
    } catch (err) {
      showToast("Reset failed", "error", extractApiErrorMessage(err));
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1930] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
        <div className="flex items-center gap-2.5 text-[#142B4A]">
          <KeyRound className="h-5 w-5 text-[#2563EB]" />
          <h1 className="text-lg font-semibold">Password Recovery</h1>
        </div>
        <p className="mt-1 text-xs text-[#64748B]">
          Request a reset token or complete recovery using a verified token.
        </p>

        <form
          onSubmit={forgotForm.handleSubmit(onRequestReset)}
          className="mt-5 space-y-4"
          noValidate
        >
          <FormField
            label="Registered Email"
            error={forgotForm.formState.errors.email?.message}
            required
          >
            <Input
              type="email"
              placeholder="name@janaseva.demo"
              {...forgotForm.register("email")}
            />
          </FormField>
          <Button
            type="submit"
            className="w-full"
            loading={forgotForm.formState.isSubmitting}
          >
            Request Password Reset
          </Button>
        </form>

        {requestDone && (
          <div className="mt-5 border-t border-slate-100 pt-5">
            {devToken && (
              <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-[#142B4A]">
                <p className="font-semibold">Development Reset Token Issued:</p>
                <p className="mt-1 break-all font-mono text-[11px]">{devToken}</p>
              </div>
            )}
            <form
              onSubmit={resetForm.handleSubmit(onConfirmReset)}
              className="space-y-3"
              noValidate
            >
              <FormField
                label="Reset Token"
                error={resetForm.formState.errors.token?.message}
                required
              >
                <Input placeholder="Paste reset token" {...resetForm.register("token")} />
              </FormField>
              <FormField
                label="New Password"
                error={resetForm.formState.errors.new_password?.message}
                required
              >
                <Input
                  type="password"
                  placeholder="Minimum 8 characters"
                  {...resetForm.register("new_password")}
                />
              </FormField>
              <Button
                type="submit"
                variant="secondary"
                className="w-full"
                loading={resetForm.formState.isSubmitting}
              >
                Complete Password Reset
              </Button>
            </form>
          </div>
        )}

        <div className="mt-6 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
