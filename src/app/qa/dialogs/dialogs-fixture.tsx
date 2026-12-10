"use client";

import { useEffect, useState } from "react";
import { RenameDialog } from "@/app/signal/rename-asset";
import { ShareButton } from "@/app/signal/report/[id]/share-button";
import { ExportPdfButton } from "@/app/signal/report/[id]/report-pdf";
import { useConfirm } from "@/components/ws-confirm";
import { useToast } from "@/components/ws-toast";
import { Modal } from "@/components/app/modal";
import { ActionButton } from "@/components/signal/signal-ui";

const SHARE = { url: "https://signal.example.com/share/signal/fixture-token", views: 3, lastViewedAt: "2026-12-08T10:00:00Z", expiresAt: null } as never;

// One dialog, confirm or toast set up already open, so it can be looked at without clicking: /qa/dialogs?view=...
export function DialogsFixture({ view }: { view: string }) {
  const confirm = useConfirm();
  const toast = useToast();
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (view === "confirm") void confirm({ title: "Turn this link off?", description: "Anyone with the link will see “no longer available”. You can share the report again with a new link.", confirmLabel: "Turn off" });
    if (view === "confirm-danger") void confirm({ title: 'Delete "Fixture testimonial 16x9"?', description: "This removes the analysis and the stored preview. This can't be undone.", confirmLabel: "Delete", danger: true });
    if (view === "toast") {
      toast("Link copied.", "success");
      toast("Couldn't create the link. Try again in a moment.", "error");
      toast("Analysis queued.");
    }
  }, [view, confirm, toast]);

  const close = () => setOpen(false);
  return (
    <div style={{ padding: 36, minHeight: "100vh" }}>
      <ActionButton variant="secondary" onClick={() => setOpen(true)}>
        Reopen
      </ActionButton>
      {view === "rename" && open && <RenameDialog assetId="fixture" current="Testimonial V2" filename="fixture-testimonial-16x9.mp4" onClose={close} />}
      {view === "share" && <ShareButton assetId="fixture" initial={null} control={{ open, onClose: close }} />}
      {view === "share-live" && <ShareButton assetId="fixture" initial={SHARE} control={{ open, onClose: close }} />}
      {view === "export" && <ExportPdfButton assetId="fixture" filename="fixture.mp4" options={{ allowed: ["signal", "co_branded"], defaultMode: "signal", plan: "Agency", technical: true, upgradeTo: null }} control={{ open, onClose: close }} />}
      {view === "long" && open && (
        <Modal title="Analysis details" onClose={close} footer={<ActionButton onClick={close}>Done</ActionButton>}>
          {Array.from({ length: 24 }, (_, i) => (
            <p key={i} style={{ margin: 0 }}>
              Row {i + 1}: a long dialog scrolls inside its body while the heading and the actions stay in view.
            </p>
          ))}
        </Modal>
      )}
    </div>
  );
}
