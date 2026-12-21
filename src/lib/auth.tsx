import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as store from "@/lib/store";
import type { Profile, Subject } from "@/lib/store";

type Ctx = {
  loading: boolean;
  profile: Profile | null; // the active profile
  profiles: Profile[];
  subjects: Subject[]; // all subjects
  mySubjectIds: Set<number>; // ticked in Settings
  mySubjects: Subject[];
  setSubjectTicked: (id: number, ticked: boolean) => Promise<void>;
  switchProfile: (id: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthCtx = createContext<Ctx | null>(null);

async function snapshot() {
  const profiles = await store.listProfiles();
  const active = store.activeProfileId();
  const profile = profiles.find((p) => p.id === active) ?? null;
  return { profiles, profile, mine: new Set(profile ? await store.listUserSubjects(profile.id) : []) };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Awaited<ReturnType<typeof snapshot>> | null>(null);

  const load = useCallback(async () => setState(await snapshot()), []);
  useEffect(() => {
    void load();
    return store.subscribe(() => void load()); // this tab and others
  }, [load]);

  const pid = state?.profile?.id;
  const value = useMemo<Ctx>(
    () => ({
      loading: state === null,
      profile: state?.profile ?? null,
      profiles: state?.profiles ?? [],
      subjects: store.subjects,
      mySubjectIds: state?.mine ?? new Set(),
      mySubjects: store.subjects.filter((s) => state?.mine.has(s.id)),
      setSubjectTicked: async (id, ticked) => {
        if (pid) await store.setUserSubject(pid, id, ticked).catch(() => {}); // the store reports the failure
      },
      switchProfile: async (id) => {
        await store.setActiveProfile(id);
        await load();
      },
      signOut: async () => {
        await store.setActiveProfile(null);
        await load();
      },
    }),
    [state, pid, load],
  );

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}
