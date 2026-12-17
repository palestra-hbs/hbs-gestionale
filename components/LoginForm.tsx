
"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    console.log("LOGIN: handleSubmit avviato");

    setLoading(true);
    setError("");

    try {
      const supabase = createClient();

      console.log("LOGIN: client Supabase creato");
      console.log("LOGIN: invio richiesta autenticazione");

      const { error: signInError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (signInError) {
        console.error("LOGIN: errore autenticazione:", signInError);

        setError("Email o password non corretti.");
        return;
      }

      console.log("LOGIN: autenticazione completata");

      router.replace(searchParams.get("next") || "/dashboard");
      router.refresh();
    } catch (error) {
      console.error("LOGIN: errore durante la procedura:", error);

      setError(
        "Impossibile collegarsi. Controlla la configurazione Supabase."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-form-container">

      {/* LOGO HBS */}

      <div className="login-form-logo">
        <img
          src="/images/logo-hbs.png"
          alt="Heart Beat Sport"
        />
      </div>

      {/* INTESTAZIONE */}

      <div className="login-intro">
        <h2>Benvenuto!</h2>
        <p>Accedi al gestionale di HBS</p>
      </div>

      {/* FORM DI ACCESSO */}

      <form className="login-form" onSubmit={handleSubmit}>
        <label htmlFor="email">Email</label>

        <div className="login-input-wrap">
          <Mail size={18} />

          <input
            id="email"
            type="email"
            autoComplete="username"
            placeholder="nome@esempio.it"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <label htmlFor="password">Password</label>

        <div className="login-input-wrap">
          <LockKeyhole size={18} />

          <input
            id="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Inserisci la password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button
            className="password-toggle"
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={
              showPassword ? "Nascondi password" : "Mostra password"
            }
          >
            {showPassword ? (
              <EyeOff size={18} />
            ) : (
              <Eye size={18} />
            )}
          </button>
        </div>

        {error && <p className="login-error">{error}</p>}

        <button
          className="login-submit"
          type="submit"
          disabled={loading}
        >
          {loading ? "Accesso in corso..." : "Accedi"}
        </button>
      </form>

      <div className="login-footer">
        HBS · Heart Beat Sport
      </div>

    </div>
  );
}
