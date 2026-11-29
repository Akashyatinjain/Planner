"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function AdminSettingsClient({ initialSettings }) {
  const [defaultProvider, setDefaultProvider] = useState(
    initialSettings.defaultAiProvider || "gemini"
  );
  const [rateLimitPerMin, setRateLimitPerMin] = useState(
    String(initialSettings.apiRateLimitPerMin ?? 60)
  );
  const [allowPublicSignups, setAllowPublicSignups] = useState(
    initialSettings.allowPublicSignups ?? true
  );
  const [saving, setSaving] = useState(false);

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settings: {
            defaultAiProvider: defaultProvider,
            apiRateLimitPerMin: Number(rateLimitPerMin) || 60,
            allowPublicSignups,
          },
        }),
      });
      if (!res.ok) {
        toast.error("Failed to save system settings.");
        return;
      }
      toast.success("System settings saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Platform Configuration</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="space-y-4 max-w-lg">
          <div className="space-y-1.5">
            <Label htmlFor="aiProv">Default AI Provider Label</Label>
            <Input
              id="aiProv"
              value={defaultProvider}
              onChange={(e) => setDefaultProvider(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rateLim">API Rate Limit (req/min)</Label>
            <Input
              id="rateLim"
              type="number"
              value={rateLimitPerMin}
              onChange={(e) => setRateLimitPerMin(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-border p-3">
            <span className="text-sm font-medium">Allow new user registrations</span>
            <Switch
              checked={allowPublicSignups}
              onCheckedChange={setAllowPublicSignups}
            />
          </div>
          <Button type="submit" disabled={saving} className="gap-1.5">
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save System Settings"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
