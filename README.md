# `@ring0/sdk`

Zero-dependency strict TypeScript ESM SDK for the [`ring0.run`](https://ring0.run) bare-metal Linux microVM Control Plane API (`/api/v1`). Built on Node 20+ native `fetch` with generated `.d.ts` declarations and structured `Ring0Error` responses.

Use an API key from a subscribed organization. The [Console demo](https://ring0.run/console) runs only in the browser. `client.getDemoInfo()` returns its link and time limits.

## Using with AI Agents

If you are using an AI coding agent with this repository, point it to [`AGENTS.md`](./AGENTS.md) and the live platform reference rather than relying on static README lists:

- Concise index: [`https://ring0.run/llms.txt`](https://ring0.run/llms.txt)
- Full platform reference: [`https://ring0.run/llms-full.txt`](https://ring0.run/llms-full.txt)
- Interactive docs: [`https://ring0.run/docs`](https://ring0.run/docs)

## Highlights

- **Zero runtime dependencies:** Uses Node 20+ native `fetch`, strict TypeScript types, and ESM modules.
- **Zero-config cloud endpoint:** Connects directly to `ring0.run` with only `RING0_API_KEY`.
- **Structured error handling:** All non-2xx API responses throw `Ring0Error` with HTTP `status` and API error `code`.

## Installation

```bash
npm install @ring0/sdk
```

## Quick Start

Set `RING0_API_KEY` in your environment:

```ts
import { Ring0Client } from "@ring0/sdk";

const client = new Ring0Client({
  apiKey: process.env.RING0_API_KEY,
});

const sbx = await client.createSandbox({ name: "agent-worker", size: "default" });
const out = await client.exec(sbx.id, { cmd: "uname -a" });
console.log(out.stdout);

await client.hibernateSandbox(sbx.id);
console.log("Wake-on-HTTP preview:", client.previewUrl(sbx.id, 3000));
```

For the full `/api/v1` method and endpoint reference (lifecycle, file I/O, Safe YOLO egress policies with Git/Postgres rules and hibernate-on-approval-hold, signed execution receipts, speculative branching races, forkable multi-VM stacks, CoW base volumes, private VLANs, secrets vault, browser and virtual desktop, snapshots, schedules, API key auto-scoping, organizations, and CI runners), see [`https://ring0.run/docs`](https://ring0.run/docs) and [`https://ring0.run/llms.txt`](https://ring0.run/llms.txt).

## Sizing Tiers

Supported sizing tiers are `micro`, `small`, `default`, `large`, and `xlarge`. See [`ring0.run`](https://ring0.run) for hardware specs and current pricing.

## Development

```bash
npm install
npm run typecheck
npm run build
npm test
```
