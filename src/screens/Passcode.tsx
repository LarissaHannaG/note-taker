import { useState, type FormEvent } from "react";
import { Button } from "../components/Button";
import { Drawing } from "../components/Drawing";
import { Screen } from "../components/Screen";
import { explain } from "../lib/problems";
import { enterPasscode, ReadError } from "../lib/read";

export function Passcode({ problem, onDone }: { problem?: string; onDone: () => void }) {
  const [passcode, setPasscode] = useState("");
  const [help, setHelp] = useState(problem ?? "You only need it once on this device.");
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
        reason === "passcode" ? "That passcode isn't right."
        : reason === "offline" || reason === "lost" ? "No connection. Check your internet, then try again."
        : explain(e, [1], 1).help.replace("while reading", "while checking"),
      );
      setBusy(false);
    }
  }

  return (
    <Screen
      label="Hello"
      title="Passcode, please."
      help={help}
      actions={
        <form onSubmit={submit}>
          <input className="field" type="password" aria-label="Passcode" autoComplete="current-password" value={passcode} onChange={(e) => setPasscode(e.target.value)} />
          <Button type="submit" aria-disabled={busy}>{busy ? "Checking" : "Continue"}</Button>
        </form>
      }
    >
      <Drawing name="gramophone" />
    </Screen>
  );
}
