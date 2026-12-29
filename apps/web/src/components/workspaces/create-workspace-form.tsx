"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { errorMessages, FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useCreateWorkspace } from "@/lib/queries/workspaces";
import { nameSchema } from "@/lib/validation";

export function CreateWorkspaceForm() {
  const router = useRouter();
  const createWorkspace = useCreateWorkspace();
  const [nameError, setNameError] = useState<string>();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = nameSchema.safeParse(new FormData(event.currentTarget).get("name"));
    if (!parsed.success) {
      setNameError(parsed.error.issues[0]?.message);
      return;
    }
    setNameError(undefined);
    createWorkspace.mutate(
      { name: parsed.data },
      // Open the new workspace right away: the creator is its OWNER.
      { onSuccess: (workspace) => router.push(`/workspaces/${workspace.id}`) },
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      {createWorkspace.isError && (
        <FormError messages={errorMessages(createWorkspace.error)} />
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <Field data-invalid={!!nameError} className="flex-1">
          <FieldLabel htmlFor="workspace-name" className="sr-only">
            Workspace name
          </FieldLabel>
          <Input
            id="workspace-name"
            name="name"
            placeholder="New workspace name, e.g. Marketing team"
            aria-invalid={!!nameError}
          />
          <FieldError>{nameError}</FieldError>
        </Field>
        <Button type="submit" disabled={createWorkspace.isPending}>
          {createWorkspace.isPending ? "Creating…" : "Create workspace"}
        </Button>
      </div>
    </form>
  );
}
