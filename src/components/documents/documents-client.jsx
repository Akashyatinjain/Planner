"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Download, FileText, FolderOpen, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/empty-state";

export function DocumentsClient({ tripId, initialDocuments, canEdit }) {
  const [documents, setDocuments] = useState(initialDocuments);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("TICKET");
  const [uploading, setUploading] = useState(false);

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", `documents/${tripId}`);

      const uploadRes = await fetch("/api/upload", { method: "POST", body: formData });
      const uploadJson = await uploadRes.json();
      if (!uploadRes.ok) {
        toast.error(uploadJson.error || "Upload failed");
        return;
      }

      const saveRes = await fetch(`/api/trips/${tripId}/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || file.name,
          category,
          fileUrl: uploadJson.data.url,
          fileType: file.type || "application/octet-stream",
          fileSizeBytes: file.size,
          publicId: uploadJson.data.publicId,
        }),
      });
      const saveJson = await saveRes.json();
      if (!saveRes.ok) {
        toast.error(saveJson.error || "Could not save document record.");
        return;
      }

      setDocuments((prev) => [saveJson.data.document, ...prev]);
      setTitle("");
      toast.success("Document uploaded!");
    } finally {
      setUploading(false);
    }
  }

  async function deleteDoc(docId) {
    if (!window.confirm("Delete this document permanently?")) return;
    const res = await fetch(`/api/trips/${tripId}/documents/${docId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      toast.success("Document deleted.");
    } else {
      toast.error("Failed to delete document.");
    }
  }

  return (
    <div className="space-y-6">
      {canEdit && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Upload Trip Document</CardTitle>
            <CardDescription>
              Store boarding passes, hotel confirmations, travel insurance, and ID scans securely
              for trip members (PDF or image up to 5 MB).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3 sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="docTitle">Document Label</Label>
              <Input
                id="docTitle"
                placeholder="e.g. Return Flight Ticket"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="TICKET">Tickets &amp; Passes</SelectItem>
                  <SelectItem value="HOTEL">Accommodation Booking</SelectItem>
                  <SelectItem value="VISA_ID">Visa / ID Copy</SelectItem>
                  <SelectItem value="INSURANCE">Insurance</SelectItem>
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <label className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary-hover">
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {uploading ? "Uploading..." : "Choose & Upload File"}
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={handleFileUpload}
                className="hidden"
                disabled={uploading}
              />
            </label>
          </CardContent>
        </Card>
      )}

      {documents.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No trip documents yet"
          description="Upload tickets, hotel vouchers, or confirmations so collaborators can access them offline or on the road."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {documents.map((doc) => (
            <Card key={doc.id}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-primary dark:bg-emerald-950/60">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-sm">{doc.title}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {Math.max(1, Math.round(doc.fileSizeBytes / 1024))} KB •{" "}
                        {doc.uploadedBy?.name}
                      </div>
                    </div>
                  </div>
                  <Badge variant="outline">{doc.category}</Badge>
                </div>

                <div className="flex items-center justify-between border-t border-border pt-3">
                  <Button asChild size="sm" variant="outline" className="gap-1.5">
                    <a href={doc.fileUrl} target="_blank" rel="noreferrer">
                      <Download className="h-3.5 w-3.5" />
                      Open / Download
                    </a>
                  </Button>
                  {canEdit && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => deleteDoc(doc.id)}
                      className="text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
