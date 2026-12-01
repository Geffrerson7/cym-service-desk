"use client";

import {
  type ChangeEvent,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFormValidation } from "@/components/ui/use-form-validation";
import { loginSchema } from "@/lib/schemas/auth";

import { loginAction } from "./actions";

function isAutofilled(input: HTMLInputElement | null): boolean {
  if (!input) return false;
  try {
    return input.matches(":autofill");
  } catch {
    return input.matches(":-webkit-autofill");
  }
}

export function LoginForm() {
  const [state, formAction, isPending] = useActionState(loginAction, null);
  // Controlados: el correo no se borra si el intento falla y el botón sabe si falta algo.
  const [values, setValues] = useState({ email: "", password: "" });
  const { isValid, errorFor, touch } = useFormValidation(loginSchema, values);

  // Chrome autocompleta sin avisar a la página hasta que la persona interactúa:
  // si ambos campos están autocompletados, se permite enviar.
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [autofilled, setAutofilled] = useState(false);
  useEffect(() => {
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      if (isAutofilled(emailRef.current) && isAutofilled(passwordRef.current)) {
        setAutofilled(true);
        window.clearInterval(timer);
      } else if (attempts >= 10) {
        window.clearInterval(timer);
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, []);

  const canSubmit = isValid || autofilled;

  function bind(field: "email" | "password") {
    return {
      id: field,
      name: field,
      value: values[field],
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setValues((current) => ({ ...current, [field]: event.target.value })),
      onBlur: () => touch(field),
      error: errorFor(field),
      disabled: isPending,
    };
  }

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <Input
        {...bind("email")}
        ref={emailRef}
        type="email"
        label="Correo"
        autoComplete="username"
        inputMode="email"
        required
      />
      <Input
        {...bind("password")}
        ref={passwordRef}
        type="password"
        label="Contraseña"
        autoComplete="current-password"
        required
      />

      {state && !state.ok ? <Alert variant="error">{state.error}</Alert> : null}

      <Button
        type="submit"
        disabled={!canSubmit}
        pending={isPending}
        className="w-full"
      >
        {isPending ? "Ingresando…" : "Ingresar"}
      </Button>
    </form>
  );
}
