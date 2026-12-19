import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { askFinancialAssistant } from "@/lib/services/assistant";
import { assistantInputSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  rateLimit(`assistant:${user.id}`, 40, 60 * 60 * 1000);

  const input = await parseBody(request, assistantInputSchema);
  const reply = await askFinancialAssistant(user.id, input.message, input.conversationId ?? null);

  const encoder = new TextEncoder();
  const payloads: string[] = [];
  payloads.push(
    `event: meta\ndata: ${JSON.stringify({
      conversationId: reply.conversationId,
      intent: reply.intent,
      aiUsed: reply.aiUsed,
      aiAvailable: reply.aiAvailable,
      period: reply.facts.monthLabel,
    })}\n\n`,
  );

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (const chunk of chunkText(reply.answer)) {
          controller.enqueue(encoder.encode(`event: token\ndata: ${JSON.stringify({ t: chunk })}\n\n`));
          await new Promise((resolve) => setTimeout(resolve, 12));
        }
        controller.enqueue(encoder.encode(`event: done\ndata: {}\n\n`));
      } catch (error) {
        controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({ message: "Streaming gagal." })}\n\n`));
        console.error("[assistant] stream failed", error);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
    },
  });
});

function chunkText(text: string): string[] {
  const parts = text.split(/(\s+)/).filter((part) => part.length > 0);
  const chunks: string[] = [];
  let current = "";
  for (const part of parts) {
    current += part;
    if (current.length >= 18) {
      chunks.push(current);
      current = "";
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export const GET = route(async () => ok({ hint: "POST pertanyaan ke endpoint ini untuk streaming jawaban." }));
