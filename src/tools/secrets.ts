import { z } from "zod";
import { runBwsJson, runBws } from "../bws.js";
import {
  SecretListSchema,
  SecretGetSchema,
  SecretCreateSchema,
  SecretEditSchema,
  SecretDeleteSchema,
} from "../schemas.js";

interface BwsSecret {
  id: string;
  organizationId?: string;
  projectId?: string;
  key: string;
  value: string;
  note?: string;
  creationDate?: string;
  revisionDate?: string;
}

export async function secretList(
  input: z.infer<typeof SecretListSchema>,
): Promise<{ count: number; secrets: BwsSecret[] }> {
  const args = ["secret", "list"];
  if (input.project_id) {
    args.push(input.project_id);
  }
  args.push("-o", "json");
  const secrets = await runBwsJson<BwsSecret[]>(args);
  const list = Array.isArray(secrets) ? secrets : [];
  return { count: list.length, secrets: list };
}

export async function secretGet(
  input: z.infer<typeof SecretGetSchema>,
): Promise<BwsSecret> {
  return runBwsJson<BwsSecret>([
    "secret",
    "get",
    input.secret_id,
    "-o",
    "json",
  ]);
}

export async function secretCreate(
  input: z.infer<typeof SecretCreateSchema>,
): Promise<BwsSecret> {
  const args = [
    "secret",
    "create",
    input.key,
    input.value,
    input.project_id,
  ];
  if (input.note !== undefined) {
    args.push("--note", input.note);
  }
  args.push("-o", "json");
  return runBwsJson<BwsSecret>(args);
}

export async function secretEdit(
  input: z.infer<typeof SecretEditSchema>,
): Promise<BwsSecret> {
  const args = ["secret", "edit", input.secret_id];
  if (input.key !== undefined) args.push("--key", input.key);
  if (input.value !== undefined) args.push("--value", input.value);
  if (input.note !== undefined) args.push("--note", input.note);
  if (input.project_id !== undefined)
    args.push("--project-id", input.project_id);
  args.push("-o", "json");
  return runBwsJson<BwsSecret>(args);
}

export async function secretDelete(
  input: z.infer<typeof SecretDeleteSchema>,
): Promise<{ deleted: string[]; count: number }> {
  const args = ["secret", "delete", ...input.secret_ids];
  await runBws(args);
  return { deleted: input.secret_ids, count: input.secret_ids.length };
}
