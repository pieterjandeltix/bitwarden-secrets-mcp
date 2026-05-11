import { z } from "zod";

// ---------- Secrets ----------

export const SecretListSchema = z.object({
  project_id: z
    .string()
    .uuid()
    .optional()
    .describe("Filter secrets by project UUID"),
});

export const SecretGetSchema = z.object({
  secret_id: z.string().uuid().describe("The UUID of the secret to retrieve"),
});

export const SecretCreateSchema = z.object({
  key: z.string().min(1).describe("Secret key/name"),
  value: z.string().describe("Secret value"),
  project_id: z
    .string()
    .uuid()
    .describe("Project UUID to store the secret in"),
  note: z.string().optional().describe("Optional note for the secret"),
});

export const SecretEditSchema = z
  .object({
    secret_id: z.string().uuid().describe("The UUID of the secret to update"),
    key: z.string().min(1).optional().describe("New secret key/name"),
    value: z.string().optional().describe("New secret value"),
    note: z.string().optional().describe("New note"),
    project_id: z
      .string()
      .uuid()
      .optional()
      .describe("Move the secret to a different project UUID"),
  })
  .refine(
    (v) =>
      v.key !== undefined ||
      v.value !== undefined ||
      v.note !== undefined ||
      v.project_id !== undefined,
    {
      message:
        "At least one of key, value, note, or project_id must be provided",
    },
  );

export const SecretDeleteSchema = z.object({
  secret_ids: z
    .array(z.string().uuid())
    .min(1)
    .describe("UUIDs of the secrets to delete"),
});

// ---------- Projects ----------

export const ProjectListSchema = z.object({});

export const ProjectGetSchema = z.object({
  project_id: z.string().uuid().describe("The UUID of the project to retrieve"),
});

export const ProjectCreateSchema = z.object({
  name: z.string().min(1).describe("Project name"),
});

export const ProjectEditSchema = z.object({
  project_id: z.string().uuid().describe("The UUID of the project to update"),
  name: z.string().min(1).describe("New project name"),
});

export const ProjectDeleteSchema = z.object({
  project_ids: z
    .array(z.string().uuid())
    .min(1)
    .describe("UUIDs of the projects to delete"),
});

// ---------- Run ----------

export const RunWithSecretsSchema = z.object({
  command: z
    .string()
    .min(1)
    .describe("Shell command to run with secrets injected as env vars"),
  project_id: z
    .string()
    .uuid()
    .optional()
    .describe("Optional project UUID to scope which secrets are injected"),
});
