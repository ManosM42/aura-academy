// src/routes/profile.tsx
import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, Trash2 } from "lucide-react";
import { updateMyProfile, uploadAvatar } from "@/lib/queries";
import { useAuth } from "@/lib/useAuth";
import { ErrorState, LoadingSkeleton } from "@/components/aura/States";
import SubscriptionCard from "@/components/aura/SubscriptionCard";
import ForzaBravaPerk from "@/components/aura/ForzaBravaPerk";
import CompletedCourses from "@/components/aura/CompletedCourses";
import CreatePortfolioButton from "@/components/aura/portfolio/CreatePortfolioButton";
import { useI18n } from "@/lib/i18n";


export const Route = createFileRoute("/profile")({ component: ProfilePage });

function ProfilePage() {
  const { t } = useI18n();
  const { profile, loading, session, refresh } = useAuth();

  const [form, setForm] = useState({
    full_name: "",
    headline: "",
    bio: "",
    city: "",
    instagram: "",
  });
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name ?? "",
        headline: profile.headline ?? "",
        bio: profile.bio ?? "",
        city: profile.city ?? "",
        instagram: profile.instagram ?? "",
      });
      setAvatarUrl(profile.avatar_url ?? null);
    }
  }, [profile]);

  async function handleAvatar(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setMsg(null);
    try {
      const url = await uploadAvatar(file);
      await updateMyProfile({ avatar_url: url });
      setAvatarUrl(url);
      refresh();
      setMsg(t("pfl.1"));
    } catch (e) {
      setMsg(t("pfl.2") + (e as Error).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleSave() {
    setBusy(true);
    setMsg(null);
    try {
      await updateMyProfile(form);
      refresh();
      setMsg(t("pfl.3"));
    } catch (e) {
      setMsg(t("pfl.2") + (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const field =
    "w-full rounded-xl border border-white/10 bg-black/40 p-3 text-sm text-white/90 outline-none focus:border-white/30";

  if (loading) {
    return (
      <main className="aura-page mx-auto min-h-screen max-w-2xl px-6 pb-12 text-white">
        <LoadingSkeleton rows={4} />
      </main>
    );
  }

  if (!session || !profile) {
    return (
      <main className="aura-page mx-auto min-h-screen max-w-2xl px-6 pb-12 text-white">
        <ErrorState message={t("pf.1")} />
      </main>
    );
  }

  const initials = (form.full_name || "?")
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

    return (
    <main className="aura-page mx-auto min-h-screen max-w-2xl px-6 pb-12 text-white">
      <CreatePortfolioButton userId={session.user.id} />

      <header className="mb-8">
        <p className="text-xs uppercase tracking-[0.3em] text-white/40">
          {t("pf.2")}
        </p>
        <h1 className="mt-2 text-2xl font-semibold">{t("pf.3")}</h1>
      </header>

      {/* Avatar */}
      <section className="mb-8 flex items-center gap-5">
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={t("pf.4")}
            className="h-20 w-20 rounded-full object-cover ring-1 ring-white/20"
          />
        ) : (
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white/10 text-lg font-medium text-white/70">
            {initials || "?"}
          </span>
        )}
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleAvatar(e.target.files?.[0])}
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="rounded-lg border border-white/15 px-4 py-2 text-sm text-white/80 transition hover:bg-white/10 disabled:opacity-50"
          >
            {uploading ? t("pfl.4") : t("pfl.5")}
          </button>
          <p className="mt-1 text-xs text-white/40">{t("pf.5")}</p>
        </div>
      </section>

      {/* Read-only status */}
      <section className="mb-8 grid grid-cols-3 gap-4 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-center text-sm">
        <div>
          <p className="text-xs uppercase tracking-wide text-white/40">{t("pf.6")}</p>
          <p className="mt-1 text-white/80">{profile.role}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-white/40">{t("pf.7")}</p>
          <p className="mt-1 text-white/80">{profile.level}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-white/40">{t("pf.8")}</p>
          <p className="mt-1 text-white/80">{profile.status}</p>
        </div>
      </section>

      {/* Το αγορασμένο πακέτο. Το session είναι ήδη narrowed από το
          `if (!session || !profile)` guard παραπάνω. */}
      <SubscriptionCard userId={session.user.id} />

      {/* FORZA BRAVA member code: PRO / ELITE see their code, everyone else is invited to upgrade. */}
      <ForzaBravaPerk userId={session.user.id} />

      {/* Ποια courses έχει ολοκληρώσει ο μαθητής */}
      <CompletedCourses />

      {/* Editable fields */}
      <section className="mt-8 space-y-4">
        <Labeled label={t("pf.9")}>
          <input
            className={field}
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          />
        </Labeled>
        <Labeled label={t("pf.10")}>
          <input
            className={field}
            placeholder={t("pf.11")}
            value={form.headline}
            onChange={(e) => setForm({ ...form, headline: e.target.value })}
          />
        </Labeled>
        <Labeled label={t("pf.12")}>
          <textarea
            rows={4}
            className={field}
            placeholder={t("pf.13")}
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
          />
        </Labeled>
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled label={t("pf.14")}>
            <input
              className={field}
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
          </Labeled>
          <Labeled label="Instagram">
            <input
              className={field}
              placeholder="@username"
              value={form.instagram}
              onChange={(e) => setForm({ ...form, instagram: e.target.value })}
            />
          </Labeled>
        </div>
      </section>

      {msg && (
        <p className="mt-4 text-sm text-white/70" role="status">
          {msg}
        </p>
      )}

      <button
        onClick={handleSave}
        disabled={busy}
        className="mt-6 rounded-lg bg-white px-5 py-2.5 text-sm font-medium text-black transition hover:bg-white/90 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
      >
        {busy ? t("pfl.6") : t("pfl.7")}
      </button>

      {/* Danger zone */}
      <section
        aria-labelledby="danger-zone"
        className="mt-16 rounded-2xl border border-red-500/25 bg-red-500/[0.04] p-5 sm:p-6"
      >
        <h2
          id="danger-zone"
          className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-red-300/80"
        >
          <AlertTriangle className="size-4" aria-hidden />
          {t("pf.17")}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-white/55">
          {t("pf.18")}
        </p>
        <Link
          to="/delete/account"
          className="mt-5 inline-flex items-center gap-2 rounded-lg border border-red-400/40 px-4 py-2.5 text-sm font-medium text-red-200 transition hover:border-red-300/70 hover:bg-red-500/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300/50"
        >
          <Trash2 className="size-4" aria-hidden />
          {t("pf.19")}
        </Link>
      </section>
    </main>
  );
}

function Labeled({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-white/70">{label}</span>
      {children}
    </label>
  );
}