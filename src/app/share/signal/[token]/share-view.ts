// Not a client module on purpose: the server page calls isShareView, and a function exported from a "use client" file cannot be
// called on the server.
export type ShareView = "executive" | "production" | "comprehensive";
export const isShareView = (v: unknown): v is ShareView => v === "executive" || v === "production" || v === "comprehensive";
