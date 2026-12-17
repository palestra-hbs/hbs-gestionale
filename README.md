# Gestionale Palestra

Base iniziale Next.js + Supabase.

## Requisiti
- Node.js LTS
- Account/progetto Supabase già creato
- Account Supabase Auth già creato e profilo corrispondente in `public.profili_utente`

## Installazione
1. Aprire questa cartella in VS Code.
2. Copiare `.env.example` in `.env.local`.
3. Inserire URL del progetto Supabase e Publishable key.
4. Nel terminale eseguire `npm install`.
5. Eseguire `npm run dev`.
6. Aprire http://localhost:3000.

## Nota sulla sicurezza
Il proxy controlla la sessione Supabase per proteggere le pagine. Le autorizzazioni effettive sui dati devono comunque essere applicate da RLS in Supabase. Non inserire mai la `service_role` key in variabili `NEXT_PUBLIC_*` o nel browser.

La dashboard è una base grafica iniziale: i numeri sono segnaposto e verranno collegati alle tabelle dopo la verifica del profilo e dei permessi.
