import { Alert, AlertDescription } from "@/components/ui/alert";
import { errorMessages } from "@/components/auth/form-error";

/** Shown when a query fails (network or server error). */
export function QueryError({ error }: { error: unknown }) {
  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription>{errorMessages(error)[0]}</AlertDescription>
    </Alert>
  );
}
