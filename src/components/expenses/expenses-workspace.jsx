"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRight,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  Info,
  Loader2,
  Plus,
  Receipt,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/empty-state";
import { BUDGET_CATEGORIES, CURRENCIES } from "@/lib/constants";
import { computeGreedySettlements, computeMemberBalances } from "@/lib/expense-splitting";
import { downloadExpensesPdf } from "@/lib/export-pdf";
import { formatMoney } from "@/lib/money";

export function ExpensesWorkspace({
  trip,
  initialExpenses,
  initialSettlements,
  members,
  currentUserId,
  canEdit,
}) {
  const router = useRouter();
  const [expenses, setExpenses] = useState(initialExpenses);
  const [settlements, setSettlements] = useState(initialSettlements);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [memberFilter, setMemberFilter] = useState("ALL");

  // New Expense Dialog
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(trip.currency);
  const [exchangeRate, setExchangeRate] = useState("1");
  const [category, setCategory] = useState("FOOD");
  const [paidById, setPaidById] = useState(currentUserId);
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split("T")[0]);
  const [receiptUrl, setReceiptUrl] = useState("");
  const [isShared, setIsShared] = useState(true);
  const [splitMethod, setSplitMethod] = useState("EQUAL");
  const [selectedParticipants, setSelectedParticipants] = useState(() =>
    members.map((m) => m.userId)
  );
  const [customSplitValues, setCustomSplitValues] = useState({});

  const balances = useMemo(
    () => computeMemberBalances({ members, expenses, settlements }),
    [members, expenses, settlements]
  );

  const suggestedSettlements = useMemo(
    () => computeGreedySettlements(balances),
    [balances]
  );

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (categoryFilter !== "ALL" && e.category !== categoryFilter) return false;
      if (memberFilter !== "ALL" && e.paidById !== memberFilter) return false;
      return true;
    });
  }, [expenses, categoryFilter, memberFilter]);

  function toggleParticipant(userId) {
    setSelectedParticipants((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  async function handleReceiptUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", `receipts/${trip.id}`);
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Receipt upload failed");
        return;
      }
      setReceiptUrl(json.data.url);
      toast.success("Receipt attached!");
    } finally {
      setUploadingReceipt(false);
    }
  }

  async function handleAddExpense(e) {
    e.preventDefault();
    if (isShared && selectedParticipants.length === 0) {
      toast.error("Select at least one participant to split with.");
      return;
    }

    setSaving(true);
    try {
      const participants = (isShared ? selectedParticipants : [paidById]).map((uid) => ({
        userId: uid,
        value: Number(customSplitValues[uid] ?? (splitMethod === "SHARES" ? 1 : 0)),
      }));

      const res = await fetch(`/api/trips/${trip.id}/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          amount: Number(amount),
          currency,
          exchangeRate: currency === trip.currency ? 1 : Number(exchangeRate) || 1,
          category,
          paidById,
          expenseDate,
          receiptUrl: receiptUrl || null,
          splitMethod,
          isShared,
          participants,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to save expense.");
        return;
      }

      setExpenses((prev) => [json.data.expense, ...prev]);
      setModalOpen(false);
      setTitle("");
      setAmount("");
      setReceiptUrl("");
      toast.success("Expense recorded!");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteExpense(expenseId) {
    if (!window.confirm("Remove this expense?")) return;
    const res = await fetch(`/api/trips/${trip.id}/expenses/${expenseId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error("Could not delete expense.");
      return;
    }
    setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
    toast.success("Expense removed.");
    router.refresh();
  }

  async function handleRecordSettlement(suggestion) {
    const res = await fetch(`/api/trips/${trip.id}/settlements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fromUserId: suggestion.fromUserId,
        toUserId: suggestion.toUserId,
        amount: suggestion.amount,
        confirmImmediately: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || "Could not record settlement.");
      return;
    }
    setSettlements((prev) => [json.data.settlement, ...prev]);
    toast.success("Settlement recorded!");
    router.refresh();
  }

  async function handleConfirmSettlement(settlementId) {
    const res = await fetch(`/api/trips/${trip.id}/settlements/${settlementId}`, {
      method: "PATCH",
    });
    if (!res.ok) {
      toast.error("Could not confirm settlement.");
      return;
    }
    setSettlements((prev) =>
      prev.map((s) => (s.id === settlementId ? { ...s, status: "CONFIRMED" } : s))
    );
    toast.success("Settlement confirmed!");
    router.refresh();
  }

  function exportCsv() {
    const rows = [
      ["Date", "Title", "Category", "Paid By", "Original Amount", "Currency", `Converted (${trip.currency})`, "Split Method"],
      ...filteredExpenses.map((e) => [
        new Date(e.expenseDate).toISOString().split("T")[0],
        `"${String(e.title).replace(/"/g, '""')}"`,
        e.category,
        `"${e.paidBy?.name || "Member"}"`,
        e.amount,
        e.currency,
        e.convertedAmount,
        e.splitMethod,
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tripcraft-expenses-${trip.id}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <div>
          <h2 className="font-display text-xl font-bold">Expenses &amp; Group Splitting</h2>
          <p className="text-sm text-muted-foreground">
            Split bills equally, by exact amounts, percentages, or shares with minimal settlements.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Button variant="outline" size="sm" onClick={exportCsv} className="gap-1.5">
            <FileSpreadsheet className="h-4 w-4" />
            Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => downloadExpensesPdf(trip, filteredExpenses, suggestedSettlements)}
            className="gap-1.5"
          >
            <FileDown className="h-4 w-4" />
            Export PDF
          </Button>
          {canEdit && (
            <Button size="sm" onClick={() => setModalOpen(true)} className="col-span-2 gap-1.5 sm:col-span-1">
              <Plus className="h-4 w-4" />
              Add Expense
            </Button>
          )}
        </div>
      </div>

      {/* Balances & Settlements Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Member Net Balances</CardTitle>
            <CardDescription>Net balance = Total paid − Total share owed</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {balances.map((b) => (
              <div
                key={b.userId}
                className="flex items-center justify-between rounded-xl border border-border p-3 text-sm"
              >
                <div>
                  <div className="font-medium">{b.name}</div>
                  <div className="text-xs text-muted-foreground">
                    Paid {formatMoney(b.totalPaid, trip.currency)} • Share{" "}
                    {formatMoney(b.totalOwed, trip.currency)}
                  </div>
                </div>
                <Badge
                  variant={
                    b.netBalance > 0.01 ? "success" : b.netBalance < -0.01 ? "destructive" : "muted"
                  }
                >
                  {b.netBalance > 0 ? "+" : ""}
                  {formatMoney(b.netBalance, trip.currency)}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Suggested Settlements</CardTitle>
            <CardDescription>
              Greedy matching minimizes total number of transfers. Ledger tracking only—no payment
              processing is performed here.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {suggestedSettlements.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/70 p-4 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                All group balances are settled!
              </div>
            ) : (
              suggestedSettlements.map((s, idx) => (
                <div
                  key={`${s.fromUserId}-${s.toUserId}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm"
                >
                  <div className="flex items-center gap-1.5">
                    <strong>{s.fromName}</strong>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                    <strong>{s.toName}</strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-primary">
                      {formatMoney(s.amount, trip.currency)}
                    </span>
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleRecordSettlement(s)}
                      >
                        Mark Settled
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}

            {settlements.length > 0 && (
              <div className="space-y-2 border-t border-border pt-3">
                <div className="text-xs font-semibold uppercase text-muted-foreground">
                  Settlement History
                </div>
                {settlements.slice(0, 5).map((st) => (
                  <div key={st.id} className="flex items-center justify-between text-xs">
                    <span>
                      {st.fromUser?.name} → {st.toUser?.name} (
                      {formatMoney(st.amount, st.currency)})
                    </span>
                    {st.status === "CONFIRMED" ? (
                      <Badge variant="success" className="text-[10px]">
                        <CheckCircle2 className="h-3 w-3" />
                        Confirmed
                      </Badge>
                    ) : (
                      canEdit && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 text-[11px]"
                          onClick={() => handleConfirmSettlement(st.id)}
                        >
                          Confirm
                        </Button>
                      )
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Filters & Expense List */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base">Recorded Expenses ({filteredExpenses.length})</CardTitle>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Categories</SelectItem>
                {BUDGET_CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={memberFilter} onValueChange={setMemberFilter}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue placeholder="Paid by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Members</SelectItem>
                {members.map((m) => (
                  <SelectItem key={m.userId} value={m.userId}>
                    {m.user?.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {filteredExpenses.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No expenses recorded"
              description="Log shared or personal trip expenses to track budgets and compute group splits."
            />
          ) : (
            <div className="space-y-3">
              {filteredExpenses.map((exp) => (
                <div
                  key={exp.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{exp.title}</span>
                      <Badge variant="outline">{exp.category}</Badge>
                      <Badge variant="secondary">{exp.splitMethod}</Badge>
                      {!exp.isShared && <Badge variant="muted">Personal</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Paid by <strong>{exp.paidBy?.name}</strong> on{" "}
                      {new Date(exp.expenseDate).toLocaleDateString()}
                      {exp.currency !== trip.currency &&
                        ` • Original: ${formatMoney(exp.amount, exp.currency)} (Rate: ${exp.exchangeRate})`}
                    </p>
                    {exp.receiptUrl && (
                      <a
                        href={exp.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block text-xs font-medium text-primary hover:underline"
                      >
                        View attached receipt →
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="font-display text-base font-bold text-primary">
                        {formatMoney(exp.convertedAmount, trip.currency)}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {exp.splits?.length || 1} participant(s)
                      </div>
                    </div>
                    {canEdit && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeleteExpense(exp.id)}
                        className="text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Expense Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Record Trip Expense</DialogTitle>
            <DialogDescription>
              Multi-currency expenses convert to {trip.currency} using the rate recorded below.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddExpense} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="expTitle">Expense Title *</Label>
                <Input
                  id="expTitle"
                  placeholder="e.g. Dinner at Old Manali"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BUDGET_CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="expAmount">Amount *</Label>
                <Input
                  id="expAmount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Currency</Label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="expDate">Date</Label>
                <Input
                  id="expDate"
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                />
              </div>
            </div>

            {currency !== trip.currency && (
              <div className="space-y-1.5 rounded-xl bg-muted/50 p-3">
                <Label htmlFor="fxRate" className="text-xs">
                  Exchange Rate (1 {currency} = ? {trip.currency})
                </Label>
                <Input
                  id="fxRate"
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  value={exchangeRate}
                  onChange={(e) => setExchangeRate(e.target.value)}
                />
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Paid By</Label>
                <Select value={paidById} onValueChange={setPaidById}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (
                      <SelectItem key={m.userId} value={m.userId}>
                        {m.user?.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Receipt Attachment</Label>
                <label className="flex h-11 min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border text-xs font-medium hover:bg-muted sm:h-10 sm:min-h-[40px]">
                  {uploadingReceipt ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  {receiptUrl ? "Receipt Attached ✓" : "Upload Receipt Image"}
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleReceiptUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <span className="text-sm font-medium">Shared group expense</span>
              <Switch checked={isShared} onCheckedChange={setIsShared} />
            </div>

            {isShared && (
              <div className="space-y-3 rounded-xl border border-border p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <Label className="text-xs">Split Method</Label>
                  <Select value={splitMethod} onValueChange={setSplitMethod}>
                    <SelectTrigger className="h-9 min-h-[38px] w-full text-xs sm:w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EQUAL">Equal Split</SelectItem>
                      <SelectItem value="EXACT">Exact Amounts</SelectItem>
                      <SelectItem value="PERCENTAGE">Percentages (%)</SelectItem>
                      <SelectItem value="SHARES">Shares</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="max-h-40 space-y-2.5 overflow-y-auto">
                  {members.map((m) => {
                    const checked = selectedParticipants.includes(m.userId);
                    return (
                      <div key={m.userId} className="flex items-center justify-between gap-2 text-xs">
                        <label className="flex min-h-[36px] items-center gap-2">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleParticipant(m.userId)}
                          />
                          <span>{m.user?.name}</span>
                        </label>
                        {checked && splitMethod !== "EQUAL" && (
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            className="h-9 min-h-[36px] w-24 text-sm"
                            placeholder={
                              splitMethod === "PERCENTAGE"
                                ? "%"
                                : splitMethod === "SHARES"
                                  ? "Shares"
                                  : "Amount"
                            }
                            value={customSplitValues[m.userId] ?? ""}
                            onChange={(e) =>
                              setCustomSplitValues((prev) => ({
                                ...prev,
                                [m.userId]: e.target.value,
                              }))
                            }
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Info className="h-3 w-3" />
                  Server validates decimal sums before saving.
                </p>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Expense"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
