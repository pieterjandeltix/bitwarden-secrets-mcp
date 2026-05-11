import { z } from "zod";
import { runBwsJson, runBws } from "../bws.js";
import {
  ProjectListSchema,
  ProjectGetSchema,
  ProjectCreateSchema,
  ProjectEditSchema,
  ProjectDeleteSchema,
} from "../schemas.js";

interface BwsProject {
  id: string;
  organizationId?: string;
  name: string;
  creationDate?: string;
  revisionDate?: string;
}

export async function projectList(
  _input: z.infer<typeof ProjectListSchema>,
): Promise<{ count: number; projects: BwsProject[] }> {
  const projects = await runBwsJson<BwsProject[]>([
    "project",
    "list",
    "-o",
    "json",
  ]);
  const list = Array.isArray(projects) ? projects : [];
  return { count: list.length, projects: list };
}

export async function projectGet(
  input: z.infer<typeof ProjectGetSchema>,
): Promise<BwsProject> {
  return runBwsJson<BwsProject>([
    "project",
    "get",
    input.project_id,
    "-o",
    "json",
  ]);
}

export async function projectCreate(
  input: z.infer<typeof ProjectCreateSchema>,
): Promise<BwsProject> {
  return runBwsJson<BwsProject>([
    "project",
    "create",
    input.name,
    "-o",
    "json",
  ]);
}

export async function projectEdit(
  input: z.infer<typeof ProjectEditSchema>,
): Promise<BwsProject> {
  return runBwsJson<BwsProject>([
    "project",
    "edit",
    input.project_id,
    "--name",
    input.name,
    "-o",
    "json",
  ]);
}

export async function projectDelete(
  input: z.infer<typeof ProjectDeleteSchema>,
): Promise<{ deleted: string[]; count: number }> {
  await runBws(["project", "delete", ...input.project_ids]);
  return { deleted: input.project_ids, count: input.project_ids.length };
}
