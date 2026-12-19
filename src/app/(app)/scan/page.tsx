import { ScanLine } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { ScannerWorkspace, type ScannerReceipt } from "@/components/scan/scanner-workspace";
import { requireOnboardedUser } from "@/lib/session";
import { activeReceiptEngine, engineDescription, engineLabel } from "@/lib/ai/engine";
import { listCategories } from "@/lib/services/categories";
import { listPendingReceipts } from "@/lib/services/receipts";
import { listWalletsForSelect } from "@/lib/services/wallets";

export const metadata = { title: "Pindai AI" };
export const dynamic = "force-dynamic";

export default async function ScanPage() {
  const user = await requireOnboardedUser();
  const engine = activeReceiptEngine();
  const [wallets, categories, receipts] = await Promise.all([
    listWalletsForSelect(user.id),
    listCategories(user.id),
    listPendingReceipts(user.id),
  ]);

  const recent: ScannerReceipt[] = receipts.map((receipt) => ({
    id: receipt.id,
    status: receipt.status,
    fileName: receipt.fileName,
    mimeType: receipt.mimeType,
    sizeBytes: receipt.sizeBytes,
    createdAt: receipt.createdAt.toISOString(),
    extraction: receipt.extraction,
    confidence: receipt.confidence,
    uncertainFields: receipt.uncertainFields,
    errorMessage: receipt.errorMessage,
    duplicates: receipt.duplicates,
    aiConfigured: receipt.aiConfigured,
    transactionId: receipt.transactionId,
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Keuangan"
        title="Pindai AI"
        description="Unggah struk, bukti transfer, QRIS, e-wallet, atau invoice. AI mengekstrak data — kamu yang mengonfirmasi."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] text-muted">
            <ScanLine className="size-3.5 text-accent" aria-hidden />
            {engineLabel(engine)}
          </span>
        }
      />

      <ScannerWorkspace
        wallets={wallets.map((wallet) => ({ id: wallet.id, name: wallet.name }))}
        categories={categories.map((category) => ({ id: category.id, name: category.name, type: category.type }))}
        recent={recent}
        engine={engine}
        engineNote={engineDescription(engine)}
      />

      <div className="grid gap-3 text-[11px] text-muted sm:grid-cols-3">
        {[
          { step: "1", title: "Unggah dokumen", body: "Foto struk atau pilih PDF. Berkas divalidasi dan disimpan privat." },
          { step: "2", title: "AI membaca", body: "Vision model mengekstrak merchant, tanggal, dan nominal. Nilai kosong tetap null." },
          { step: "3", title: "Tinjau & simpan", body: "Kamu mengoreksi bila perlu, lalu konfirmasi. Baru setelah itu saldo berubah." },
        ].map((item) => (
          <div key={item.step} className="rounded-xl border border-border bg-card p-3">
            <span className="flex size-5 items-center justify-center rounded-md bg-accent-soft text-[10px] font-semibold text-accent">{item.step}</span>
            <p className="mt-2 text-xs font-medium text-foreground">{item.title}</p>
            <p className="mt-0.5 leading-relaxed">{item.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
