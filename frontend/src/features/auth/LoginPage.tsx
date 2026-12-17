import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Lock, Mail, ShieldCheck } from "lucide-react";
import { useAuth } from "../../app/providers/AuthProvider";
import { useToast } from "../../app/providers/ToastProvider";
import { Button, FormField, Input } from "../../components/ui/DesignSystem";
import { extractApiErrorMessage } from "../../utils/format";

const loginSchema = z.object({
  email: z.string().email("Enter a valid official email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const user = await login(values.email, values.password);
      showToast(`Welcome back, ${user.name}`, "success");
      if (user.role === "concerned_official") {
        navigate("/official-dashboard", { replace: true });
      } else {
        navigate("/dashboard", { replace: true });
      }
    } catch (err) {
      setServerError(extractApiErrorMessage(err));
    }
  };

  const fillDemo = (email: string) => {
    setValue("email", email, { shouldValidate: true });
    setValue("password", "Janaseva@2026!", { shouldValidate: true });
  };

  return (
    <div className="min-h-screen bg-[#0B1930] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-md">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">JANASEVA AI</h1>
          <p className="mt-1 text-sm text-slate-300">
            Intelligent Petition Management &amp; Tracking System
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
          <h2 className="text-lg font-semibold text-[#172033]">Authorized Staff Sign In</h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Access is restricted to authorized administrative personnel.
          </p>

          {serverError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#DC2626]"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
            <FormField label="Official Email" error={errors.email?.message} required>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  type="email"
                  placeholder="name@janaseva.demo"
                  className="pl-9"
                  {...register("email")}
                />
              </div>
            </FormField>

            <FormField label="Password" error={errors.password?.message} required>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  type="password"
                  placeholder="Enter your password"
                  className="pl-9"
                  {...register("password")}
                />
              </div>
            </FormField>

            <div className="flex items-center justify-end">
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                Forgot password?
              </Link>
            </div>

            <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>
              Sign In to Workspace
            </Button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
              Demo Environment Quick Fill (Fictional Accounts)
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo("admin@janaseva.demo")}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50"
              >
                <span className="block font-semibold text-[#142B4A]">Administrator</span>
                <span className="block truncate text-[10px] text-[#64748B]">admin@janaseva.demo</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo("staff1@janaseva.demo")}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50"
              >
                <span className="block font-semibold text-[#142B4A]">Office Staff</span>
                <span className="block truncate text-[10px] text-[#64748B]">staff1@janaseva.demo</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo("official.a@janaseva.demo")}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50"
              >
                <span className="block font-semibold text-[#142B4A]">Officer A</span>
                <span className="block truncate text-[10px] text-[#64748B]">official.a@janaseva.demo</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo("official.b@janaseva.demo")}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-left text-xs hover:bg-slate-50"
              >
                <span className="block font-semibold text-[#142B4A]">Officer B</span>
                <span className="block truncate text-[10px] text-[#64748B]">official.b@janaseva.demo</span>
              </button>
            </div>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          TEAM YUVA • Smart Governance &amp; Public Services Prototype (Fictional Data Only)
        </p>
      </div>
    </div>
  );
}
