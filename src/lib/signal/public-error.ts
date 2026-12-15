// What a customer is told when something fails on the server: a plain sentence with a next step. The real error (a database message,
// a missing setting, a stack) is logged for us and never sent to the browser.
export function publicError(err: unknown, message: string, where: string): string {
  console.error(`[signal] ${where}:`, err);
  return message;
}
