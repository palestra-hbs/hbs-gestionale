
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Users,
  Dumbbell,
  CalendarDays,
  ClipboardCheck,
  Wallet,
  ChartNoAxesCombined,
  UserCog,
  LockKeyhole,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";

const items = [
  { label: "Istruttori", href: "/istruttori", icon: Users },
  { label: "Discipline", href: "/discipline", icon: Dumbbell },
  { label: "Corsi e orari", href: "/corsi", icon: CalendarDays },
  { label: "Calendario presenze", href: "/calendario", icon: ClipboardCheck },
  { label: "Compensi mensili", href: "/compensi", icon: Wallet },
  {
    label: "Affluenza e statistiche",
    href: "/affluenza",
    icon: ChartNoAxesCombined,
  },
];

export default function Sidebar() {
  const pathname = usePathname();

  const [ruolo, setRuolo] = useState<string | null>(null);

  useEffect(() => {
    async function caricaRuolo() {
      const supabase = createClient();

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setRuolo("");
        return;
      }

      const { data: profilo } = await supabase
        .from("profili_utente")
        .select("ruolo")
        .eq("id", user.id)
        .maybeSingle();

      setRuolo(profilo?.ruolo ?? "");
    }

    caricaRuolo();
  }, []);

  const menuItems = [
    ...items,

    ...(ruolo === "amministratore"
      ? [
          {
            label: "Gestione utenti",
            href: "/utenti",
            icon: UserCog,
          },
        ]
      : []),

    ...(ruolo === "responsabile" || ruolo === "segretario"
      ? [
          {
            label: "Cambia password",
            href: "/cambia-password",
            icon: LockKeyhole,
          },
        ]
      : []),
  ];

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-logo">
          <img src="/images/logo-hbs.png" alt="Logo HBS" />
        </div>

        <div>
          <strong>HBS</strong>
          <span>Palestra</span>
        </div>
      </div>

      <p className="sidebar-section-label">MENU PRINCIPALE</p>

      <nav className="sidebar-nav">
        {menuItems.map((item) => {
          const Icon = item.icon;

          const active =
            pathname === item.href ||
            pathname.startsWith(item.href + "/");

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`sidebar-link${active ? " active" : ""}`}
            >
              <Icon size={18} strokeWidth={1.9} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        <span className="status-dot" />
        Sistema gestionale
      </div>
    </aside>
  );
}
