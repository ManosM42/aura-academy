import { createFileRoute, Outlet } from "@tanstack/react-router";

// Layout for everything under /admin/challenges.
//   admin.challenges.index.tsx        -> the list        (/admin/challenges)
//   admin.challenges.$challengeId.tsx -> review + table  (/admin/challenges/<id>)
// A parent route MUST render <Outlet />, otherwise the URL changes but the child page never appears.
export const Route = createFileRoute("/admin/challenges")({ component: () => <Outlet /> });
