"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import {
  Bot,
  Check,
  Loader2,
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
import { formatMoney } from "@/lib/money";

const SUGGESTED_PROMPTS = [
  "Reduce my budget by 2000",
  "Add more adventure activities",
  "Find nearby local food restaurants",
  "Optimize Day 1 route",
  "Suggest what to pack",
  "Reschedule outdoor activities if bad weather is expected",
];

export function AssistantClient({ trips, initialTripId = "", initialMessages = [] }) {
  const router = useRouter();
  const [selectedTripId, setSelectedTripId] = useState(
    initialTripId || trips[0]?.id || "NONE"
  );
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [applyingId, setApplyingId] = useState(null);
  const bottomRef = useRef(null);

  const selectedTrip = trips.find((t) => t.id === selectedTripId) || null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function loadHistory(tripId) {
    const query = tripId && tripId !== "NONE" ? `?tripId=${encodeURIComponent(tripId)}` : "";
    const res = await fetch(`/api/assistant/chat${query}`);
    const json = await res.json();
    if (res.ok) {
      setMessages(json.data.messages || []);
    }
  }

  async function handleTripChange(newId) {
    setSelectedTripId(newId);
    await loadHistory(newId);
  }

  async function sendMessage(text) {
    const content = (text ?? input).trim();
    if (!content) return;
    setInput("");
    setSending(true);

    const optimisticUserMsg = {
      id: `temp-${Date.now()}`,
      role: "USER",
      content,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId: selectedTripId === "NONE" ? null : selectedTripId,
          message: content,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Assistant request failed.");
        return;
      }
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUserMsg.id),
        json.data.userMessage,
        json.data.assistantMessage,
      ]);
    } finally {
      setSending(false);
    }
  }

  async function handleClear() {
    const query =
      selectedTripId && selectedTripId !== "NONE"
        ? `?tripId=${encodeURIComponent(selectedTripId)}`
        : "";
    const res = await fetch(`/api/assistant/chat${query}`, { method: "DELETE" });
    if (res.ok) {
      setMessages([]);
      toast.success("Conversation cleared.");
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
      const res = await fetch("/api/assistant/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, decision }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not process decision.");
        return;
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, actionStatus: decision === "CONFIRM" ? "APPLIED" : "DISMISSED" }
            : m
        )
      );
      if (decision === "CONFIRM") {
        toast.success("Changes applied to your trip!");
        router.refresh();
      }
    } finally {
      setApplyingId(null);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-13.5rem)] max-w-5xl flex-col gap-4 md:h-[calc(100dvh-10rem)]">
      {/* Top Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-3.5 shadow-soft sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Bot className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold">AI Travel Assistant</h1>
            <p className="text-xs text-muted-foreground">
              Context-aware trip modifications with preview before saving.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Select value={selectedTripId} onValueChange={handleTripChange}>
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
              disabled={messages.length === 0}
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
            <div className="flex flex-col items-center justify-center py-12 text-center space-y-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-primary dark:bg-emerald-950/60">
                <Sparkles className="h-7 w-7" />
              </div>
              <div className="max-w-md space-y-1">
                <h2 className="font-display text-xl font-semibold">
                  How can I refine your itinerary?
                </h2>
                <p className="text-sm text-muted-foreground">
                  {selectedTrip
                    ? `Currently inspecting "${selectedTrip.title}". Ask me to optimize routes, adjust budgets, check weather, or suggest local food.`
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
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === "USER" ? "justify-end" : "justify-start"}`}
              >
                {msg.role === "ASSISTANT" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-white">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-2xl space-y-3 rounded-2xl px-4 py-3 text-sm ${
                    msg.role === "USER"
                      ? "bg-primary text-white"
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

                  {/* Proposed Change Preview & Confirmation */}
                  {msg.proposedAction && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs space-y-2.5 dark:border-emerald-900 dark:bg-emerald-950/40">
                      <div className="font-semibold text-foreground">
                        Proposed Change: {msg.proposedAction.summary}
                      </div>

                      {msg.proposedAction.beforeCost !== undefined &&
                        msg.proposedAction.afterCost !== undefined &&
                        selectedTrip && (
                          <div className="flex items-center gap-3 text-muted-foreground">
                            <span>
                              Before:{" "}
                              <strong className="text-foreground">
                                {formatMoney(msg.proposedAction.beforeCost, selectedTrip.currency)}
                              </strong>
                            </span>
                            <span>→</span>
                            <span>
                              After:{" "}
                              <strong className="text-primary">
                                {formatMoney(msg.proposedAction.afterCost, selectedTrip.currency)}
                              </strong>
                            </span>
                          </div>
                        )}

                      {msg.actionStatus === "APPLIED" ? (
                        <Badge variant="success">Applied to Trip</Badge>
                      ) : msg.actionStatus === "DISMISSED" ? (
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
            ))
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
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask TripCraft AI to refine activities, check weather, optimize routes, or reduce costs..."
          disabled={sending}
        />
        <Button type="submit" disabled={sending || !input.trim()} className="gap-1.5">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Send
        </Button>
      </form>
    </div>
  );
}
