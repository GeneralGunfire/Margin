# Audit: moving off Supabase (working checklist, removed at cleanup)

- [ ] src/lib/supabase.ts -> src/lib/store/
- [ ] src/lib/auth.tsx -> local active profile
- [ ] src/lib/authErrors.ts -> delete
- [ ] src/main.tsx -> profile guard and picker
- [ ] src/hooks/useProgress.ts, useAvatarUrl.ts
- [ ] pages: Login, ForgotPassword, ResetPassword, CalendarPage, Dashboard, PastPapers, SettingsPage, LessonPage, Library
- [ ] scripts/sync-content.mjs -> writes src/data/curriculum.json
- [ ] supabase/, .env*, vite.config.ts env loader, package.json
- [ ] README.md, docs/PROJECT_STATUS.md, research/BRIEF.md
