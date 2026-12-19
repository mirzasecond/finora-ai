import Link from "next/link";
import { ArrowRight, Bot, ShieldCheck } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { AssistantChat, type ChatMessage, type ConversationItem } from "@/components/assistant/assistant-chat";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { requireOnboardedUser } from "@/lib/session";
import { isAiConfigured } from "@/lib/env";
import { formatIDR } from "@/lib/money";
import { gatherFinancialFacts } from "@/lib/services/assistant";
import { getConversationMessages, listConversations } from "@/lib/services/assistant";

export const metadata = { title: "Asisten AI" };
export const dynamic = "force-dynamic";

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await requireOnboardedUser();
  const params = await searchParams;

  const [conversations, facts] = await Promise.all([listConversations(user.id), gatherFinancialFacts(user.id)]);
  const activeId = params.c ?? conversations[0]?.id ?? null;
  const rawMessages = activeId ? await getConversationMessages(user.id, activeId) : [];

  const messages: ChatMessage[] = rawMessages.map((message) => ({
    id: message.id,
    role: message.role,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
  }));

  const conversationItems: ConversationItem[] = conversations.map((conversation) => ({
    id: conversation.id,
    title: conversation.title,
    updatedAt: conversation.updatedAt.toISOString(),
    messageCount: Number(conversation.messageCount ?? 0),
  }));

  const safe = Math.max(facts.net - facts.upcomingBillsTotal, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Inteligensi"
        title="Asisten AI"
        description="Setiap jawaban dihitung dari database keuanganmu. Asisten tidak pernah mengarang nominal."
        actions={<Badge tone="success"><ShieldCheck className="size-3" aria-hidden /> Data terverifikasi</Badge>}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-3.5">
            <p className="text-[10px] uppercase tracking-[0.1em] text-muted-dim">Konteks bulan ini</p>
            <p className="mt-1 text-sm font-semibold tabular text-foreground">{formatIDR(facts.expense)}</p>
            <p className="text-[10px] text-muted">Pengeluaran · {facts.monthLabel}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-[10px] uppercase tracking-[0.1em] text-muted-dim">Kategori teratas</p>
            <p className="mt-1 truncate text-sm font-semibold text-foreground">{facts.categories[0]?.name ?? "Belum ada"}</p>
            <p className="text-[10px] text-muted">
              {facts.categories[0] ? `${formatIDR(facts.categories[0].total)} (${facts.categories[0].share}%)` : "Belum ada pengeluaran"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-[10px] uppercase tracking-[0.1em] text-muted-dim">Aman sampai akhir bulan</p>
            <p className="mt-1 text-sm font-semibold tabular text-accent">{formatIDR(safe)}</p>
            <p className="text-[10px] text-muted">Setelah tagihan mendatang</p>
          </CardContent>
        </Card>
      </div>

      <AssistantChat
        conversations={conversationItems}
        initialConversationId={activeId}
        initialMessages={messages}
        aiAvailable={isAiConfigured()}
      />

      <Card>
        <CardContent className="flex flex-col gap-2 pt-4 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-1.5">
            <Bot className="size-3.5 text-accent" aria-hidden />
            Ingin melihat rincian? Buka laporan bulanan atau skor kesehatan finansial.
          </span>
          <span className="flex gap-3">
            <Link href="/reports" className="inline-flex items-center gap-1 text-accent hover:underline">
              Laporan <ArrowRight className="size-3" aria-hidden />
            </Link>
            <Link href="/health" className="inline-flex items-center gap-1 text-accent hover:underline">
              Kesehatan <ArrowRight className="size-3" aria-hidden />
            </Link>
          </span>
        </CardContent>
      </Card>
    </div>
  );
}
