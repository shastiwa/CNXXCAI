"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { Role } from "@prisma/client";
import { ROLE_LABELS, ROLES_ADMIN, ROLES_WORK_CASES } from "@/lib/roles";

export default function Nav({ email, role }: { email: string; role: Role }) {
  const router = useRouter();
  const path = usePathname();
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }
  // Menu links only follow the server's rules. Each page and API route checks the role again.
  const links: [string, string][] = [
    ["/dashboard", "Dashboard"],
    ["/responses", "Responses"],
    ["/surveys", "Surveys"],
    ...(ROLES_WORK_CASES.includes(role) ? [["/cases", "Cases"] as [string, string]] : []),
    ...(ROLES_ADMIN.includes(role) ? [["/admin", "Admin"] as [string, string]] : []),
  ];
  return (
    <nav aria-label="Main">
      <Link className="brand" href="/dashboard"><span className="logo" aria-hidden="true">S</span>SolvNow XC AI</Link>
      {links.map(([href, label]) => (
        <Link key={href} className="link" href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>
      ))}
      <span className="spacer" />
      <span className="who"><b>{email}</b><span className="role">{ROLE_LABELS[role]}</span></span>
      <button className="secondary" onClick={logout}>Sign out</button>
    </nav>
  );
}
