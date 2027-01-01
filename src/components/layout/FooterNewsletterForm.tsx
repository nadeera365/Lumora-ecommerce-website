"use client";

// This file renders a validated client-side newsletter placeholder form for the storefront footer.
import { useState, type FormEvent } from "react";
import { Button, Input } from "@/components/ui";

// This pattern checks basic email structure before displaying the coming-soon confirmation.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// This component prevents full-page GET reloads and shows an honest inline newsletter status message.
export function FooterNewsletterForm() {
  const [email, setEmail] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // This handler validates email format and displays a non-persistent coming-soon notice.
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (!EMAIL_PATTERN.test(trimmed)) {
      setStatusMessage("");
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    setErrorMessage("");
    setStatusMessage("Newsletter sign-up is coming soon. Thanks for your interest in Lumora.");
    setEmail("");
  };

  return (
    <div className="mt-4 grid gap-2">
      <form noValidate onSubmit={handleSubmit} className="flex gap-2">
        <Input
          type="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (errorMessage) setErrorMessage("");
          }}
          required
          aria-label="Email address"
          placeholder="Your email"
          className="min-w-0 flex-1"
        />
        <Button type="submit" size="md" variant="secondary">
          Join
        </Button>
      </form>
      {errorMessage ? (
        <p role="alert" className="text-xs text-danger-bg">
          {errorMessage}
        </p>
      ) : null}
      {statusMessage ? (
        <p role="status" className="text-xs text-primary-foreground/85">
          {statusMessage}
        </p>
      ) : null}
    </div>
  );
}
