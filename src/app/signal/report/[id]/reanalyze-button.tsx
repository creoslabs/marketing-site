"use client";

import { useRef, useState } from "react";
import { UPLOAD_ACCEPT } from "@/lib/signal/upload-types";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ws-toast";
import { analyzeOne } from "../../analyze/analyze-dropzone";
import type { Platform } from "../../data";
import { Button } from "@/components/app/ui";

export function ReanalyzeButton({ assetId, platforms, size, variant = "primary" }: { assetId: string; platforms: Platform[]; size?: "sm"; variant?: "primary" | "ghost" }) {
  const router = useRouter();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const { assetId: newAssetId } = await analyzeOne(file, assetId, platforms);
      router.push(`/signal/report/${newAssetId}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't analyse that revision.", "error");
      setUploading(false);
    }
  }

  return (
    <>
      <input ref={inputRef} type="file" accept={UPLOAD_ACCEPT} style={{ display: "none" }} onChange={(e) => handleFile(e.target.files?.[0])} />
      <Button variant={variant} size={size} icon="upload" onClick={() => inputRef.current?.click()} disabled={uploading}>
        {uploading ? "Analysing…" : "Upload revision"}
      </Button>
    </>
  );
}
