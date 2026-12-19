"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, CheckCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function NotificationActions({ unread }: { unread: number }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const markAll = async () => {
    setLoading(true);
    const response = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_all_read" }),
    });
    setLoading(false);
    if (!response.ok) {
      toast.error("Gagal menandai notifikasi.");
      return;
    }
    toast.success("Semua notifikasi ditandai terbaca");
    router.refresh();
  };

  return (
    <Button variant="outline" size="sm" onClick={markAll} loading={loading} disabled={unread === 0}>
      <CheckCheck className="size-3.5" aria-hidden /> Tandai semua dibaca
    </Button>
  );
}

export function NotificationRowActions({ id, isRead }: { id: string; isRead: boolean }) {
  const router = useRouter();
  const [done, setDone] = useState(isRead);

  const markRead = async () => {
    if (done) return;
    const response = await fetch(`/api/notifications/${id}`, { method: "PATCH" });
    if (!response.ok) {
      toast.error("Gagal memperbarui notifikasi.");
      return;
    }
    setDone(true);
    router.refresh();
  };

  const remove = async () => {
    const response = await fetch(`/api/notifications/${id}`, { method: "DELETE" });
    if (!response.ok) {
      toast.error("Gagal menghapus notifikasi.");
      return;
    }
    toast.success("Notifikasi dihapus");
    router.refresh();
  };

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={markRead}
        disabled={done}
        className={cn(
          "rounded-lg p-1.5 transition-colors",
          done ? "cursor-default text-accent" : "text-muted hover:bg-card-soft hover:text-foreground",
        )}
        aria-label={done ? "Sudah dibaca" : "Tandai dibaca"}
      >
        <Check className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={remove}
        className="rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-soft hover:text-danger"
        aria-label="Hapus notifikasi"
      >
        <Trash2 className="size-3.5" />
      </button>
    </div>
  );
}
