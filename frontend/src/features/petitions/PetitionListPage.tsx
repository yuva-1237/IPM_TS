import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Download, RotateCcw, Search } from "lucide-react";
import { useAuth } from "../../app/providers/AuthProvider";
import { useToast } from "../../app/providers/ToastProvider";
import {
  categoriesApi,
  dashboardApi,
  petitionsApi,
  reportsApi,
} from "../../services/endpoints";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingSkeleton,
  Pagination,
  PriorityBadge,
  Select,
  StatusBadge,
} from "../../components/ui/DesignSystem";
import { extractApiErrorMessage, formatDate, formatDateTime } from "../../utils/format";

const STATUSES = [
  "Registered",
  "Under Review",
  "Assigned",
  "Under Enquiry",
  "Awaiting Documents",
  "Ready for Closure",
  "Resolved",
  "Rejected",
];

export function PetitionListPage({ defaultOverdue }: { defaultOverdue?: boolean }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [searchInput, setSearchInput] = useState(searchParams.get("search") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(searchInput);
  const [status, setStatus] = useState(searchParams.get("status") || "");
  const [categoryId, setCategoryId] = useState(searchParams.get("category_id") || "");
  const [officialId, setOfficialId] = useState(searchParams.get("official_id") || "");
  const [priority, setPriority] = useState(searchParams.get("priority") || "");
  const [overdueOnly, setOverdueOnly] = useState(
    defaultOverdue || searchParams.get("overdue") === "true"
  );
  const [minPendingDays, setMinPendingDays] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [sortBy, setSortBy] = useState("registered_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const categoriesQ = useQuery({
    queryKey: ["categories"],
    queryFn: () => categoriesApi.list(false),
  });

  const officialsQ = useQuery({
    queryKey: ["dashboard", "workload"],
    queryFn: dashboardApi.workload,
  });

  const petitionsQ = useQuery({
    queryKey: [
      "petitions",
      {
        debouncedSearch,
        status,
        categoryId,
        officialId,
        priority,
        overdueOnly,
        minPendingDays,
        dateFrom,
        sortBy,
        sortOrder,
        page,
      },
    ],
    queryFn: () =>
      petitionsApi.list({
        search: debouncedSearch || undefined,
        status: status || undefined,
        category_id: categoryId || undefined,
        official_id: officialId || undefined,
        priority: priority || undefined,
        overdue: overdueOnly ? true : undefined,
        min_pending_days: minPendingDays ? Number(minPendingDays) : undefined,
        date_from: dateFrom ? `${dateFrom}T00:00:00Z` : undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 12,
      }),
  });

  const handleReset = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setStatus("");
    setCategoryId("");
    setOfficialId("");
    setPriority("");
    setOverdueOnly(false);
    setMinPendingDays("");
    setDateFrom("");
    setSortBy("registered_at");
    setSortOrder("desc");
    setPage(1);
  };

  const handleExportCsv = async () => {
    try {
      const blob = await reportsApi.exportCsv({
        category_id: categoryId || undefined,
        status: status || undefined,
        date_from: dateFrom ? `${dateFrom}T00:00:00Z` : undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "janaseva-petitions.csv";
      a.click();
      URL.revokeObjectURL(url);
      showToast("CSV report exported", "success");
    } catch (err) {
      showToast("Export failed", "error", extractApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#172033]">
            {user?.role === "concerned_official" ? "My Assigned Petitions" : "Petition Records"}
          </h1>
          <p className="text-xs text-[#64748B]">
            Search, filter, and inspect administrative progress with real-time pending age indicators.
          </p>
        </div>
        {(user?.role === "administrator" || user?.role === "office_staff") && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
            <Link to="/register">
              <Button size="sm">Register Petition</Button>
            </Link>
          </div>
        )}
      </div>

      {/* Filters */}
      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              aria-label="Search petitions"
              placeholder="Search reference ID, petitioner, subject, location, official..."
              className="pl-9"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <Select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by category"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Categories</option>
            {(categoriesQ.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          {user?.role !== "concerned_official" && (
            <Select
              aria-label="Filter by official"
              value={officialId}
              onChange={(e) => {
                setOfficialId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Officials</option>
              {(officialsQ.data ?? []).map((o) => (
                <option key={o.official_id} value={o.official_id}>
                  {o.official_name}
                </option>
              ))}
            </Select>
          )}

          <Select
            aria-label="Filter by priority"
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Priorities</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Normal">Normal</option>
            <option value="Low">Low</option>
          </Select>

          <Input
            type="number"
            min={0}
            placeholder="Min pending days"
            value={minPendingDays}
            onChange={(e) => {
              setMinPendingDays(e.target.value);
              setPage(1);
            }}
          />

          <Input
            type="date"
            aria-label="Registered from date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#172033]">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => {
                  setOverdueOnly(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-slate-300 text-[#2563EB]"
              />
              Overdue cases only
            </label>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#64748B]">Sort by:</span>
              <Select
                className="w-40 py-1 text-xs"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="registered_at">Registration Date</option>
                <option value="pending_days">Pending Days</option>
                <option value="updated_at">Last Updated</option>
                <option value="reference_number">Reference ID</option>
              </Select>
              <Select
                className="w-28 py-1 text-xs"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
              >
                <option value="desc">Desc</option>
                <option value="asc">Asc</option>
              </Select>
            </div>
          </div>

          <Button variant="ghost" size="sm" onClick={handleReset}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset Filters
          </Button>
        </div>
      </Card>

      {/* Data Table */}
      <Card>
        {petitionsQ.isLoading ? (
          <LoadingSkeleton rows={6} />
        ) : petitionsQ.isError ? (
          <ErrorState
            message={extractApiErrorMessage(petitionsQ.error)}
            onRetry={() => petitionsQ.refetch()}
          />
        ) : !petitionsQ.data?.items.length ? (
          <EmptyState
            title="No matching petitions found"
            description="Adjust your search query or filters to locate citizen petition records."
            action={
              <Button variant="outline" size="sm" onClick={handleReset}>
                Clear Filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[#64748B]">
                  <tr>
                    <th className="py-2.5 pr-3 font-semibold">Reference ID</th>
                    <th className="py-2.5 pr-3 font-semibold">Petitioner</th>
                    <th className="py-2.5 pr-3 font-semibold">Subject</th>
                    <th className="py-2.5 pr-3 font-semibold">Category</th>
                    <th className="py-2.5 pr-3 font-semibold">Registered</th>
                    <th className="py-2.5 pr-3 font-semibold">Assigned Official</th>
                    <th className="py-2.5 pr-3 font-semibold">Status</th>
                    <th className="py-2.5 pr-3 font-semibold">Pending</th>
                    <th className="py-2.5 pr-3 font-semibold">Priority</th>
                    <th className="py-2.5 pr-3 font-semibold">Last Updated</th>
                    <th className="py-2.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {petitionsQ.data.items.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 font-semibold text-[#2563EB] whitespace-nowrap">
                        <Link to={`/petitions/${p.id}`} className="hover:underline">
                          {p.reference_number}
                        </Link>
                      </td>
                      <td className="py-3 pr-3 font-medium text-[#172033]">
                        <div>{p.petitioner_name}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {p.taluk}, {p.district}
                        </div>
                      </td>
                      <td className="py-3 pr-3 max-w-[210px] truncate text-[#172033]">
                        {p.subject}
                      </td>
                      <td className="py-3 pr-3 text-[#64748B] whitespace-nowrap">
                        {p.category_name}
                      </td>
                      <td className="py-3 pr-3 text-[#64748B] whitespace-nowrap">
                        {formatDate(p.registered_at)}
                      </td>
                      <td className="py-3 pr-3 text-[#172033]">
                        {p.assigned_official_name || (
                          <span className="text-[#64748B] italic">Unassigned</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            p.is_overdue ? "text-[#DC2626]" : "text-[#172033]"
                          }`}
                        >
                          {p.pending_days}d
                        </span>
                        {p.is_overdue && (
                          <span className="ml-1.5 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-[#DC2626]">
                            OVERDUE
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <PriorityBadge priority={p.priority} />
                      </td>
                      <td className="py-3 pr-3 text-[#64748B] whitespace-nowrap">
                        {formatDateTime(p.updated_at)}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <Link
                          to={`/petitions/${p.id}`}
                          className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-[#142B4A] hover:bg-slate-100"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              page={petitionsQ.data.page}
              totalPages={petitionsQ.data.total_pages}
              total={petitionsQ.data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>
    </div>
  );
}
