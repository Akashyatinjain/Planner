"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function AdminUsersClient({ initialUsers }) {
  const [users, setUsers] = useState(initialUsers);
  const [q, setQ] = useState("");

  const filtered = users.filter((u) => {
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return `${u.name || ""} ${u.email}`.toLowerCase().includes(s);
  });

  async function toggleRole(user) {
    const nextRole = user.role === "ADMIN" ? "USER" : "ADMIN";
    const res = await fetch(`/api/admin/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: nextRole }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || "Failed to update role.");
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, role: nextRole } : u)));
    toast.success(`Role updated to ${nextRole}.`);
  }

  async function toggleDisabled(user) {
    const nextDisabled = !user.isDisabled;
    const res = await fetch(`/api/admin/users/${user.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDisabled: nextDisabled }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || "Action failed.");
      return;
    }
    setUsers((prev) =>
      prev.map((u) => (u.id === user.id ? { ...u, isDisabled: nextDisabled } : u))
    );
    toast.success(nextDisabled ? "User disabled." : "User re-enabled.");
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="text-base">User Management ({filtered.length})</CardTitle>
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name or email..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="pl-9"
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {filtered.map((u) => (
          <div
            key={u.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold">{u.name || "Unnamed"}</span>
                <Badge variant={u.role === "ADMIN" ? "default" : "outline"}>{u.role}</Badge>
                {u.isDisabled && <Badge variant="destructive">Disabled</Badge>}
              </div>
              <div className="text-xs text-muted-foreground">
                {u.email} • {u._count?.ownedTrips || 0} owned trips
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => toggleRole(u)}>
                Make {u.role === "ADMIN" ? "USER" : "ADMIN"}
              </Button>
              <Button
                size="sm"
                variant={u.isDisabled ? "secondary" : "destructive"}
                onClick={() => toggleDisabled(u)}
              >
                {u.isDisabled ? "Enable" : "Disable"}
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
