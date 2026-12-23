import { Eye, EyeOff, LockIcon } from "lucide-react";
import { useState } from "react";
import { passwordStrength } from "../lib/password";
import { Field } from "./ui";

interface PasswordFieldProps {
  label?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  showStrength?: boolean;
  required?: boolean;
}

/** Password input with a show/hide toggle and an optional strength hint. */
export default function PasswordField({
  label = "Password",
  name = "password",
  value,
  onChange,
  autoComplete,
  showStrength = false,
  required = true,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const strength = passwordStrength(value);

  const hint = showStrength ? (
    value ? (
      <span className="flex items-center gap-2">
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`h-1 w-6 rounded-full ${i < strength.score ? strength.color : "bg-zinc-800"}`}
            />
          ))}
        </span>
        <span>{strength.label}</span>
      </span>
    ) : (
      "At least 8 characters. A short phrase is easy to remember and hard to guess."
    )
  ) : undefined;

  return (
    <Field
      label={label}
      name={name}
      icon={LockIcon}
      type={visible ? "text" : "password"}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      autoComplete={autoComplete}
      minLength={autoComplete === "new-password" ? 8 : undefined}
      maxLength={128}
      required={required}
      hint={hint}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="text-zinc-500 transition-colors hover:text-zinc-300"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      }
    />
  );
}
