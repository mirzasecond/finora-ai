"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bot, Loader2, MessageSquarePlus, Send, Sparkles, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type ChatMessage = { id: string; role: "user" | "assistant" | "system"; content: string; createdAt?: string };
export type ConversationItem = { id: string; title: string; updatedAt: string; messageCount: number };

const SUGGESTIONS = [
  "Berapa pengeluaran saya bulan ini?",
  "Apa kategori paling boros?",
  "Bandingkan bulan ini dengan bulan lalu.",
  "Berapa uang yang aman digunakan sampai akhir bulan?",
  "Berapa rata-rata pengeluaran harian saya?",
  "Apakah pengeluaran saya meningkat?",
  "Berapa target tabungan yang realistis?",
  "Kapan pengeluaran terbesar saya?",
];

export function AssistantChat({
  conversations: initialConversations,
  initialConversationId,
  initialMessages,
  aiAvailable,
}: {
  conversations: ConversationItem[];
  initialConversationId: string | null;
  initialMessages: ChatMessage[];
  aiAvailable: boolean;
}) {
  const router = useRouter();
  const [conversations, setConversations] = useState(initialConversations);
  const [conversationId, setConversationId] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  const loadConversation = async (id: string) => {
    setError(null);
    const response = await fetch(`/api/assistant/conversations/${id}`);
    const payload = (await response.json()) as { data?: Array<{ id: string; role: ChatMessage["role"]; content: string; createdAt: string }>; error?: { message: string } };
    if (!response.ok || !payload.data) {
      toast.error(payload.error?.message ?? "Gagal memuat percakapan.");
      return;
    }
    setConversationId(id);
    setMessages(payload.data.map((message) => ({ id: message.id, role: message.role, content: message.content, createdAt: message.createdAt })));
  };

  const newConversation = () => {
    setConversationId(null);
    setMessages([]);
    setError(null);
  };

  const removeConversation = async (id: string) => {
    if (!window.confirm("Hapus percakapan ini?")) return;
    const response = await fetch(`/api/assistant/conversations/${id}`, { method: "DELETE" });
    if (!response.ok) {
      toast.error("Gagal menghapus percakapan.");
      return;
    }
    setConversations((prev) => prev.filter((conversation) => conversation.id !== id));
    if (conversationId === id) newConversation();
    toast.success("Percakapan dihapus");
  };

  const send = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || streaming) return;
    setError(null);
    setStreaming(true);
    setInput("");
    setMessages((prev) => [...prev, { id: `local-${Date.now()}`, role: "user", content: trimmed }]);

    const assistantId = `assistant-${Date.now()}`;
    setMessages((prev) => [...prev, { id: assistantId, role: "assistant", content: "" }]);

    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, conversationId }),
      });

      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => null)) as { error?: { message: string } } | null;
        throw new Error(payload?.error?.message ?? "Asisten gagal merespons.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let answer = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const event of events) {
          const lines = event.split("\n");
          const eventName = lines.find((line) => line.startsWith("event:"))?.slice(6).trim();
          const dataLine = lines.find((line) => line.startsWith("data:"))?.slice(5).trim();
          if (!dataLine) continue;
          const data = JSON.parse(dataLine) as { t?: string; conversationId?: string; aiUsed?: boolean };
          if (eventName === "meta" && data.conversationId) {
            if (!conversationId) {
              setConversationId(data.conversationId);
              setConversations((prev) => [
                { id: data.conversationId!, title: trimmed.slice(0, 60), updatedAt: new Date().toISOString(), messageCount: 2 },
                ...prev.filter((conversation) => conversation.id !== data.conversationId),
              ]);
            }
          }
          if (eventName === "token" && data.t) {
            answer += data.t;
            setMessages((prev) =>
              prev.map((message) => (message.id === assistantId ? { ...message, content: answer } : message)),
            );
          }
          if (eventName === "error") {
            throw new Error("Streaming gagal.");
          }
        }
      }

      if (!answer) {
        setMessages((prev) => prev.map((message) => (message.id === assistantId ? { ...message, content: "Maaf, jawaban kosong. Coba lagi." } : message)));
      }
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Terjadi kesalahan.");
      setMessages((prev) => prev.filter((message) => message.id !== assistantId || message.content.length > 0));
    } finally {
      setStreaming(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      <Card className="hidden h-fit flex-col p-2 lg:flex">
        <Button variant="secondary" size="sm" className="mb-2 w-full justify-start" onClick={newConversation}>
          <MessageSquarePlus className="size-4" aria-hidden /> Percakapan baru
        </Button>
        <div className="max-h-[520px] space-y-1 overflow-y-auto">
          {conversations.length === 0 ? (
            <p className="px-2 py-3 text-[11px] text-muted">Belum ada riwayat percakapan.</p>
          ) : (
            conversations.map((conversation) => (
              <div
                key={conversation.id}
                className={cn(
                  "group flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors",
                  conversationId === conversation.id ? "bg-accent-soft" : "hover:bg-card-soft",
                )}
              >
                <button
                  type="button"
                  onClick={() => loadConversation(conversation.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className={cn("block truncate text-[11.5px]", conversationId === conversation.id ? "text-accent" : "text-foreground")}>
                    {conversation.title}
                  </span>
                  <span className="block text-[10px] text-muted-dim">{conversation.messageCount} pesan</span>
                </button>
                <button
                  type="button"
                  onClick={() => removeConversation(conversation.id)}
                  className="rounded p-1 text-muted-dim opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                  aria-label="Hapus percakapan"
                >
                  <Trash2 className="size-3" />
                </button>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card className="flex min-h-[560px] flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <Bot className="size-4" aria-hidden />
            </span>
            <div>
              <p className="text-xs font-medium text-foreground">FINORA AI</p>
              <p className="text-[10px] text-muted">Jawaban dari perhitungan database</p>
            </div>
          </div>
          <Badge tone={aiAvailable ? "success" : "neutral"}>
            <Sparkles className="size-3" aria-hidden /> {aiAvailable ? "Narasi AI" : "Mode deterministik"}
          </Badge>
        </div>

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {messages.length === 0 ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-card-soft p-4">
                <p className="text-sm font-medium text-foreground">Tanya apa pun tentang keuanganmu</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  Asisten menghitung angka langsung dari database (SQL), lalu menyusun jawaban. Tidak ada nominal yang
                  dikarang — jika data belum ada, FINORA akan mengatakannya.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => send(suggestion)}
                    className="rounded-full border border-border bg-card px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/40 hover:text-accent"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) => (
              <div key={message.id} className={cn("flex gap-2.5", message.role === "user" ? "justify-end" : "justify-start")}>
                {message.role !== "user" && (
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                    <Bot className="size-3.5" aria-hidden />
                  </span>
                )}
                <div
                  className={cn(
                    "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed",
                    message.role === "user"
                      ? "bg-accent text-[#04120b]"
                      : "border border-border bg-card-soft text-foreground",
                  )}
                >
                  {message.content || (
                    <span className="flex items-center gap-2 text-xs text-muted">
                      <Loader2 className="size-3 animate-spin" aria-hidden /> Menganalisis data…
                    </span>
                  )}
                </div>
                {message.role === "user" && (
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted/20 text-muted">
                    <UserIcon />
                  </span>
                )}
              </div>
            ))
          )}
        </div>

        {error ? <p className="border-t border-border px-4 py-2 text-[11px] text-danger">{error}</p> : null}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send(input);
          }}
          className="border-t border-border p-3"
        >
          <div className="flex items-end gap-2">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send(input);
                }
              }}
              rows={1}
              placeholder="Tanya tentang keuanganmu…"
              className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none focus:border-accent"
              aria-label="Pesan untuk FINORA AI"
            />
            <button
              type="submit"
              disabled={!input.trim() || streaming}
              className="flex size-10 items-center justify-center rounded-xl bg-accent text-[#04120b] disabled:opacity-50"
              aria-label="Kirim"
            >
              {streaming ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </button>
          </div>
          <p className="mt-1.5 text-[10px] text-muted-dim">
            Enter untuk kirim · Shift+Enter baris baru. Angka dihitung ulang setiap pertanyaan.
          </p>
        </form>
      </Card>
    </div>
  );
}

function UserIcon() {
  return <UserRound className="size-3.5" aria-hidden />;
}
