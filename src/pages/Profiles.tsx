import { useRef, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ImagePlus } from "lucide-react";
import { useAuth } from "@/lib/auth";
import * as store from "@/lib/store";
import { AVATAR_ACCEPT, avatarDataUrl } from "@/lib/avatar";
import { Input } from "@/components/ui/input";
import { Btn } from "@/components/ui/btn";
import { Note } from "@/components/ui/note";
import Splash from "@/components/Splash";
import AuthShell from "@/components/auth/AuthShell";
import Field, { fieldClass } from "@/components/auth/Field";
import DataTools from "@/components/DataTools";
import LandingStats from "@/components/LandingStats";

/** Choose who is studying, or create a profile. There are no passwords: data stays in this browser. */
export default function Profiles() {
  const { profile, profiles, loading, switchProfile } = useAuth();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/dashboard";
  const pick = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (loading) return <Splash />;
  if (profile) return <Navigate to={from} replace />;

  const open = async (id: string) => {
    await switchProfile(id);
    nav(from, { replace: true });
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const p = await store.createProfile({ display_name: name, avatar_url: avatar });
      await open(p.id);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <AuthShell title="Welcome" description="Choose your profile to carry on studying.">
      <div className="flex flex-col gap-8">
        {!store.storageAvailable() && (
          <Note className="mt-0">This browser is blocking storage, so nothing you do will be kept after you close the page.</Note>
        )}

        {profiles.length > 0 && (
          <ul className="flex flex-col gap-3">
            {profiles.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => open(p.id)}
                  className="flex w-full items-center gap-4 rounded-2xl border border-border p-4 text-left transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring">
                  <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-sm font-semibold ring-1 ring-border">
                    {p.avatar_url ? <img src={p.avatar_url} alt="" className="size-full object-cover" /> : p.public_tag}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">{p.display_name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {profiles.length < store.MAX_PROFILES && (
          <form onSubmit={create} noValidate className="flex flex-col gap-4">
            <Field id="name" label={profiles.length ? "Add the second profile" : "Create your profile"}>
              <Input id="name" className={fieldClass} placeholder="Your name" maxLength={60} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              {avatar && <img src={avatar} alt="Your picture" className="size-10 rounded-full object-cover" />}
              <Btn size="sm" variant="secondary" onClick={() => pick.current?.click()}>
                <ImagePlus aria-hidden="true" /> {avatar ? "Change photo" : "Add a photo (optional)"}
              </Btn>
              <input ref={pick} type="file" accept={AVATAR_ACCEPT} className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) avatarDataUrl(f).then(setAvatar, (err: Error) => setError(err.message));
                }} />
              <Btn type="submit" size="sm" variant="primary" disabled={!name.trim()}>Create profile</Btn>
            </div>
          </form>
        )}

        {error && <Note className="mt-0">{error}</Note>}

        <LandingStats />
        <DataTools canExport={profiles.length > 0} />

        <p className="text-xs text-muted-foreground">
          Everything is saved in this browser only. A private window forgets it when closed, and clearing site data erases it. Export a backup from Settings to keep a copy.
        </p>
      </div>
    </AuthShell>
  );
}
