// For pages a visitor reaches without ever choosing a theme (sign-in, a shared report): until they choose one, follow their system.
// Placed as the first child of the `.ws-signal` root, it runs while the page is parsed, so there is no flash. It does nothing when the
// server already set data-theme from the saved cookie. The root needs suppressHydrationWarning, because the script sets the attribute.
const SCRIPT = `(function(){var p=document.currentScript&&document.currentScript.parentElement;if(!p||p.getAttribute("data-theme"))return;var m=document.cookie.match(/(?:^|; )signal-theme=(light|dark)/);var t=m?m[1]:(window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");p.setAttribute("data-theme",t)})()`;

export function FollowSystemTheme() {
  return <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
