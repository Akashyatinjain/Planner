"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import {
  AlertTriangle,
  Bot,
  Check,
  Clock,
  Loader2,
  MinusCircle,
  PlusCircle,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  User,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiRequest } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";

const SUGGESTED_PROMPTS = [
  "Reduce my budget by 2000",
  "Plan a 5-day Himachal trip",
  "Find nearby local food restaurants",
  "Optimize Day 1 route",
  "Check weather or India travel advisories",
  "Validate my itinerary for conflicts",
];

export function AssistantClient({
  trips,
  initialTripId = "",
  initialConversationId = null,
  initialMessages = [],
}) {
  const router = useRouter();
  const [selectedTripId, setSelectedTripId] = useState(
    initialTripId || trips[0]?.id || "NONE"
  );
  const [conversationId, setConversationId] = useState(initialConversationId);
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const historyRequest = useRef(null);
  const [applyingId, setApplyingId] = useState(null);
  const bottomRef = useRef(null);

  const selectedTrip = trips.find((t) => t.id === selectedTripId) || null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => () => historyRequest.current?.abort(), []);

  async function loadHistory(tripId) {
    historyRequest.current?.abort();
    const controller = new AbortController();
    historyRequest.current = controller;
    const activeTripId = tripId && tripId !== "NONE" ? tripId : "";
    const query = activeTripId ? `?tripId=${encodeURIComponent(activeTripId)}` : "";
    setLoadingHistory(true);
    try {
      const options = { signal: controller.signal };
      const { data } = await apiRequest(`/api/v1/assistant/conversations${query}`, options);
      const conv = data.conversations?.[0];
      if (!conv) return;
      const detail = await apiRequest(`/api/v1/assistant/conversations/${conv.id}`, options);
      if (controller.signal.aborted) return;
      setConversationId(detail.data.conversation.id);
      setMessages(detail.data.conversation.messages || []);
    } catch (error) {
      if (!controller.signal.aborted) toast.error(error.message || "Could not load chat history.");
    } finally {
      if (!controller.signal.aborted) setLoadingHistory(false);
    }
  }

  async function handleTripChange(newId) {
    setSelectedTripId(newId);
    setConversationId(null);
    setMessages([]);
    await loadHistory(newId);
  }

  async function sendMessage(text) {
    const content = (text ?? input).trim();
    if (!content || sending || loadingHistory) return;
    setSending(true);

    const optimisticUserMsg = {
      id: `temp-${Date.now()}`,
      role: "USER",
      content,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const { data } = await apiRequest("/api/v1/assistant/chat", {
        method: "POST",
        body: JSON.stringify({
          tripId: selectedTripId === "NONE" ? null : selectedTripId,
          conversationId,
          message: content,
        }),
      });
      if (text == null) setInput("");
      setConversationId(data.conversationId || conversationId);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUserMsg.id),
        data.userMessage,
        data.assistantMessage,
      ]);
    } catch (error) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
      toast.error(error.message || "Assistant request failed.");
    } finally {
      setSending(false);
    }
  }

  async function handleClear() {
    if (!conversationId) {
      setMessages([]);
      return;
    }
    try {
      await apiRequest(`/api/v1/assistant/conversations/${conversationId}`, {
        method: "DELETE",
      });
      setConversationId(null);
      setMessages([]);
      toast.success("Conversation cleared.");
    } catch (error) {
      toast.error(error.message || "Could not clear conversation.");
    }
  }

  async function handleRegenerate() {
    const lastUser = [...messages].reverse().find((m) => m.role === "USER");
    if (!lastUser) return;
    await sendMessage(lastUser.content);
  }

  async function handleDecision(messageId, decision) {
    setApplyingId(messageId);
    try {
      await apiRequest(`/api/v1/assistant/proposals/${messageId}/apply`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                actionStatus: decision === "CONFIRM" ? "APPLIED" : "DISMISSED",
                proposalStatus: decision === "CONFIRM" ? "APPLIED" : "DISMISSED",
              }
            : m
        )
      );
      if (decision === "CONFIRM") {
        toast.success("Changes applied to your trip!");
        router.refresh();
      }
    } catch (error) {
      toast.error(error.message || "Could not process decision.");
    } finally {
      setApplyingId(null);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-13.5rem)] max-w-5xl flex-col gap-4 md:h-[calc(100dvh-10rem)]">
      {/* Top Bar — Safar Sathi Heritage Companion */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card bg-atlas-grid p-3.5 shadow-soft sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/40 bg-primary/12 text-primary">
            <Bot className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-editorial text-xl font-bold">
              Safar Sathi <span className="font-hindi text-base font-normal text-primary">· सफ़र साथी</span>
            </h1>
            <p className="text-xs text-muted-foreground">
              Your digital travel companion — previews every route, ₹ budget &amp; conflict diff before saving.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Select value={selectedTripId} onValueChange={handleTripChange} disabled={sending}>
            <SelectTrigger className="w-full sm:w-64">
              <SelectValue placeholder="Select a trip context" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NONE">No specific trip</SelectItem>
              {trips.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.title} ({t.destinationName})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRegenerate}
              disabled={sending || !messages.some((m) => m.role === "USER")}
              className="gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Regenerate
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClear}
              disabled={sending || loadingHistory || messages.length === 0}
              className="gap-1.5 text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </Button>
          </div>
        </div>
      </div>

      {/* Chat Messages Area */}
      <Card className="flex-1 overflow-y-auto">
        <CardContent className="space-y-4 p-5">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center space-y-4 py-12 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-accent/40 bg-primary/12 text-primary">
                <Sparkles className="h-7 w-7" />
              </div>
              <div className="max-w-md space-y-1">
                <p className="font-hindi text-xs text-primary">सफ़र साथी · Travel Companion</p>
                <h2 className="font-editorial text-2xl font-bold">
                  How can I refine your journey?
                </h2>
                <p className="text-sm text-muted-foreground">
                  {selectedTrip
                    ? `Currently inspecting "${selectedTrip.title}". Ask me to validate schedules, optimize routes, adjust budgets, or check weather.`
                    : "Choose a trip above or ask a general planning question."}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const proposal = msg.proposalJson || msg.proposedAction;
              const status = msg.proposalStatus || msg.actionStatus;
              const diff = proposal?.diff;

              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${msg.role === "USER" ? "justify-end" : "justify-start"}`}
                >
                  {msg.role === "ASSISTANT" && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-2xl space-y-3 rounded-2xl px-4 py-3 text-sm ${
                      msg.role === "USER"
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-background text-foreground"
                    }`}
                  >
                    {Array.isArray(msg.toolCalls) && msg.toolCalls.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {msg.toolCalls.map((tool) => (
                          <Badge key={tool} variant="muted" className="gap-1 text-[10px]">
                            <Wrench className="h-2.5 w-2.5" />
                            {tool}
                          </Badge>
                        ))}
                      </div>
                    )}

                    <div className="prose prose-sm max-w-none dark:prose-invert">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                    </div>

                    {proposal && (
                      <div className="space-y-2.5 rounded-xl border border-accent/55 bg-muted/45 p-3.5 text-xs">
                        <div className="font-semibold text-foreground">
                          Proposed Change: {proposal.summary}
                        </div>

                        {proposal.beforeCost != null && proposal.afterCost != null && selectedTrip && (
                          <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                            <span>
                              Before:{" "}
                              <strong className="text-foreground">
                                {formatMoney(proposal.beforeCost, selectedTrip.currency)}
                              </strong>
                            </span>
                            <span>→</span>
                            <span>
                              After:{" "}
                              <strong className="text-primary">
                                {formatMoney(proposal.afterCost, selectedTrip.currency)}
                              </strong>
                            </span>
                            {diff?.budgetDelta != null && (
                              <Badge variant="outline">
                                Δ {diff.budgetDelta >= 0 ? "+" : ""}
                                {formatMoney(diff.budgetDelta, selectedTrip.currency)}
                              </Badge>
                            )}
                          </div>
                        )}

                        {diff?.travelTimeDeltaMin ? (
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <Clock className="h-3.5 w-3.5 text-primary" />
                            <span>
                              Estimated travel time change:{" "}
                              <strong>{diff.travelTimeDeltaMin} min</strong>
                            </span>
                          </div>
                        ) : null}

                        {diff?.addedPlaces?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {diff.addedPlaces.map((p) => (
                              <Badge key={p} variant="success" className="gap-1">
                                <PlusCircle className="h-3 w-3" /> {p}
                              </Badge>
                            ))}
                          </div>
                        )}

                        {diff?.removedPlaces?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {diff.removedPlaces.map((p) => (
                              <Badge key={p} variant="destructive" className="gap-1">
                                <MinusCircle className="h-3 w-3" /> {p}
                              </Badge>
                            ))}
                          </div>
                        )}

                        {diff?.constraintWarnings?.length > 0 && (
                          <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                            {diff.constraintWarnings.map((w, idx) => (
                              <p key={idx} className="flex items-center gap-1.5">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                <span>{w}</span>
                              </p>
                            ))}
                          </div>
                        )}

                        {status === "APPLIED" ? (
                          <Badge variant="success">Applied to Trip</Badge>
                        ) : status === "DISMISSED" ? (
                          <Badge variant="muted">Dismissed</Badge>
                        ) : (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => handleDecision(msg.id, "CONFIRM")}
                              disabled={applyingId === msg.id}
                              className="h-7 gap-1 text-xs"
                            >
                              {applyingId === msg.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Check className="h-3 w-3" />
                              )}
                              Confirm &amp; Apply
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDecision(msg.id, "DISMISS")}
                              disabled={applyingId === msg.id}
                              className="h-7 gap-1 text-xs"
                            >
                              <X className="h-3 w-3" />
                              Dismiss
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {msg.role === "USER" && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </CardContent>
      </Card>

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex gap-2 rounded-2xl border border-border bg-card p-3"
      >
        <Input
          aria-label="Ask TripCraft AI assistant"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask TripCraft AI to validate schedules, check weather/India advisories, optimize routes, or reduce costs..."
          disabled={sending || loadingHistory}
        />
        <Button type="submit" disabled={sending || loadingHistory || !input.trim()} className="gap-1.5">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Send
        </Button>
      </form>
    </div>
  );
}
