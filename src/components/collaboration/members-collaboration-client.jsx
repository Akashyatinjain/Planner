"use client";

import { apiAction } from "@/lib/api-action";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CheckSquare,
  Copy,
  History,
  Link2,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTripRealtime } from "@/lib/use-trip-realtime";
import { getInitials } from "@/lib/utils";

export function MembersCollaborationClient({
  trip,
  initialMembers,
  initialInvitations,
  initialComments,
  initialVotes,
  initialPacking,
  initialNotes,
  initialAuditLogs,
  activities,
  currentUser,
  realtimeEnabled,
  role,
}) {
  const router = useRouter();
  const isOwner = role === "OWNER";
  const canEdit = role === "OWNER" || role === "EDITOR";

  const [members, setMembers] = useState(initialMembers);
  const [invitations, setInvitations] = useState(initialInvitations);
  const [comments, setComments] = useState(initialComments);
  const [votes, setVotes] = useState(initialVotes);
  const [packing, setPacking] = useState(initialPacking);
  const [notes, setNotes] = useState(initialNotes);

  // Invite form
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("EDITOR");
  const [inviting, setInviting] = useState(false);

  // Comment form
  const [commentText, setCommentText] = useState("");
  const [commentActivityId, setCommentActivityId] = useState("TRIP");
  const [postingComment, setPostingComment] = useState(false);

  // Packing & Notes forms
  const [packingText, setPackingText] = useState("");
  const [packingCategory, setPackingCategory] = useState("ESSENTIALS");
  const [packingPriority, setPackingPriority] = useState("MANDATORY");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");

  const { onlineMembers } = useTripRealtime(trip.id, currentUser, (eventName) => {
    if (eventName === "collaboration.updated") {
      router.refresh();
    }
  }, realtimeEnabled);

  const onlineIds = new Set(onlineMembers.map((m) => m.clientId));

  async function handleInvite(e) {
    e.preventDefault();
    setInviting(true);
    try {
      const result = await apiAction(`/api/trips/${trip.id}/invitations`, {
        method: "POST",
        body: JSON.stringify({
          email: inviteEmail.trim() || null,
          role: inviteRole,
        }),
      });
      if (!result) return;
      const { invitation, inviteUrl, emailSent } = result.data;
      setInvitations((prev) => [{ ...invitation, inviteUrl }, ...prev]);
      setInviteEmail("");
      if (invitation.email && !emailSent) {
        toast.warning("Email delivery failed. Copy the invitation link to share it.");
      } else {
        toast.success(emailSent ? "Invitation email sent!" : "Shareable invitation link generated!");
      }
    } finally {
      setInviting(false);
    }
  }

  async function copyInvite(inviteUrl) {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toast.success("Invite link copied!");
    } catch {
      toast.error("Could not copy the invitation link.");
    }
  }

  async function revokeInvite(inviteId) {
    const result = await apiAction(`/api/trips/${trip.id}/invitations?inviteId=${inviteId}`, {
      method: "DELETE",
    });
    if (!result) return;
    setInvitations((prev) =>
      prev.map((inv) => (inv.id === inviteId ? { ...inv, status: "REVOKED" } : inv))
    );
    toast.success("Invitation revoked.");
  }

  async function changeMemberRole(memberId, newRole) {
    if (
      newRole === "OWNER" &&
      !window.confirm("Transfer trip ownership to this member? You will become an Editor.")
    ) {
      return;
    }

    const result = await apiAction(`/api/trips/${trip.id}/members/${memberId}`, {
      method: "PATCH",
      body: JSON.stringify({ role: newRole }),
    });
    if (!result) return;
    toast.success(newRole === "OWNER" ? "Ownership transferred." : "Member role updated.");
    router.refresh();
  }

  async function removeMember(memberId, name) {
    if (!window.confirm(`Remove ${name} from this trip?`)) return;
    const result = await apiAction(`/api/trips/${trip.id}/members/${memberId}`, {
      method: "DELETE",
    });
    if (!result) return;
    setMembers((prev) => prev.filter((m) => m.id !== memberId));
    toast.success("Member removed.");
  }

  async function postComment(e) {
    e.preventDefault();
    if (!commentText.trim()) return;
    setPostingComment(true);
    try {
      const result = await apiAction(`/api/trips/${trip.id}/comments`, {
        method: "POST",
        body: JSON.stringify({
          content: commentText,
          activityId: commentActivityId === "TRIP" ? null : commentActivityId,
        }),
      });
      if (!result) return;
      setComments((prev) => [result.data.comment, ...prev]);
      setCommentText("");
    } finally {
      setPostingComment(false);
    }
  }

  async function castVote(targetId, value) {
    const result = await apiAction(`/api/trips/${trip.id}/votes`, {
      method: "POST",
      body: JSON.stringify({ targetType: "ACTIVITY", targetId, value }),
    });
    if (result) {
      setVotes(result.data.votes);
    }
  }

  async function addPackingItem(e) {
    e.preventDefault();
    if (!packingText.trim()) return;
    const result = await apiAction(`/api/trips/${trip.id}/packing`, {
      method: "POST",
      body: JSON.stringify({
        label: packingText.trim(),
        category: packingCategory,
        priority: packingPriority,
      }),
    });
    if (result) {
      setPacking((prev) => [...prev, result.data.item]);
      setPackingText("");
    }
  }

  async function togglePacking(item) {
    const nextPacked = !item.isPacked;
    const result = await apiAction(`/api/trips/${trip.id}/packing`, {
      method: "PATCH",
      body: JSON.stringify({ id: item.id, isPacked: nextPacked }),
    });
    if (result) {
      setPacking((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, isPacked: nextPacked } : p))
      );
    }
  }

  async function deletePacking(itemId) {
    const result = await apiAction(`/api/trips/${trip.id}/packing?id=${encodeURIComponent(itemId)}`, {
      method: "DELETE",
    });
    if (result) {
      setPacking((prev) => prev.filter((p) => p.id !== itemId));
    }
  }

  async function addNote(e) {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    const result = await apiAction(`/api/trips/${trip.id}/notes`, {
      method: "POST",
      body: JSON.stringify({ title: noteTitle, content: noteContent }),
    });
    if (result) {
      setNotes((prev) => [result.data.note, ...prev]);
      setNoteTitle("");
      setNoteContent("");
      toast.success("Shared note posted!");
    }
  }

  return (
    <Tabs defaultValue="members" className="space-y-6">
      <TabsList className="no-scrollbar flex h-auto w-full justify-start gap-1 overflow-x-auto p-1">
        <TabsTrigger value="members" className="shrink-0 gap-1.5">
          <Users className="h-3.5 w-3.5" />
          Members &amp; Invites ({members.length})
        </TabsTrigger>
        <TabsTrigger value="discussion" className="shrink-0 gap-1.5">
          <MessageSquare className="h-3.5 w-3.5" />
          Discussion &amp; Voting ({comments.length})
        </TabsTrigger>
        <TabsTrigger value="checklist" className="shrink-0 gap-1.5">
          <CheckSquare className="h-3.5 w-3.5" />
          Packing &amp; Notes
        </TabsTrigger>
        <TabsTrigger value="audit" className="shrink-0 gap-1.5">
          <History className="h-3.5 w-3.5" />
          Activity Log
        </TabsTrigger>
      </TabsList>

      {/* TAB 1: MEMBERS & INVITES */}
      <TabsContent value="members" className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Trip Members</CardTitle>
              <CardDescription>
                Owners manage members, Editors modify plans, Viewers have read access.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {members.map((m) => {
                const isOnline = onlineIds.has(m.userId);
                return (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <Avatar>
                          <AvatarImage src={m.user?.image || undefined} />
                          <AvatarFallback>{getInitials(m.user?.name)}</AvatarFallback>
                        </Avatar>
                        {isOnline && (
                          <span
                            className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-success"
                            title="Online now"
                          />
                        )}
                      </div>
                      <div>
                        <div className="text-sm font-semibold">{m.user?.name}</div>
                        <div className="text-xs text-muted-foreground">{m.user?.email}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isOwner && m.userId !== trip.ownerId ? (
                        <>
                          <Select
                            value={m.role}
                            onValueChange={(val) => changeMemberRole(m.id, val)}
                          >
                            <SelectTrigger className="h-8 w-28 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="EDITOR">Editor</SelectItem>
                              <SelectItem value="VIEWER">Viewer</SelectItem>
                              <SelectItem value="OWNER">Make Owner</SelectItem>
                            </SelectContent>
                          </Select>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => removeMember(m.id, m.user?.name)}
                            className="h-8 w-8 text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      ) : (
                        <Badge variant={m.role === "OWNER" ? "default" : "outline"}>
                          {m.role}
                        </Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {isOwner && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <UserPlus className="h-4 w-4 text-primary" />
                  Invite Collaborators
                </CardTitle>
                <CardDescription>
                  Send an email invitation or leave email blank to generate a shareable invite link.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <form onSubmit={handleInvite} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="inviteEmail">Friend&apos;s Email (Optional for link)</Label>
                    <Input
                      id="inviteEmail"
                      type="email"
                      placeholder="friend@example.com"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1 space-y-1.5">
                      <Label htmlFor="invite-permission">Permission Level</Label>
                      <Select value={inviteRole} onValueChange={setInviteRole}>
                        <SelectTrigger id="invite-permission">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="EDITOR">Editor (can modify itinerary &amp; expenses)</SelectItem>
                          <SelectItem value="VIEWER">Viewer (read, comment &amp; vote)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <Button type="submit" disabled={inviting} className="w-full gap-1.5 sm:w-auto">
                      {inviting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Link2 className="h-4 w-4" />
                      )}
                      {inviteEmail.trim() ? "Send Invite" : "Generate Link"}
                    </Button>
                  </div>
                </form>

                {invitations.length > 0 && (
                  <div className="space-y-2 border-t border-border pt-4">
                    <div className="text-xs font-semibold uppercase text-muted-foreground">
                      Active &amp; Past Invitations
                    </div>
                    {invitations.slice(0, 6).map((inv) => {
                      return (
                        <div
                          key={inv.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-2.5 text-xs"
                        >
                          <div>
                            <div className="font-medium">
                              {inv.email || "Shareable Invite Link"} ({inv.role})
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Status: {inv.status} • Expires{" "}
                              {new Date(inv.expiresAt).toLocaleDateString()}
                            </div>
                          </div>
                          {inv.status === "PENDING" && (
                            <div className="flex items-center gap-1">
                              {inv.inviteUrl && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  aria-label="Copy invite link"
                                  onClick={() => copyInvite(inv.inviteUrl)}
                                  className="h-7 px-2"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => revokeInvite(inv.id)}
                                className="h-7 px-2 text-destructive"
                              >
                                Revoke
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </TabsContent>

      {/* TAB 2: DISCUSSION & VOTING */}
      <TabsContent value="discussion" className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Group Discussion &amp; Activity Comments</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={postComment} className="space-y-3">
              <Select value={commentActivityId} onValueChange={setCommentActivityId}>
                <SelectTrigger>
                  <SelectValue placeholder="Topic" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="TRIP">General Trip Discussion</SelectItem>
                  {activities.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      Activity: {a.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex gap-2">
                <Input
                  placeholder="Share an idea, flight timing, or question..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                />
                <Button type="submit" disabled={postingComment} className="gap-1.5">
                  <Send className="h-4 w-4" />
                  Post
                </Button>
              </div>
            </form>

            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {comments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No comments yet.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="rounded-xl border border-border p-3 text-sm space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">{c.user?.name}</span>
                      <span className="text-muted-foreground">
                        {new Date(c.createdAt).toLocaleString()}
                      </span>
                    </div>
                    {c.activity && (
                      <Badge variant="outline" className="text-[10px]">
                        Re: {c.activity.title}
                      </Badge>
                    )}
                    <p className="text-muted-foreground">{c.content}</p>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Activity Voting</CardTitle>
            <CardDescription>Vote on itinerary stops to align the group.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-[440px] overflow-y-auto">
            {activities.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Add or generate activities first to enable group voting.
              </p>
            ) : (
              activities.map((act) => {
                const actVotes = votes.filter(
                  (v) => v.targetType === "ACTIVITY" && v.targetId === act.id
                );
                const score = actVotes.reduce((s, v) => s + v.value, 0);
                const myVote = actVotes.find((v) => v.userId === currentUser.id)?.value || 0;

                return (
                  <div
                    key={act.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border p-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{act.title}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {act.locationName}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant={myVote === 1 ? "default" : "outline"}
                        onClick={() => castVote(act.id, 1)}
                        className="h-8 px-2"
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                      </Button>
                      <span className="w-6 text-center text-xs font-semibold">{score}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant={myVote === -1 ? "destructive" : "outline"}
                        onClick={() => castVote(act.id, -1)}
                        className="h-8 px-2"
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </TabsContent>

      {/* TAB 3: PACKING & SHARED NOTES */}
      <TabsContent value="checklist" className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Pre-Trip &amp; Packing Checklist ({packing.filter((p) => p.isPacked).length}/{packing.length} packed)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {canEdit && (
              <form onSubmit={addPackingItem} className="grid gap-2 sm:grid-cols-12">
                <Input
                  className="sm:col-span-6"
                  placeholder="Add item (e.g. Inner Line Permit, Power bank)..."
                  value={packingText}
                  onChange={(e) => setPackingText(e.target.value)}
                />
                <div className="sm:col-span-3">
                  <Select value={packingCategory} onValueChange={setPackingCategory}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DOCUMENTS">Documents</SelectItem>
                      <SelectItem value="BOOKINGS">Bookings</SelectItem>
                      <SelectItem value="CLOTHING">Clothing</SelectItem>
                      <SelectItem value="ELECTRONICS">Electronics</SelectItem>
                      <SelectItem value="HEALTH">Health</SelectItem>
                      <SelectItem value="ESSENTIALS">Essentials</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Select value={packingPriority} onValueChange={setPackingPriority}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MANDATORY">Mandatory</SelectItem>
                      <SelectItem value="OPTIONAL">Optional</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" size="icon" className="sm:col-span-1">
                  <Plus className="h-4 w-4" />
                </Button>
              </form>
            )}

            <div className="space-y-2">
              {packing.length === 0 ? (
                <p className="text-sm text-muted-foreground">No checklist items yet. Generate your itinerary to auto-populate travel documents and gear.</p>
              ) : (
                packing.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-border p-3 text-sm"
                  >
                    <label className="flex flex-1 cursor-pointer items-start gap-3">
                      <Checkbox
                        checked={item.isPacked}
                        disabled={!canEdit}
                        onCheckedChange={() => togglePacking(item)}
                        className="mt-0.5"
                      />
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={item.isPacked ? "line-through text-muted-foreground" : "font-medium"}>
                            {item.label}{item.quantity > 1 ? ` ×${item.quantity}` : ""}
                          </span>
                          <Badge variant={item.priority === "MANDATORY" ? "destructive" : "outline"} className="text-[10px]">
                            {item.priority || "MANDATORY"}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            {item.category}
                          </Badge>
                        </div>
                        {item.notes && (
                          <p className="text-xs text-muted-foreground">{item.notes}</p>
                        )}
                      </div>
                    </label>
                    {canEdit && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Remove ${item.label}`}
                        onClick={() => deletePacking(item.id)}
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Shared Trip Notes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {canEdit && (
              <form onSubmit={addNote} className="space-y-2">
                <Input
                  placeholder="Note heading (e.g. Hotel Check-in Info)"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                />
                <Textarea
                  rows={2}
                  placeholder="Details for everyone..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                />
                <Button type="submit" size="sm">
                  Save Shared Note
                </Button>
              </form>
            )}

            <div className="space-y-3">
              {notes.map((n) => (
                <div key={n.id} className="rounded-xl border border-border p-3 text-sm space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{n.title}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {n.updatedBy?.name || "Editor"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground whitespace-pre-wrap">{n.content}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      {/* TAB 4: ACTIVITY LOG */}
      <TabsContent value="audit">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Trip Audit &amp; Activity History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {initialAuditLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recorded audit events yet.</p>
            ) : (
              initialAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5 text-xs last:border-0"
                >
                  <div>
                    <span className="font-semibold text-foreground">
                      {log.action.replace(/_/g, " ")}
                    </span>{" "}
                    <span className="text-muted-foreground">
                      by {log.user?.name || "System"}
                    </span>
                  </div>
                  <span className="text-muted-foreground">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
