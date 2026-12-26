import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Drawing } from "../components/Drawing";
import { Screen } from "../components/Screen";
import { explain } from "../lib/problems";
import { enterPasscode, ReadError } from "../lib/read";

export function Passcode({ problem, onDone }: { problem?: string; onDone: () => void }) {
  const [passcode, setPasscode] = useState("");
  const [help, setHelp] = useState(problem ?? "Du brauchst es nur einmal auf diesem Gerät.");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !passcode.trim()) return;
    setBusy(true);
    try {
      await enterPasscode(passcode.trim());
      onDone();
    } catch (e) {
      const reason = e instanceof ReadError ? e.reason : "other";
      setHelp(
        reason === "passcode" ? "Das Passwort stimmt nicht."
        : reason === "offline" || reason === "lost" ? "Keine Verbindung. Prüf deine Internetverbindung und versuch es nochmal."
        : explain(e, [1], 1).help.replace("Beim Lesen", "Beim Prüfen"),
      );
      setBusy(false);
    }
  }

  return (
    <Screen
      label="Hallo"
      title="Passwort, bitte."
      help={help}
      actions={
        <form onSubmit={submit}>
          <input className="field" type="password" aria-label="Passwort" autoComplete="current-password" value={passcode} onChange={(e) => setPasscode(e.target.value)} />
          <Button type="submit" aria-disabled={busy}>{busy ? "Wird geprüft" : "Weiter"}</Button>
        </form>
      }
    >
      <Drawing name="gramophone" />
    </Screen>
  );
}
