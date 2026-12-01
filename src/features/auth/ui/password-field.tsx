"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type Ref } from "react";
import { Button, Input, Label } from "@/shared/ui";
import { fieldClass } from "./text-entry";

export function PasswordField({
  id,
  label,
  value,
  onChange,
  error,
  autoComplete,
  disabled,
  name,
  inputRef,
  hint,
  visibilityLabel = "password",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoComplete: string;
  disabled?: boolean;
  name: string;
  inputRef?: Ref<HTMLInputElement>;
  hint?: string;
  visibilityLabel?: string;
}) {
  const [visible, setVisible] = useState(false);
  const errorId = error ? `${id}-error` : undefined;
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy = [hintId, errorId].filter((value): value is string => Boolean(value)).join(" ");

  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <div className="relative mt-1">
        <Input
          ref={inputRef}
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          disabled={disabled}
          autoComplete={autoComplete}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          maxLength={128}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={`pr-12 ${fieldClass}`}
          onChange={(event) => onChange(event.target.value)}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute top-1/2 right-1 -translate-y-1/2"
          aria-label={visible ? `Hide ${visibilityLabel}` : `Show ${visibilityLabel}`}
          aria-pressed={visible}
          aria-controls={id}
          disabled={disabled}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
        </Button>
      </div>
      {hint ? (
        <p id={hintId} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
