import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check, ImagePlus, Minus, Monitor, Moon, Plus, Sun, Trash2 } from "lucide-react";
import { ACCENTS, RADII, useAppearance, type AccentKey, type ThemeMode } from "@/lib/appearance";
import { ReadingPanel } from "@/components/lesson/ReaderSettings";
import { cn } from "@/lib/utils";
import { useWeeklyGoal } from "@/lib/prefs";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useAvatarUrl } from "@/hooks/useAvatarUrl";
import { Btn } from "@/components/ui/btn";
import { Checkbox } from "@/components/ui/checkbox";
import { Note } from "@/components/ui/note";
import { SubjectTag } from "@/components/ui/ui";
import { PageHead } from "@/components/page";
import PasswordInput from "@/components/auth/PasswordInput";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;
const SIZE = 256;

/** Centre-crop to a square and shrink to 256 px in the browser before anything is uploaded. */
async function squareBlob(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error("That file could not be read as a picture."));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = SIZE;
    c.height = SIZE;
    const g = c.getContext("2d");
    if (!g) throw new Error("This browser cannot resize pictures.");
    g.imageSmoothingQuality = "high";
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIZE, SIZE);
    return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Could not prepare the picture."))), "image/jpeg", 0.9));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="border-b border-border pb-8 last:border-b-0">
      <h2 className="text-lg font-semibold tracking-tight text-foreground">{title}</h2>
      {sub && <p className="mt-1 max-w-xl text-sm text-muted-foreground">{sub}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}


