# Contributing

Contributions are welcome. Here's how to get started.

## Setup

```bash
git clone https://github.com/your-username/mcp-server-terraform.git
cd mcp-server-terraform
npm install
npm run build
npm test
```

Requires Node.js 18+ and Terraform CLI on PATH.

## Development workflow

```bash
npm run dev   # TypeScript watch mode
npm test      # run tests
```

For manual testing, point the server at a real Terraform workspace:

```bash
node dist/index.js
# then use Claude Desktop or: npx mcp-chat -- node dist/index.js
```

## Adding a tool

1. Create `src/tools/tf-yourcommand.ts`:
   - Export a `*Schema` const with `name`, `description`, `inputSchema`
   - Export an async handler function
   - Use `runTerraform` from `src/utils/terraform-runner.ts` for all CLI calls
   - Mark destructive tools with `annotations: { destructiveHint: true }`

2. Register in `src/index.ts`:
   - Import the schema and handler
   - Add schema to `readonlyTools` or `destructiveTools`
   - Add a `case` in the `CallToolRequestSchema` switch

3. Add tests in `tests/`.

## Pull requests

- Keep PRs focused — one feature or fix per PR
- All tests must pass (`npm test`)
- TypeScript must compile clean (`npm run build`)
- Update README if you're adding a tool or changing behavior

## Reporting issues

Open a GitHub issue with:
- What you asked Claude to do
- The tool call that was made (visible in Claude Desktop's tool use panel)
- The error output
- Your Terraform version (`terraform version`)
