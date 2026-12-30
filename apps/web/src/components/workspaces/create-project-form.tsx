"use client";

import { useState, type FormEvent } from "react";
import { z } from "zod";
import { errorMessages, FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { fieldErrors } from "@/lib/auth/schemas";
import { useCreateProject } from "@/lib/queries/workspaces";
import { descriptionSchema, nameSchema } from "@/lib/validation";

const projectSchema = z.object({ name: nameSchema, description: descriptionSchema });

export function CreateProjectForm({ workspaceId }: { workspaceId: string }) {
  const createProject = useCreateProject(workspaceId);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const parsed = projectSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    createProject.mutate(parsed.data, { onSuccess: () => form.reset() });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3 rounded-lg border p-4">
      <h3 className="font-medium">New project</h3>
      {createProject.isError && <FormError messages={errorMessages(createProject.error)} />}
      <FieldGroup>
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="project-name">Name</FieldLabel>
          <Input id="project-name" name="name" aria-invalid={!!errors.name} />
          <FieldError>{errors.name}</FieldError>
        </Field>
        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor="project-description">Description (optional)</FieldLabel>
          <Input
            id="project-description"
            name="description"
            aria-invalid={!!errors.description}
          />
          <FieldError>{errors.description}</FieldError>
        </Field>
      </FieldGroup>
      <Button type="submit" disabled={createProject.isPending} className="self-start">
        {createProject.isPending ? "Creating…" : "Create project"}
      </Button>
    </form>
  );
}
