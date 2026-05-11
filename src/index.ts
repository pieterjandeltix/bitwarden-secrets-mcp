#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

// Cast `zodToJsonSchema` to a loose signature to avoid TS2589
// (excessively deep type instantiation) when the schema is a union.
const convert = zodToJsonSchema as unknown as (
  schema: unknown,
  options?: unknown,
) => Record<string, unknown>;

function toJsonSchema(schema: z.ZodTypeAny): Record<string, unknown> {
  return convert(schema, { target: "openApi3" });
}

import { assertBwsInstalled, BwsError } from "./bws.js";
import {
  SecretListSchema,
  SecretGetSchema,
  SecretCreateSchema,
  SecretEditSchema,
  SecretDeleteSchema,
  ProjectListSchema,
  ProjectGetSchema,
  ProjectCreateSchema,
  ProjectEditSchema,
  ProjectDeleteSchema,
  RunWithSecretsSchema,
} from "./schemas.js";
import {
  secretList,
  secretGet,
  secretCreate,
  secretEdit,
  secretDelete,
} from "./tools/secrets.js";
import {
  projectList,
  projectGet,
  projectCreate,
  projectEdit,
  projectDelete,
} from "./tools/projects.js";
import { runWithSecrets } from "./tools/run.js";

interface ToolDef {
  name: string;
  description: string;
  schema: z.ZodTypeAny;
  handler: (input: unknown) => Promise<unknown>;
}

function tool<S extends z.ZodTypeAny>(def: {
  name: string;
  description: string;
  schema: S;
  handler: (input: z.infer<S>) => Promise<unknown>;
}): ToolDef {
  return def as unknown as ToolDef;
}

const tools: ToolDef[] = [
  tool({
    name: "secret_list",
    description:
      "List all secrets in the organization, optionally filtered by project. Returns id, key, value, note, and projectId for each secret.",
    schema: SecretListSchema,
    handler: secretList,
  }),
  tool({
    name: "secret_get",
    description:
      "Get a single secret by its UUID. Returns the full secret including its value.",
    schema: SecretGetSchema,
    handler: secretGet,
  }),
  tool({
    name: "secret_create",
    description:
      "Create a new secret with a key, value, and optional note inside the given project.",
    schema: SecretCreateSchema,
    handler: secretCreate,
  }),
  tool({
    name: "secret_edit",
    description:
      "Update an existing secret's key, value, note, or project. At least one field must be provided.",
    schema: SecretEditSchema,
    handler: secretEdit,
  }),
  tool({
    name: "secret_delete",
    description:
      "Delete one or more secrets by UUID. This action is irreversible.",
    schema: SecretDeleteSchema,
    handler: secretDelete,
  }),
  tool({
    name: "project_list",
    description: "List all projects in the organization.",
    schema: ProjectListSchema,
    handler: projectList,
  }),
  tool({
    name: "project_get",
    description: "Get a single project by its UUID.",
    schema: ProjectGetSchema,
    handler: projectGet,
  }),
  tool({
    name: "project_create",
    description: "Create a new project with the given name.",
    schema: ProjectCreateSchema,
    handler: projectCreate,
  }),
  tool({
    name: "project_edit",
    description: "Rename an existing project.",
    schema: ProjectEditSchema,
    handler: projectEdit,
  }),
  tool({
    name: "project_delete",
    description:
      "Delete one or more projects by UUID. This action is irreversible and will also remove their secrets.",
    schema: ProjectDeleteSchema,
    handler: projectDelete,
  }),
  tool({
    name: "run_with_secrets",
    description:
      "Run a shell command with Bitwarden secrets injected as environment variables. Optionally scope to a single project. Returns the command's stdout, stderr, and exit code.",
    schema: RunWithSecretsSchema,
    handler: runWithSecrets,
  }),
];

const toolsByName = new Map<string, ToolDef>(
  tools.map((t) => [t.name, t] as const),
);

const server = new Server(
  {
    name: "bitwarden-secrets-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  },
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: toJsonSchema(t.schema),
    })),
  };
});

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: rawArgs } = req.params;
  const def = toolsByName.get(name);
  if (!def) {
    return {
      isError: true,
      content: [{ type: "text", text: `Unknown tool: ${name}` }],
    };
  }

  let input: unknown;
  try {
    input = def.schema.parse(rawArgs ?? {});
  } catch (err) {
    const message =
      err instanceof z.ZodError
        ? `Invalid arguments: ${err.errors
            .map((e) => `${e.path.join(".") || "(root)"}: ${e.message}`)
            .join("; ")}`
        : `Invalid arguments: ${(err as Error).message}`;
    return {
      isError: true,
      content: [{ type: "text", text: message }],
    };
  }

  try {
    const result = await def.handler(input);
    return {
      content: [
        {
          type: "text",
          text:
            typeof result === "string"
              ? result
              : JSON.stringify(result, null, 2),
        },
      ],
    };
  } catch (err) {
    const message =
      err instanceof BwsError
        ? err.message
        : err instanceof Error
          ? err.message
          : String(err);
    return {
      isError: true,
      content: [{ type: "text", text: message }],
    };
  }
});

async function main() {
  try {
    await assertBwsInstalled();
  } catch (err) {
    // Surface the error on stderr so users see it in MCP logs, but still start
    // the server so tools can report the error in-band when called.
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[bitwarden-secrets-mcp] ${message}\n`);
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  process.stderr.write(
    `[bitwarden-secrets-mcp] fatal: ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`,
  );
  process.exit(1);
});
