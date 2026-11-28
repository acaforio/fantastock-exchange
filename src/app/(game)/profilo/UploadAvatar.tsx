"use client";

import { useState, useTransition } from "react";
import { uploadAvatar } from "./actions";
import { useTranslations } from "@/i18n/client";

const SIZE = 256;

// Ritaglia al centro e ridimensiona a 256x256 nel browser, così sul server arriva un file leggero
async function toSquareDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  const webp = canvas.toDataURL("image/webp", 0.85);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.85);
}

export function UploadAvatar() {
  const t = useTranslations("profileForm");
  const [preview, setPreview] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setMsg(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) return setMsg({ ok: false, text: t("pickFile") });
    try {
      setPreview(await toSquareDataUrl(file));
    } catch {
      setMsg({ ok: false, text: t("cantRead") });
    }
  }

  function save() {
    if (!preview) return;
    startTransition(async () => {
      const res = await uploadAvatar(preview);
      setMsg(res?.error ? { ok: false, text: res.error } : { ok: true, text: res?.message ?? t("done") });
      if (!res?.error) setPreview(null);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <label className="btn-ghost cursor-pointer">
        {t("chooseImage")}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={onFile} />
      </label>
      {preview && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt={t("preview")} className="h-20 w-20 rounded-xl border border-gold/50 object-cover" />
          <button type="button" className="btn-primary" onClick={save} disabled={pending}>
            {pending ? t("uploading") : t("useImage")}
          </button>
        </>
      )}
      {msg && <span className={msg.ok ? "text-gain" : "text-loss"}>{msg.ok ? "✓ " : ""}{msg.text}</span>}
    </div>
  );
}
