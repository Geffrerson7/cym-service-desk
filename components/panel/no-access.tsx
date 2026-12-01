import { NO_ACCESS } from "@/services/authorization";

/** Se muestra cuando el rol del usuario no puede ver la pantalla. */
export function NoAccess({ message = NO_ACCESS }: { message?: string }) {
  return (
    <section
      role="alert"
      className="rounded-2xl border border-line bg-card p-6 text-center"
    >
      <p className="font-medium text-fg">{message}</p>
    </section>
  );
}