const TABS = [
  { id: "profile", label: "Profile" },
  { id: "appearance", label: "Appearance" },
  { id: "study", label: "Study" },
  { id: "reading", label: "Reading" },
  { id: "security", label: "Security" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const seg = (on: boolean) =>
  cn("h-9 flex-1 rounded-lg border px-3 text-xs font-medium transition-colors", on ? "border-transparent bg-foreground text-background" : "border-border hover:bg-secondary");
const lbl = "mb-2 block text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground";

function AppearanceTab() {
  const { appearance: a, setAppearance, reset } = useAppearance();
  const modes: { id: ThemeMode; label: string; icon: typeof Sun }[] = [
    { id: "dark", label: "Dark", icon: Moon },
    { id: "light", label: "Light", icon: Sun },
    { id: "system", label: "System", icon: Monitor },
  ];
  return (
    <div className="space-y-6">
      <Section title="Theme" sub="Dark is easiest on the eyes at night. System follows your device.">
        <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Theme">
          {modes.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" role="radio" aria-checked={a.theme === id} onClick={() => setAppearance({ theme: id })}
              className={cn("flex flex-col items-center gap-2 rounded-xl border p-4 text-xs font-medium transition-colors", a.theme === id ? "border-primary bg-primary/10 ring-1 ring-primary" : "border-border hover:bg-secondary")}>
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Accent colour" sub="Used for buttons, links, progress and the Margin logo.">
        <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Accent colour">
          {(Object.keys(ACCENTS) as AccentKey[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={a.accent === k} aria-label={ACCENTS[k].label} title={ACCENTS[k].label} onClick={() => setAppearance({ accent: k })}
              className={cn("grid size-10 place-items-center rounded-full ring-offset-2 ring-offset-background transition-shadow", a.accent === k && "ring-2 ring-foreground")} style={{ background: ACCENTS[k].color, color: ACCENTS[k].on }}>
              {a.accent === k && <Check className="size-4" strokeWidth={3} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Shape and motion">
        <div className="grid gap-5">
          <div>
            <span className={lbl}>Corners</span>
            <div className="flex gap-1.5" role="radiogroup" aria-label="Corners">
              {(Object.keys(RADII) as (keyof typeof RADII)[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={a.radius === k} className={seg(a.radius === k)} onClick={() => setAppearance({ radius: k })}>
                  {k === "sharp" ? "Sharp" : k === "default" ? "Default" : "Round"}
                </button>
              ))}
            </div>
          </div>
        </div>
        <label className="mt-5 flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" className="mt-1 size-4 accent-primary" checked={!a.motion} onChange={(e) => setAppearance({ motion: !e.target.checked })} />
          <span>
            <span className="font-medium">Reduce motion</span>
            <span className="block text-xs text-muted-foreground">Turns off animations and slide effects.</span>
          </span>
        </label>
      </Section>

      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>Saved on this device.</span>
        <button type="button" onClick={reset} className="underline underline-offset-4 hover:text-foreground">Reset appearance</button>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { profile, session, subjects, mySubjectIds, setSubjectTicked, refreshProfile, signOut } = useAuth();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab: TabId = TABS.some((t) => t.id === params.get("tab")) ? (params.get("tab") as TabId) : "profile";
  const [goal, setGoal] = useWeeklyGoal();
  const avatar = useAvatarUrl(profile?.avatar_url);
  const pick = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [pending, setPending] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState<"profile" | "password" | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  useEffect(() => {
    setName(profile?.display_name ?? "");
    setTag(profile?.public_tag ?? "");
  }, [profile]);
  useEffect(() => () => {
    if (pending) URL.revokeObjectURL(pending.url);
  }, [pending]);

  const say = (ok: boolean, t: string) => setMsg({ ok, t });
  const dirty = !!pending || name.trim() !== (profile?.display_name ?? "") || tag.trim().toUpperCase() !== (profile?.public_tag ?? "");

  async function choose(f: File | undefined) {
    if (!f) return;
    setMsg(null);
    if (!TYPES.includes(f.type)) return say(false, "Use a JPEG, PNG or WebP picture.");
    if (f.size > MAX_BYTES) return say(false, "That picture is larger than 2 MB. Choose a smaller one.");
    try {
      const blob = await squareBlob(f);
      setPending({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      say(false, (e as Error).message);
    }
  }

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy("profile");
    setMsg(null);
    try {
      const uid = session!.user.id;
      let path = profile?.avatar_url ?? null;
      if (pending) {
        const next = `${uid}/avatar-${Date.now()}.jpg`;
        const up = await supabase.storage.from("avatars").upload(next, pending.blob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        if (path) await supabase.storage.from("avatars").remove([path]);
        path = next;
      }
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: name.trim(), public_tag: tag.trim().toUpperCase().slice(0, 4), avatar_url: path })
        .eq("id", uid);
      if (error) throw error;
      setPending(null);
      await refreshProfile();
      say(true, "Saved.");
    } catch (err) {
      say(false, (err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const removePicture = async () => {
    if (!profile?.avatar_url) return setPending(null);
    await supabase.storage.from("avatars").remove([profile.avatar_url]);
    const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", session!.user.id);
    if (error) return say(false, error.message);
    await refreshProfile();
    say(true, "Picture removed.");
  };

  const changePw = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (pw.length < 8) return say(false, "Use at least 8 characters.");
    if (pw !== pw2) return say(false, "The two passwords don't match.");
    setBusy("password");
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(null);
    if (error) return say(false, error.message);
    setPw("");
    setPw2("");
    say(true, "Password changed.");
  };

  const shown = pending?.url ?? avatar;

  return (
    <div className="space-y-10">
      <PageHead kicker="Settings" title="Make Margin yours" sub="Profile, look and feel, study goals, reading and security." />
      <div className="grid gap-8 lg:grid-cols-[11rem_1fr] lg:gap-12">
        <div role="tablist" aria-label="Settings sections" aria-orientation="vertical" className="flex gap-1 overflow-x-auto lg:sticky lg:top-8 lg:flex-col lg:self-start">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setParams(t.id === "profile" ? {} : { tab: t.id }, { replace: true })}
              className={cn("shrink-0 rounded-xl px-4 py-2.5 text-left text-sm transition-colors", tab === t.id ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground")}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="min-w-0 max-w-2xl space-y-8">
      {msg && <Note ok={msg.ok}>{msg.t}</Note>}

      {tab === "appearance" && <AppearanceTab />}

      {tab === "reading" && (
        <Section title="Reading and display" sub="Background, typeface, text size, spacing and width apply across all of Margin. The Aa button on a lesson changes the same settings.">
          <ReadingPanel />
        </Section>
      )}

      {tab === "profile" && (
      <>
      <Section title="Profile">
        <form onSubmit={saveProfile} className="space-y-6">
          <div className="flex flex-wrap items-center gap-4">
            <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-secondary text-lg font-semibold text-foreground">
              {shown ? <img src={shown} alt="Your picture" className="size-full object-cover" /> : tag || name.slice(0, 1) || "?"}
            </span>
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-2">
                <Btn size="sm" variant="secondary" onClick={() => pick.current?.click()}>
                  <ImagePlus aria-hidden="true" /> {shown ? "Change photo" : "Upload photo"}
                </Btn>
                {(profile?.avatar_url || pending) && (
                  <Btn size="sm" variant="ghost" onClick={() => (pending ? setPending(null) : removePicture())}>
                    <Trash2 aria-hidden="true" /> {pending ? "Discard" : "Remove"}
                  </Btn>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">JPEG, PNG or WebP up to 2 MB, cropped square before upload.</p>
            </div>
            <input
              ref={pick}
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              className="hidden"
              onChange={(e) => {
                void choose(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="dn" className="text-xs font-medium text-muted-foreground">Display name</label>
              <input
                id="dn"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm transition-colors hover:border-muted-foreground/60 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring"
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <p className="text-[11px] text-muted-foreground">Shown on past papers you upload.</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="tag" className="text-xs font-medium text-muted-foreground">Public tag</label>
              <input
                id="tag"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm uppercase transition-colors hover:border-muted-foreground/60 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring"
                value={tag}
                maxLength={4}
                onChange={(e) => setTag(e.target.value)}
                required
              />
              <p className="text-[11px] text-muted-foreground">Initials, up to four letters.</p>
            </div>
          </div>

          <div>
            <Btn type="submit" size="sm" variant="primary" disabled={!dirty} loading={busy === "profile"}>
              {busy === "profile" ? "Saving" : "Save profile"}
            </Btn>
          </div>
        </form>
      </Section>

      </>
      )}

      {tab === "study" && (
      <>
      <Section title="Subjects" sub="Unticked subjects are hidden from your Library, Past Papers and Calendar.">
        <ul className="grid gap-x-8 sm:grid-cols-2">
          {subjects.map((s) => (
            <li key={s.id} className="border-b border-border py-2.5">
              <Checkbox checked={mySubjectIds.has(s.id)} onChange={(v) => setSubjectTicked(s.id, v)} className="w-full items-center">
                <SubjectTag name={s.name} color={s.color} />
              </Checkbox>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Weekly goal" sub="Lessons you aim to finish each week. Tracked on your dashboard and saved on this device.">
        <div className="flex items-center gap-3">
          <Btn size="icon-sm" aria-label="Fewer lessons per week" onClick={() => setGoal(goal - 1)} disabled={goal <= 1}>
            <Minus aria-hidden="true" />
          </Btn>
          <span className="w-24 text-center" aria-live="polite">
            <span className="text-xl font-semibold tabular-nums">{goal}</span>
            <span className="ml-1.5 text-xs text-muted-foreground">per week</span>
          </span>
          <Btn size="icon-sm" aria-label="More lessons per week" onClick={() => setGoal(goal + 1)} disabled={goal >= 50}>
            <Plus aria-hidden="true" />
          </Btn>
        </div>
      </Section>

      </>
      )}

      {tab === "security" && (
      <>
      <Section title="Password">
        <form onSubmit={changePw} className="grid max-w-sm gap-3">
          <PasswordInput name="new-password" autoComplete="new-password" placeholder="New password" aria-label="New password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <PasswordInput name="confirm-password" autoComplete="new-password" placeholder="Repeat new password" aria-label="Repeat new password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          <div>
            <Btn type="submit" size="sm" disabled={!pw} loading={busy === "password"}>
              Update password
            </Btn>
          </div>
        </form>
      </Section>

      <Section title="Account">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">Signed in as <span className="text-foreground">{session?.user.email}</span></p>
          <Btn
            size="sm"
            variant="secondary"
            onClick={async () => {
              nav("/login", { replace: true });
              await signOut();
            }}
          >
            Sign out
          </Btn>
        </div>
      </Section>
      </>
      )}
        </div>
      </div>
    </div>
  );
}
