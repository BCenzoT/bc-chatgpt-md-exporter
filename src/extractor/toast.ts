type ToastKind = "info" | "success" | "error";

const TOAST_ID = "chatgpt-exporter-toast";

const TOAST_COLORS: Record<ToastKind, { background: string; border: string }> = {
  info: { background: "#0f172a", border: "#334155" },
  success: { background: "#065f46", border: "#10b981" },
  error: { background: "#7f1d1d", border: "#ef4444" }
};

export function showToast(message: string, kind: ToastKind = "info"): void {
  const existing = document.getElementById(TOAST_ID);
  const toast = existing ?? document.createElement("div");
  const colors = TOAST_COLORS[kind];

  toast.id = TOAST_ID;
  toast.textContent = message;
  toast.setAttribute("role", "status");
  toast.style.position = "fixed";
  toast.style.right = "16px";
  toast.style.bottom = "16px";
  toast.style.zIndex = "2147483647";
  toast.style.maxWidth = "320px";
  toast.style.padding = "12px 14px";
  toast.style.borderRadius = "12px";
  toast.style.background = colors.background;
  toast.style.border = `1px solid ${colors.border}`;
  toast.style.color = "#f8fafc";
  toast.style.fontFamily = "ui-sans-serif, system-ui, sans-serif";
  toast.style.fontSize = "13px";
  toast.style.lineHeight = "1.4";
  toast.style.boxShadow = "0 10px 30px rgba(15, 23, 42, 0.35)";
  toast.style.transition = "opacity 160ms ease";
  toast.style.opacity = "1";

  if (!existing) {
    document.body.appendChild(toast);
  }

  window.setTimeout(() => {
    toast.style.opacity = "0";
    window.setTimeout(() => toast.remove(), 180);
  }, 2600);
}
