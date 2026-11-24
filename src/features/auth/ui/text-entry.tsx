"use client";

import type { Ref } from "react";
import { Input, Label } from "@/shared/ui";

const fieldClass = "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-brand/30";

export function TextEntry({
  id,
  label,
  type = "text",
  value,
  onChange,
  error,
  autoComplete,
  disabled,
  name,
  inputMode,
  inputRef,
}: {
  id: string;
  label: string;
  type?: "text" | "email";
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoComplete?: string;
  disabled?: boolean;
  name: string;
  inputMode?: "text" | "email";
  inputRef?: Ref<HTMLInputElement>;
}) {
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        ref={inputRef}
        id={id}
        name={name}
        type={type}
        value={value}
        disabled={disabled}
        autoComplete={autoComplete}
        inputMode={inputMode}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className={`mt-1 ${fieldClass}`}
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? (
        <p id={errorId} role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export { fieldClass };
