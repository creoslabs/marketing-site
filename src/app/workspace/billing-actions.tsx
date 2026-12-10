"use client";

import { useToast } from "@/components/ws-toast";
import { ActionButton } from "@/components/signal/signal-ui";

export function AddPaymentButton() {
  const toast = useToast();
  return (
    <ActionButton variant="secondary" onClick={() => toast("Adding a payment method isn't available yet.")}>
      Add
    </ActionButton>
  );
}

export function EditBillingButton() {
  const toast = useToast();
  return (
    <ActionButton variant="link" onClick={() => toast("Editing billing details isn't available yet.")}>
      Edit
    </ActionButton>
  );
}
