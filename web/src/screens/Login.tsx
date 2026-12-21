import { type FormEvent, useId, useState } from "react";
import { codeErrorKey, isValidEmail, loginErrorKey, redirectUrl } from "../auth";
import { type Language, t, type TextKey } from "../i18n";
import { getSupabase } from "../supabase";

type Stage =
  | { name: "email"; error?: TextKey }
  | { name: "sending" }
  | { name: "sent"; email: string; error?: TextKey }
  | { name: "checking"; email: string };

// Step 0 of the flow: signing in with the code from an email. The email holds no link since
// 21 December 2026 (supabase/templates/magic_link.html). The website still takes a student who
// arrives through a link from an older email.
export function Login({ language }: { language: Language }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<Stage>({ name: "email" });
  const emailId = useId();
  const codeId = useId();

  async function sendLink(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (!isValidEmail(address)) {
      setStage({ name: "email", error: "loginInvalidEmail" });
      return;
    }
    setStage({ name: "sending" });
    const { error } = await getSupabase().auth.signInWithOtp({
      email: address,
      options: { emailRedirectTo: redirectUrl(window.location) },
    });
    if (error) {
      setStage({ name: "email", error: loginErrorKey(error) });
      return;
    }
    setCode("");
    setStage({ name: "sent", email: address });
  }

  async function checkCode(event: FormEvent) {
    event.preventDefault();
    if (stage.name !== "sent") return;
    const token = code.replace(/\s+/g, "");
    if (token.length < 6) {
      setStage({ ...stage, error: "loginCodeInvalid" });
      return;
    }
    setStage({ name: "checking", email: stage.email });
    const { error } = await getSupabase().auth.verifyOtp({ email: stage.email, token, type: "email" });
    if (error) {
      setStage({ name: "sent", email: stage.email, error: codeErrorKey(error) });
    }
    // On success the session listener in App takes over.
  }

  if (stage.name === "email" || stage.name === "sending") {
    const sending = stage.name === "sending";
    const error = stage.name === "email" ? stage.error : undefined;
    return (
      <section className="card">
        <h2>{t(language, "loginTitle")}</h2>
        <p>{t(language, "loginIntro")}</p>
        <form onSubmit={sendLink} noValidate>
          <label htmlFor={emailId}>{t(language, "loginEmailLabel")}</label>
          <input
            id={emailId}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            placeholder={t(language, "loginEmailPlaceholder")}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${emailId}-error` : undefined}
            disabled={sending}
            required
          />
          {error && (
            <p className="error" id={`${emailId}-error`} role="alert">
              {t(language, error)}
            </p>
          )}
          <button type="submit" className="primary" disabled={sending}>
            {sending ? t(language, "loginSending") : t(language, "loginSend")}
          </button>
        </form>
        <p className="muted small">{t(language, "loginPrivacy")}</p>
      </section>
    );
  }

  const checking = stage.name === "checking";
  const error = stage.name === "sent" ? stage.error : undefined;
  return (
    <section className="card">
      <h2>{t(language, "loginTitle")}</h2>
      <p role="status">{t(language, "loginSent", { email: stage.email })}</p>
      <p>{t(language, "loginSentHelp")}</p>
      <form onSubmit={checkCode} noValidate>
        <label htmlFor={codeId}>{t(language, "loginCodeLabel")}</label>
        <input
          id={codeId}
          type="text"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${codeId}-error` : undefined}
          disabled={checking}
        />
        {error && (
          <p className="error" id={`${codeId}-error`} role="alert">
            {t(language, error)}
          </p>
        )}
        <button type="submit" className="primary" disabled={checking}>
          {checking ? t(language, "loginCodeChecking") : t(language, "loginCodeSubmit")}
        </button>
      </form>
      <p className="actions">
        <button type="button" className="link" onClick={() => setStage({ name: "email" })} disabled={checking}>
          {t(language, "loginResend")}
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            setEmail("");
            setStage({ name: "email" });
          }}
          disabled={checking}
        >
          {t(language, "loginOtherEmail")}
        </button>
      </p>
    </section>
  );
}
