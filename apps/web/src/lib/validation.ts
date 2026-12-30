import { z } from "zod";

// Same limits as the API DTOs for workspace and project names.
export const nameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name")
  .max(100, "Use at most 100 characters");

export const descriptionSchema = z
  .string()
  .trim()
  .max(2000, "Use at most 2000 characters")
  .transform((value) => value || undefined); // empty → not sent
