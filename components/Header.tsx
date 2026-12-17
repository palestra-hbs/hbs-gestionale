import { createClient } from "@/lib/supabase/server";
import LogoutButton from "@/components/LogoutButton";

export default async function Header() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase
    .from("profili_utente")
    .select("nome,cognome,ruolo")
    .eq("id", user?.id ?? "")
    .maybeSingle();

  const fullName = profile ? `${profile.nome} ${profile.cognome}` : user?.email ?? "Utente";

  return (
    <header className="topbar">
      <div><span className="topbar-caption">AREA AMMINISTRAZIONE</span><h1>Gestionale Palestra</h1></div>
      <div className="topbar-user">
        <div className="user-avatar">{fullName.slice(0, 1).toUpperCase()}</div>
        <div className="user-details"><strong>{fullName}</strong><span>{profile?.ruolo ?? "Account"}</span></div>
        <LogoutButton />
      </div>
    </header>
  );
}
