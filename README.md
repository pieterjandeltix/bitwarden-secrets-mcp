# Bitwarden Secrets Manager MCP

A Model Context Protocol (MCP) server that wraps the [Bitwarden Secrets Manager CLI (`bws`)](https://bitwarden.com/help/secrets-manager-cli/). It lets an LLM securely read, create, edit, and delete secrets and projects in a Bitwarden organization vault over stdio.

## Prerequisites

- **Node.js** ≥ 18
- **`bws` CLI** installed on the host machine — see https://bitwarden.com/help/secrets-manager-cli/
- A **machine account access token** from Bitwarden Secrets Manager

The MCP checks for `bws` on startup and reports a clear error if it's missing.

## Install & build

```bash
npm install
npm run build
```

This produces `dist/index.js`, which is the entry point used by MCP clients.

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `BWS_ACCESS_TOKEN` | yes | Machine account access token (`0.<uuid>.<secret>:<key>`) |
| `BWS_SERVER_URL` | no | Base URL for a self-hosted Bitwarden instance |

The token is **only** read from the environment — it is never accepted as a tool parameter and never logged. Error messages from `bws` are redacted to scrub any token value that may leak into stderr.

## Tools

### Secrets

| Tool | Description |
|---|---|
| `secret_list` | List all secrets, optionally filtered by `project_id` |
| `secret_get` | Get a single secret by UUID (returns key, value, note, project) |
| `secret_create` | Create a secret with `key`, `value`, `project_id`, optional `note` |
| `secret_edit` | Update any of `key`, `value`, `note`, `project_id` on a secret |
| `secret_delete` | Delete one or more secrets by UUID |

### Projects

| Tool | Description |
|---|---|
| `project_list` | List all projects in the organization |
| `project_get` | Get a single project by UUID |
| `project_create` | Create a project with a `name` |
| `project_edit` | Rename a project |
| `project_delete` | Delete one or more projects by UUID |

### Utility

| Tool | Description |
|---|---|
| `run_with_secrets` | Run a shell command with secrets injected as env vars. Optional `project_id` scopes which secrets are injected. Returns `exitCode`, `stdout`, `stderr`. |

## Claude Desktop configuration

After `npm run build`, add this to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "bitwarden-secrets": {
      "command": "node",
      "args": ["/absolute/path/to/bitwarden-secrets-mcp/dist/index.js"],
      "env": {
        "BWS_ACCESS_TOKEN": "0.your-access-token-here"
      }
    }
  }
}
```

For a self-hosted instance, add `"BWS_SERVER_URL": "https://vault.example.com"` to `env`.

## Security notes

- Uses `execFile` (not `exec`) for `bws` invocations — no shell parsing of arguments.
- `run_with_secrets` does pass a command string to `bws run`, which evaluates it in its own shell. Use this tool with care — it is, by design, a shell-exec primitive scoped to the project's secrets.
- The access token is never echoed back, even in error output: any occurrence is redacted to `[REDACTED]`.
- Every `bws` invocation is bounded by a 30-second timeout (60s for `run_with_secrets`).

## Project layout

```
bitwarden-secrets-mcp/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts          # MCP server setup, tool registration
│   ├── bws.ts            # bws CLI wrapper (execFile, parse JSON, redaction)
│   ├── schemas.ts        # Zod schemas for all tools
│   └── tools/
│       ├── secrets.ts    # Secret CRUD tools
│       ├── projects.ts   # Project CRUD tools
│       └── run.ts        # run_with_secrets tool
└── README.md
```
