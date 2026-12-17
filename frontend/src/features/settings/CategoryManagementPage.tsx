import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FolderPlus } from "lucide-react";
import { categoriesApi } from "../../services/endpoints";
import { useToast } from "../../app/providers/ToastProvider";
import {
  Button,
  Card,
  ErrorState,
  FormField,
  Input,
  LoadingSkeleton,
  Modal,
  Textarea,
} from "../../components/ui/DesignSystem";
import type { Category } from "../../types";
import { extractApiErrorMessage } from "../../utils/format";

const catSchema = z.object({
  name: z.string().min(2, "Category name is required"),
  description: z.string().optional(),
  pending_threshold_days: z.coerce.number().int().min(1).max(365),
});

export function CategoryManagementPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);

  const catsQ = useQuery({
    queryKey: ["categories", "all"],
    queryFn: () => categoriesApi.list(false),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof catSchema>>({
    resolver: zodResolver(catSchema),
    defaultValues: { pending_threshold_days: 15 },
  });

  const openCreate = () => {
    setEditing(null);
    reset({ name: "", description: "", pending_threshold_days: 15 });
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    reset({
      name: cat.name,
      description: cat.description || "",
      pending_threshold_days: cat.pending_threshold_days,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: z.infer<typeof catSchema>) => {
    try {
      if (editing) {
        await categoriesApi.update(editing.id, values);
        showToast("Category updated", "success", values.name);
      } else {
        await categoriesApi.create(values);
        showToast("Category created", "success", values.name);
      }
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err) {
      showToast("Save failed", "error", extractApiErrorMessage(err));
    }
  };

  const toggleActive = async (cat: Category) => {
    try {
      await categoriesApi.update(cat.id, { active: !cat.active });
      showToast(cat.active ? "Category deactivated" : "Category activated", "info", cat.name);
      queryClient.invalidateQueries({ queryKey: ["categories"] });
    } catch (err) {
      showToast("Update failed", "error", extractApiErrorMessage(err));
    }
  };

  if (catsQ.isLoading) return <LoadingSkeleton rows={5} />;
  if (catsQ.isError) {
    return <ErrorState message={extractApiErrorMessage(catsQ.error)} onRetry={() => catsQ.refetch()} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#172033]">Category &amp; Pending Thresholds</h1>
          <p className="text-xs text-[#64748B]">
            Configure administrative petition categories and SLA pending-day thresholds.
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <FolderPlus className="h-4 w-4" /> Add Category
        </Button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-[#64748B]">
              <tr>
                <th className="py-2.5 pr-3 font-semibold">Category Name</th>
                <th className="py-2.5 pr-3 font-semibold">Description</th>
                <th className="py-2.5 pr-3 font-semibold">Overdue Threshold</th>
                <th className="py-2.5 pr-3 font-semibold">Status</th>
                <th className="py-2.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(catsQ.data ?? []).map((cat) => (
                <tr key={cat.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-3 font-semibold text-[#172033]">{cat.name}</td>
                  <td className="py-3 pr-3 text-[#64748B] max-w-md">{cat.description || "—"}</td>
                  <td className="py-3 pr-3 font-semibold text-[#142B4A]">
                    {cat.pending_threshold_days} days
                  </td>
                  <td className="py-3 pr-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        cat.active ? "bg-green-50 text-[#16A34A]" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {cat.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="py-3 text-right space-x-2">
                    <Button size="sm" variant="outline" onClick={() => openEdit(cat)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => toggleActive(cat)}>
                      {cat.active ? "Disable" : "Enable"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Category" : "Create Petition Category"}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField label="Category Name" error={errors.name?.message} required>
            <Input placeholder="e.g. Land Records" {...register("name")} />
          </FormField>
          <FormField
            label="Pending Threshold (Days)"
            error={errors.pending_threshold_days?.message}
            required
          >
            <Input type="number" min={1} max={365} {...register("pending_threshold_days")} />
          </FormField>
          <FormField label="Description">
            <Textarea rows={2} placeholder="Scope of grievances under this category" {...register("description")} />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              Save Category
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
