"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/context/LanguageContext";

interface AccountUser {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
}

interface AccountState {
  user: AccountUser | null;
  providers: string[];
}

const PROVIDER_LABEL: Record<string, string> = { google: "Google", facebook: "Facebook" };

/** Sign-in button / account menu for the navbar. Hidden until sign-in is configured on the server. */
export function AccountMenu() {
  const { t } = useLanguage();
  const [account, setAccount] = useState<AccountState | null>(null);
  const [open, setOpen] = useState(false);
  // Read once on mount; the message only renders after the account fetch, so it never affects server HTML.
  const [failed] = useState(() => {
    if (typeof window === "undefined") return false;
    const login = new URLSearchParams(window.location.search).get("login");
    return !!login && login !== "cancelled";
  });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AccountState | null) => data && setAccount(data))
      .catch(() => {});
    const params = new URLSearchParams(window.location.search);
    if (params.has("login")) {
      params.delete("login");
      const query = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (query ? `?${query}` : ""));
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (!account || (!account.user && !account.providers.length)) return null;

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    // Reload so saved profiles switch back to this browser's own list.
    try {
      window.localStorage.removeItem("handahana.profiles");
    } catch {}
    window.location.reload();
  }

  const { user } = account;
  const button =
    "flex h-9 shrink-0 items-center gap-2 rounded-full border border-gold-400/40 bg-cosmic-900/80 px-3 text-sm font-semibold text-gold-100 transition hover:border-gold-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-300";

  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className={button}>
        {user?.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.image} alt="" referrerPolicy="no-referrer" className="h-6 w-6 rounded-full" />
        ) : user ? (
          <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-400 text-xs text-cosmic-950">
            {(user.name ?? user.email ?? "?").charAt(0).toUpperCase()}
          </span>
        ) : null}
        <span className="font-sinhala max-w-[7rem] truncate">{user ? (user.name ?? user.email) : t.signIn}</span>
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-gold-400/30 bg-cosmic-900 p-3 shadow-xl">
          {user ? (
            <button
              type="button"
              role="menuitem"
              onClick={signOut}
              className="font-sinhala w-full rounded-xl border border-white/10 px-3 py-2 text-left text-sm text-indigo-50 hover:bg-white/5"
            >
              {t.signOut}
            </button>
          ) : (
            <>
              <p className="font-sinhala mb-2 text-xs leading-relaxed text-indigo-200/75">{t.signInNote}</p>
              <div className="space-y-2">
                {account.providers.map((id) => (
                  // A full navigation, not a client route: the server answers with a redirect to the provider.
                  <a
                    key={id}
                    role="menuitem"
                    href={`/api/auth/${id}`}
                    className="font-sinhala block rounded-xl border border-gold-400/40 bg-gold-400/10 px-3 py-2 text-sm font-semibold text-gold-100 hover:bg-gold-400/20"
                  >
                    {t.signInWith(PROVIDER_LABEL[id] ?? id)}
                  </a>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {failed && !user && (
        <p role="alert" className="font-sinhala absolute right-0 mt-2 w-64 rounded-xl border border-red-400/40 bg-cosmic-900 p-2 text-xs text-red-200">
          {t.signInFailed}
        </p>
      )}
    </div>
  );
}
