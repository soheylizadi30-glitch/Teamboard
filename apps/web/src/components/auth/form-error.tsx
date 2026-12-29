import { Alert, AlertDescription } from "@/components/ui/alert";
import { ApiError } from "@/lib/api/client";

/** Turns a failed request into messages for the user. */
export function errorMessages(error: unknown): string[] {
  if (error instanceof ApiError && error.messages.length > 0) {
    return error.messages;
  }
  // A 5xx without a message (e.g. the proxy could not reach the API) or a
  // network failure: the problem is the server, not what the user typed.
  if ((error instanceof ApiError && error.status >= 500) || error instanceof TypeError) {
    return ["The server is not responding. Please try again in a moment."];
  }
  return ["Something went wrong. Please try again."];
}

/** Form-level errors (from the API), announced to screen readers. */
export function FormError({ messages }: { messages: string[] }) {
  if (messages.length === 0) {
    return null;
  }
  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription>
        {messages.length === 1 ? (
          messages[0]
        ) : (
          <ul className="ml-4 list-disc">
            {messages.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  );
}
