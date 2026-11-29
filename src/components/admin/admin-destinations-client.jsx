"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function AdminDestinationsClient({ initialDestinations }) {
  const [destinations, setDestinations] = useState(initialDestinations);
  const [form, setForm] = useState({
    name: "",
    country: "",
    summary: "",
    description: "",
    coverImage: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
    latitude: "20.5937",
    longitude: "78.9629",
    bestSeason: "October – March",
    avgDailyCostLow: "2000",
    avgDailyCostMid: "5000",
    avgDailyCostHigh: "12000",
  });
  const [creating, setCreating] = useState(false);

  async function handleCreate(e) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/admin/destinations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not create destination.");
        return;
      }
      setDestinations((prev) => [json.data.destination, ...prev]);
      toast.success("Destination added to catalog.");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm("Remove destination from catalog?")) return;
    const res = await fetch(`/api/admin/destinations?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setDestinations((prev) => prev.filter((d) => d.id !== id));
      toast.success("Destination deleted.");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Curated Destination</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label>Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Country</Label>
              <Input
                value={form.country}
                onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label>Latitude</Label>
                <Input
                  type="number"
                  step="any"
                  value={form.latitude}
                  onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Longitude</Label>
                <Input
                  type="number"
                  step="any"
                  value={form.longitude}
                  onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))}
                  required
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Best Season</Label>
              <Input
                value={form.bestSeason}
                onChange={(e) => setForm((f) => ({ ...f, bestSeason: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Summary</Label>
              <Input
                value={form.summary}
                onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                required
              />
            </div>
            <Button type="submit" disabled={creating} className="w-full gap-1.5">
              <Plus className="h-4 w-4" />
              {creating ? "Saving..." : "Create Destination"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="text-base">Catalog Destinations ({destinations.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {destinations.map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm"
            >
              <div>
                <div className="font-semibold">
                  {d.name}, {d.country}
                </div>
                <div className="text-xs text-muted-foreground">
                  {d.slug} • {d.bestSeason}
                </div>
              </div>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => handleDelete(d.id)}
                className="text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
