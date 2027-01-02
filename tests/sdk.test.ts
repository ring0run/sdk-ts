import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_API_URL,
  DEFAULT_EDGE_URL,
  Ring0Client,
  Ring0Error,
  createClient,
  formatTraceparent,
  generateTraceparent,
  isValidTraceparent,
  parseTraceparent,
  validatePathSegment,
  type ListSandboxesOptions,
  type Ring0SpanRecord,
} from "../src/index.js";

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
const VALID_KEY = "ring0_test_secret_key";

interface RecordedRequest {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  bodyText: string;
  bodyJson: Record<string, any> | undefined;
}

interface MockApiServer {
  server: http.Server;
  baseUrl: string;
  requests: RecordedRequest[];
}

function startMockApiServer(): Promise<MockApiServer> {
  const requests: RecordedRequest[] = [];

  const sampleSandbox = (overrides: Record<string, unknown> = {}) => ({
    id: "sbx-a1b2c3d4e5",
    name: "agent-1",
    size: "default",
    region: "us-east",
    state: "running",
    nested_kvm: false,
    generation: 1,
    node_id: "node-us-east-1",
    guest_ip: "198.51.100.2",
    ssh_command: "ring0 ssh sbx-a1b2c3d4e5",
    preview_base_url: "https://on.ring0.run/s/sbx-a1b2c3d4e5",
    idle_hibernate_secs: 0,
    hard_ttl_secs: 86400,
    last_state_change_unix: 1700000000,
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  });

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const bodyText = Buffer.concat(chunks).toString("utf8");
      let bodyJson: Record<string, any> | undefined;
      if (bodyText) {
        try {
          bodyJson = JSON.parse(bodyText) as Record<string, any>;
        } catch {
          bodyJson = undefined;
        }
      }
      const method = req.method ?? "GET";
      const reqUrl = req.url ?? "/";
      requests.push({
        method,
        url: reqUrl,
        headers: req.headers,
        bodyText,
        bodyJson,
      });

      const parsedUrl = new URL(reqUrl, "http://127.0.0.1");
      const pathname = parsedUrl.pathname;

      const sendJson = (status: number, data: unknown) => {
        const payload = JSON.stringify(data);
        res.writeHead(status, {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
        });
        res.end(payload);
      };

      if (method === "GET" && pathname === "/api/v1/health") {
        sendJson(200, { status: "ok", service: "ring0-api", version: "0.1.0" });
        return;
      }

      if (pathname === "/api/v1/sandboxes/err-502") {
        res.writeHead(502, { "Content-Type": "text/plain" });
        res.end("Bad Gateway");
        return;
      }

      if (req.headers.authorization !== `Bearer ${VALID_KEY}`) {
        sendJson(401, {
          error: "unauthorized",
          message: "missing or invalid Authorization: Bearer token",
        });
        return;
      }

      if (method === "POST" && pathname === "/api/v1/ws/ticket") {
        sendJson(200, {
          ticket: "wst_0123456789abcdef0123456789abcdef0123456789abcdef",
          expires_in_secs: 60,
          ws_url: "wss://api.ring0.run/api/v1/ws?ticket=wst_0123456789abcdef0123456789abcdef0123456789abcdef",
        });
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes") {
        if (bodyJson?.name === "no-credits") {
          sendJson(402, {
            error: "insufficient_credits",
            message: "prepaid credit balance is exhausted",
          });
          return;
        }
        sendJson(
          201,
          sampleSandbox({
            name: bodyJson?.name ?? "agent-1",
            size: bodyJson?.size ?? "default",
            region: bodyJson?.region ?? "us-east",
            nested_kvm: Boolean(bodyJson?.nested_kvm),
          }),
        );
        return;
      }

      if (method === "GET" && pathname === "/api/v1/sandboxes") {
        sendJson(200, [sampleSandbox()]);
        return;
      }

      if (method === "GET" && pathname === "/api/v1/sandboxes/missing") {
        sendJson(404, { error: "not_found", message: "sandbox 'missing' not found" });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/sandboxes/sbx-1") {
        sendJson(200, sampleSandbox({ id: "sbx-1" }));
        return;
      }

      if (method === "PATCH" && pathname === "/api/v1/sandboxes/sbx-1") {
        sendJson(
          200,
          sampleSandbox({
            id: "sbx-1",
            name: bodyJson?.name ?? "agent-1",
            idle_hibernate_secs: bodyJson?.idle_hibernate_secs ?? 0,
            hard_ttl_secs: bodyJson?.hard_ttl_secs ?? 86400,
          }),
        );
        return;
      }

      if (method === "PATCH" && pathname === "/api/v1/sandboxes/sbx-1/resize") {
        const size = bodyJson?.size ?? "small";
        sendJson(200, {
          sandbox: sampleSandbox({ id: "sbx-1", size }),
          previous_size: "micro",
          size,
          vcpus: 2,
          memory_mib: 4096,
          disk_gib: 50,
          resized_live: true,
          restarted: false,
          disk_expanded: true,
          detail: "Resized microVM in place without restart.",
        });
        return;
      }

      if (method === "DELETE" && pathname === "/api/v1/sandboxes/sbx-1") {
        res.writeHead(204);
        res.end();
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes/sbx-1/hibernate") {
        sendJson(200, {
          sandbox: sampleSandbox({ id: "sbx-1", state: "hibernated" }),
          snapshot_id: "snap-hib-1",
          snapshot_ms: 420,
          local_nvme_mib: 312,
          r2_zstd_mib: bodyJson?.upload_to_r2 ? 128 : 0,
        });
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes/sbx-1/wake") {
        sendJson(200, {
          sandbox: sampleSandbox({ id: "sbx-1", state: "running", generation: 2 }),
          wake_ms: 344,
          generation: 2,
        });
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes/sbx-1/fork") {
        sendJson(
          201,
          sampleSandbox({
            id: "sbx-fork-1",
            name: bodyJson?.name ?? "forked",
            generation: 2,
          }),
        );
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes/sbx-1/recover") {
        sendJson(
          201,
          sampleSandbox({
            id: "sbx-rec-1",
            name: bodyJson?.name ?? "restored-agent",
            size: "large",
            state: "running",
          }),
        );
        return;
      }

      if (method === "GET" && pathname === "/api/v1/sandboxes/sbx-1/metrics") {
        const range = parsedUrl.searchParams.get("range") ?? "1h";
        sendJson(200, {
          sandbox_id: "sbx-1",
          range,
          points: [
            {
              ts: 1700000100,
              cpu_pct: 24.5,
              ram_used_mib: 1024,
              ram_total_mib: 8192,
              disk_used_gib: 4.2,
              disk_total_gib: 51,
              io_read_kbps: 120.4,
              io_write_kbps: 45.1,
            },
          ],
          top_processes: [{ pid: 412, name: "node", cpu_pct: 18.2, ram_mb: 310.5 }],
          latest: {
            sampled_at: 1700000100,
            cpu_pct: 24.5,
            ram_used_mib: 1024,
            ram_total_mib: 8192,
            disk_used_gib: 4.2,
            disk_total_gib: 51,
            io_read_kbps: 120.4,
            io_write_kbps: 45.1,
            top_processes: [{ pid: 412, name: "node", cpu_pct: 18.2, ram_mb: 310.5 }],
          },
        });
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes/sbx-1/stop") {
        sendJson(200, {
          sandbox: sampleSandbox({ id: "sbx-1", state: "stopped" }),
          snapshot_id: bodyJson?.take_final_snapshot ? "snap-final-1" : "",
        });
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes/sbx-1/commands") {
        sendJson(200, {
          exit_code: 0,
          stdout: `ran: ${bodyJson?.cmd}\n`,
          stderr: "",
          duration_ms: 17,
          truncated: false,
          timed_out: false,
        });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/sandboxes/sbx-1/files") {
        const filePath = parsedUrl.searchParams.get("path") ?? "";
        const content = Buffer.from(`contents of ${filePath}`, "utf8");
        if (String(req.headers.accept || "").includes("application/octet-stream")) {
          res.writeHead(200, { "Content-Type": "application/octet-stream" });
          res.end(content);
          return;
        }
        sendJson(200, {
          path: filePath,
          mode: 0o644,
          size_bytes: content.length,
          content_base64: content.toString("base64"),
          content_utf8: content.toString("utf8"),
        });
        return;
      }

      if (method === "PUT" && pathname === "/api/v1/sandboxes/sbx-1/files") {
        const len = bodyJson?.content_base64
          ? Buffer.from(String(bodyJson.content_base64), "base64").length
          : Buffer.byteLength(String(bodyJson?.content ?? ""), "utf8");
        sendJson(200, {
          path: bodyJson?.path,
          bytes_written: len,
        });
        return;
      }

      if (method === "PUT" && pathname === "/api/v1/sandboxes/sbx-1/network-policy") {
        sendJson(200, { applied: true });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/sandboxes/sbx-1/approvals") {
        sendJson(200, [
          {
            approval_id: "appr-42",
            sandbox_id: "sbx-1",
            rule_id: "stripe-charge",
            method: "POST",
            domain: "api.stripe.com",
            path: "/v1/charges",
            created_unix: 1700000100,
          },
        ]);
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes/sbx-1/approvals/appr-42") {
        sendJson(200, {
          resolved: true,
          approval_id: "appr-42",
          approved: Boolean(bodyJson?.approved),
        });
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes/sbx-1/desktop") {
        sendJson(200, {
          sandbox_id: "sbx-1",
          websocket_port: 6901,
          display: ":1",
          viewer_url: "https://on.ring0.run/s/sbx-1/6901",
        });
        return;
      }

      if (method === "DELETE" && pathname === "/api/v1/sandboxes/sbx-1/desktop") {
        sendJson(200, { stopped: true });
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes/sbx-1/desktop/screenshot") {
        const wantsRaw =
          Boolean(bodyJson?.raw) ||
          String(req.headers.accept || "").includes("image/png") ||
          String(req.headers.accept || "").includes("image/webp");
        const fmt = String(bodyJson?.format ?? "png");
        if (wantsRaw) {
          res.writeHead(200, {
            "Content-Type": fmt === "webp" ? "image/webp" : "image/png",
          });
          res.end(PNG_HEADER);
          return;
        }
        sendJson(200, {
          format: fmt,
          duration_ms: 19,
          bytes: PNG_HEADER.length,
          image_base64: PNG_HEADER.toString("base64"),
        });
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes/sbx-1/desktop/input") {
        sendJson(200, { duration_ms: 4 });
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes/sbx-1/snapshots") {
        sendJson(201, {
          snapshot_id: "snap-ckpt-1",
          sandbox_id: "sbx-1",
          label: bodyJson?.label ?? "snap-default",
          delta_mib: 5,
          uploaded_to_r2: Boolean(bodyJson?.upload_to_r2),
          created_at: "2026-01-01T00:05:00Z",
        });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/snapshots") {
        sendJson(200, [
          {
            snapshot_id: "snap-ckpt-1",
            sandbox_id: "sbx-1",
            label: "checkpoint-1",
            delta_mib: 5,
            uploaded_to_r2: false,
            created_at: "2026-01-01T00:05:00Z",
          },
        ]);
        return;
      }

      if (method === "POST" && pathname === "/api/v1/sandboxes/sbx-1/schedules") {
        sendJson(201, {
          id: "sched-12345678",
          sandbox_id: "sbx-1",
          interval_secs: bodyJson?.interval_secs,
          cmd: bodyJson?.cmd,
          rehibernate_after: bodyJson?.rehibernate_after ?? true,
          enabled: true,
          created_at: "2026-01-01T00:06:00Z",
          last_run_unix: null,
          next_run_unix: 1700000300,
          last_exit_code: null,
          last_output: null,
          run_count: 0,
        });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/sandboxes/sbx-1/schedules") {
        sendJson(200, [
          {
            id: "sched-12345678",
            sandbox_id: "sbx-1",
            interval_secs: 300,
            cmd: "uptime",
            rehibernate_after: true,
            enabled: true,
            created_at: "2026-01-01T00:06:00Z",
            last_run_unix: null,
            next_run_unix: 1700000300,
            last_exit_code: null,
            last_output: null,
            run_count: 0,
          },
        ]);
        return;
      }

      if (method === "GET" && pathname === "/api/v1/billing/balance") {
        sendJson(200, {
          starting_credits_usd: 20.0,
          spent_usd: 0.072,
          settled_spent_usd: 0.072,
          accrued_unsettled_usd: 0.0,
          remaining_credits_usd: 19.928,
          running_sandboxes: 1,
          hibernated_sandboxes: 0,
          stopped_sandboxes: 0,
          current_burn_rate_usd_per_hr: 0.072,
          total_running_secs: 3600,
          per_sandbox: [],
          recent_entries: [],
        });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/nodes") {
        sendJson(200, [
          {
            node_id: "node-us-east-1",
            region: "us-east",
            total_threads: 128,
            allocated_vcpus: 4,
            total_ram_mib: 524288,
            allocated_ram_mib: 8192,
            zfs_free_gib: 3200,
            running_sandboxes: 1,
            hibernated_sandboxes: 2,
            grpc_endpoint: "http://127.0.0.1:50051",
          },
        ]);
        return;
      }

      if (method === "GET" && (pathname === "/api/v1/console/overview" || pathname === "/api/v1/account")) {
        sendJson(200, {
          org: { id: "org_default", slug: "org_default", name: "Default Organization", plan: "indie" },
          counts: { sandboxes_total: 2, running: 1, hibernated: 1, stopped: 0, secrets: 1, ssh_keys: 1 },
          billing: {
            credits_remaining_usd: 19.928,
            current_burn_rate_usd_per_hr: 0.072,
            free_tier_weekly_used_secs: 0,
            free_tier_weekly_limit_secs: 36000,
          },
          recent_audit_logs: [
            {
              id: "aud-1",
              org_id: "org_default",
              sandbox_id: "sbx-1",
              action: "sandbox.updated",
              resource_type: "sandbox",
              resource_id: "sbx-1",
              actor: "key_1",
              summary: "Updated sandbox sbx-1",
              metadata: {},
              created_at: "2026-01-01T00:10:00Z",
            },
          ],
        });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/secrets") {
        sendJson(200, [
          {
            id: "sec-1",
            name: "ANTHROPIC_API_KEY",
            description: "Prod Claude key",
            allowed_domains: ["api.anthropic.com"],
            value_preview: "sk-a...1234",
            version: 1,
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          },
        ]);
        return;
      }

      if (method === "POST" && pathname === "/api/v1/secrets") {
        sendJson(201, {
          id: "sec-1",
          name: bodyJson?.name,
          description: bodyJson?.description ?? "",
          allowed_domains: bodyJson?.allowed_domains ?? [],
          value_preview: "sk-a...1234",
          version: 1,
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/secrets/ANTHROPIC_API_KEY") {
        sendJson(200, {
          id: "sec-1",
          name: "ANTHROPIC_API_KEY",
          description: "Prod Claude key",
          allowed_domains: ["api.anthropic.com"],
          value_preview: "sk-a...1234",
          version: 1,
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        });
        return;
      }

      if (method === "PUT" && pathname === "/api/v1/secrets/ANTHROPIC_API_KEY") {
        sendJson(200, {
          id: "sec-1",
          name: "ANTHROPIC_API_KEY",
          description: bodyJson?.description ?? "Rotated key",
          allowed_domains: bodyJson?.allowed_domains ?? ["api.anthropic.com"],
          value_preview: "sk-a...9999",
          version: 2,
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T01:00:00Z",
        });
        return;
      }

      if (method === "DELETE" && pathname === "/api/v1/secrets/ANTHROPIC_API_KEY") {
        res.writeHead(204);
        res.end();
        return;
      }

      if (method === "GET" && pathname === "/api/v1/approvals") {
        sendJson(200, {
          approvals: [
            {
              approval_id: "appr-42",
              sandbox_id: "sbx-1",
              rule_id: "stripe-charge",
              method: "POST",
              domain: "api.stripe.com",
              path: "/v1/charges",
              created_unix: 1700000100,
            },
          ],
        });
        return;
      }

      if (method === "DELETE" && pathname === "/api/v1/sandboxes/sbx-1/schedules/sched-12345678") {
        res.writeHead(204);
        res.end();
        return;
      }

      if (method === "DELETE" && pathname === "/api/v1/snapshots/snap-ckpt-1") {
        res.writeHead(204);
        res.end();
        return;
      }

      if (method === "PUT" && pathname === "/api/v1/environments/claude-prod") {
        sendJson(200, {
          name: "claude-prod",
          repos: bodyJson?.repos ?? [],
          env_vars: bodyJson?.env_vars ?? {},
          secret_files: [],
          setup_script: bodyJson?.setup_script ?? "",
          safe_for_third_parties: Boolean(bodyJson?.safe_for_third_parties),
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:15:00Z",
        });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/ssh-keys") {
        sendJson(200, [
          {
            id: "sshk-1",
            name: "macbook",
            key_type: "ssh-ed25519",
            fingerprint: "SHA256:abcdef123456",
            public_key_preview: "ssh-ed25519 AAAA...user@mac",
            created_at: "2026-01-01T00:00:00Z",
          },
        ]);
        return;
      }

      if (method === "POST" && pathname === "/api/v1/ssh-keys") {
        sendJson(201, {
          id: "sshk-1",
          name: bodyJson?.name,
          key_type: "ssh-ed25519",
          fingerprint: "SHA256:abcdef123456",
          public_key_preview: "ssh-ed25519 AAAA...user@mac",
          created_at: "2026-01-01T00:00:00Z",
        });
        return;
      }

      if (method === "DELETE" && pathname === "/api/v1/ssh-keys/sshk-1") {
        res.writeHead(204);
        res.end();
        return;
      }

      if (method === "POST" && pathname === "/api/v1/webhooks/whk-1/test") {
        sendJson(200, {
          webhook_id: "whk-1",
          delivered: true,
          http_status: 200,
          latency_ms: 42,
          error: null,
        });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/audit-logs") {
        sendJson(200, {
          audit_logs: [
            {
              id: "aud-1",
              org_id: "org_default",
              sandbox_id: parsedUrl.searchParams.get("sandbox_id") ?? "sbx-1",
              action: parsedUrl.searchParams.get("action") ?? "secret.created",
              resource_type: "secret",
              resource_id: "ANTHROPIC_API_KEY",
              actor: "key_1",
              summary: "Created secret ANTHROPIC_API_KEY",
              metadata: { limit: parsedUrl.searchParams.get("limit") },
              created_at: "2026-01-01T00:10:00Z",
            },
          ],
        });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/integrations/github-actions") {
        sendJson(200, {
          integrations: [
            {
              id: "gha-1",
              name: "acme-ci",
              scope: "repo",
              owner: "acme",
              repo: "monorepo",
              github_token_secret_name: "GITHUB_RUNNER_PAT",
              default_size: "default",
              required_labels: ["self-hosted", "ring0"],
              cache_snapshot_id: "snap-ci-1",
              enable_nested_kvm: false,
              runner_group_id: null,
              runner_version: "latest",
              auto_terminate_on_complete: true,
              enabled: true,
              webhook_url: "https://api.ring0.run/api/v1/integrations/github-actions/gha-1/webhook",
              jobs_dispatched: 12,
              jobs_completed: 11,
              created_at: "2026-01-01T00:00:00Z",
              updated_at: "2026-01-01T00:10:00Z",
            },
          ],
        });
        return;
      }

      if (method === "POST" && pathname === "/api/v1/integrations/github-actions") {
        sendJson(201, {
          integration: {
            id: "gha-2",
            name: bodyJson?.name,
            scope: bodyJson?.scope,
            owner: bodyJson?.owner,
            repo: bodyJson?.repo ?? null,
            github_token_secret_name: bodyJson?.github_token_secret_name ?? null,
            default_size: bodyJson?.default_size ?? "default",
            required_labels: bodyJson?.required_labels ?? ["self-hosted", "ring0"],
            cache_snapshot_id: bodyJson?.cache_snapshot_id ?? null,
            enable_nested_kvm: Boolean(bodyJson?.enable_nested_kvm),
            runner_group_id: bodyJson?.runner_group_id ?? null,
            runner_version: bodyJson?.runner_version ?? null,
            auto_terminate_on_complete: bodyJson?.auto_terminate_on_complete ?? true,
            enabled: true,
            webhook_url: "https://api.ring0.run/api/v1/integrations/github-actions/gha-2/webhook",
            jobs_dispatched: 0,
            jobs_completed: 0,
            created_at: "2026-01-01T00:15:00Z",
            updated_at: "2026-01-01T00:15:00Z",
          },
          webhook_url: "https://api.ring0.run/api/v1/integrations/github-actions/gha-2/webhook",
          webhook_secret: "whsec_gha_onetime_secret_123",
        });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/integrations/github-actions/jobs") {
        sendJson(200, [
          {
            id: "ghj-1",
            integration_id: "gha-1",
            integration_name: "acme-ci",
            org_id: "org_default",
            github_job_id: 9001,
            github_run_id: 5001,
            repo_full_name: "acme/monorepo",
            workflow_name: "CI",
            job_name: "test-suite",
            sandbox_id: "sbx-ci-1",
            size: "large",
            nested_kvm: false,
            labels: ["self-hosted", "ring0", "ring0-large"],
            status: "completed",
            conclusion: "success",
            running_secs: 48,
            cost_usd: 0.0012,
            has_logs: true,
            created_at_unix: 1700000100,
            completed_at_unix: 1700000148,
          },
        ]);
        return;
      }

      if (method === "GET" && pathname === "/api/v1/integrations/github-actions/jobs/ghj-1") {
        sendJson(200, {
          id: "ghj-1",
          integration_id: "gha-1",
          integration_name: "acme-ci",
          org_id: "org_default",
          github_job_id: 9001,
          repo_full_name: "acme/monorepo",
          workflow_name: "CI",
          job_name: "test-suite",
          sandbox_id: "sbx-ci-1",
          size: "large",
          nested_kvm: false,
          labels: ["self-hosted", "ring0", "ring0-large"],
          status: "completed",
          conclusion: "success",
          running_secs: 48,
          cost_usd: 0.0012,
          has_logs: true,
          created_at_unix: 1700000100,
          completed_at_unix: 1700000148,
          logs_excerpt: "Runner registered\nAll tests passed\n",
          integration: {
            id: "gha-1",
            name: "acme-ci",
            scope: "repo",
            owner: "acme",
            repo: "monorepo",
            default_size: "default",
            required_labels: ["self-hosted", "ring0"],
            enable_nested_kvm: false,
            auto_terminate_on_complete: true,
            enabled: true,
          },
          timeline: [
            {
              id: "aud-job-1",
              org_id: "org_default",
              sandbox_id: "sbx-ci-1",
              action: "gha.job.completed",
              resource_type: "gha_job",
              resource_id: "ghj-1",
              actor: "webhook",
              summary: "Runner job completed",
              metadata: {},
              created_at: "2026-01-01T00:10:00Z",
            },
          ],
        });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/integrations/github-actions/gha-1") {
        sendJson(200, {
          integration: {
            id: "gha-1",
            name: "acme-ci",
            scope: "repo",
            owner: "acme",
            repo: "monorepo",
            github_token_secret_name: "GITHUB_RUNNER_PAT",
            default_size: "default",
            required_labels: ["self-hosted", "ring0"],
            cache_snapshot_id: "snap-ci-1",
            enable_nested_kvm: false,
            auto_terminate_on_complete: true,
            enabled: true,
            webhook_url: "https://api.ring0.run/api/v1/integrations/github-actions/gha-1/webhook",
            jobs_dispatched: 12,
            jobs_completed: 11,
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:10:00Z",
          },
          jobs: [
            {
              id: "ghj-1",
              integration_id: "gha-1",
              github_job_id: 9001,
              workflow_name: "CI",
              job_name: "test-suite",
              sandbox_id: "sbx-ci-1",
              size: "large",
              labels: ["self-hosted", "ring0", "ring0-large"],
              status: "completed",
              conclusion: "success",
              created_at: "2026-01-01T00:09:00Z",
            },
          ],
        });
        return;
      }

      if (method === "PATCH" && pathname === "/api/v1/integrations/github-actions/gha-1") {
        sendJson(200, {
          integration: {
            id: "gha-1",
            name: bodyJson?.name ?? "acme-ci",
            scope: "repo",
            owner: "acme",
            repo: "monorepo",
            default_size: bodyJson?.default_size ?? "large",
            required_labels: bodyJson?.required_labels ?? ["self-hosted", "ring0"],
            cache_snapshot_id: bodyJson?.cache_snapshot_id ?? "snap-ci-2",
            enable_nested_kvm: bodyJson?.enable_nested_kvm ?? true,
            auto_terminate_on_complete: bodyJson?.auto_terminate_on_complete ?? true,
            enabled: bodyJson?.enabled ?? false,
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:20:00Z",
          },
        });
        return;
      }

      if (method === "DELETE" && pathname === "/api/v1/integrations/github-actions/gha-1") {
        sendJson(200, { deleted: true, id: "gha-1" });
        return;
      }

      if (method === "GET" && pathname === "/api/v1/integrations/github-actions/gha-1/jobs") {
        sendJson(200, {
          jobs: [
            {
              id: "ghj-1",
              integration_id: "gha-1",
              github_job_id: 9001,
              workflow_name: "CI",
              job_name: "test-suite",
              sandbox_id: "sbx-ci-1",
              size: "large",
              labels: ["self-hosted", "ring0", "ring0-large"],
              status: "completed",
              conclusion: "success",
              created_at: "2026-01-01T00:09:00Z",
            },
          ],
        });
        return;
      }

      sendJson(404, { error: "not_found", message: `unknown route ${method} ${pathname}` });
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as AddressInfo;
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
        requests,
      });
    });
  });
}

describe("@ring0/sdk Ring0Client", () => {
  let mock: MockApiServer;
  let client: Ring0Client;

  before(async () => {
    mock = await startMockApiServer();
    client = new Ring0Client({
      apiUrl: `${mock.baseUrl}/api/v1/`,
      edgeUrl: "https://on.ring0.run/",
      apiKey: VALID_KEY,
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => mock.server.close(() => resolve()));
  });

  it("exposes production defaults, normalizes apiUrl / edgeUrl, and computes Wake-on-HTTP previewUrl", () => {
    assert.equal(DEFAULT_API_URL, "https://api.ring0.run");
    assert.equal(DEFAULT_EDGE_URL, "https://on.ring0.run");
    assert.equal(client.apiUrl, mock.baseUrl);
    assert.equal(client.edgeUrl, "https://on.ring0.run");
    assert.equal(client.previewUrl("sbx-1", 3000), "https://sbx-1-3000.on.ring0.run");
    assert.equal(
      client.previewUrl("sbx-1", 3000, "api/health"),
      "https://sbx-1-3000.on.ring0.run/api/health",
    );
    assert.equal(
      client.previewUrl("sbx-1", 3000, "/status"),
      "https://sbx-1-3000.on.ring0.run/status",
    );
    const customPortClient = new Ring0Client({
      apiUrl: mock.baseUrl,
      edgeUrl: "https://on.ring0.run:8443",
      apiKey: VALID_KEY,
    });
    assert.equal(
      customPortClient.previewUrl("sbx-1", 3000, "/v1"),
      "https://sbx-1-3000.on.ring0.run:8443/v1",
    );
    for (const localEdge of [
      "http://localhost:8080",
      "http://127.0.0.1:8080",
      "http://[::1]:8080",
      "http://10.0.0.5:8080",
    ]) {
      const localClient = new Ring0Client({
        apiUrl: mock.baseUrl,
        edgeUrl: localEdge,
        apiKey: VALID_KEY,
      });
      assert.equal(
        localClient.previewUrl("sbx-1", 3000, "api/health"),
        `${localEdge}/s/sbx-1/3000/api/health`,
      );
    }
    for (const badLabel of ["SBX-1", "sbx_1", "sbx.evil", "-sbx", "sbx-", "sbx 1", "a".repeat(60)]) {
      assert.throws(
        () => client.previewUrl(badLabel, 3000),
        (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
        `expected previewUrl to reject invalid DNS label ${JSON.stringify(badLabel)}`,
      );
    }
    assert.ok(createClient({ apiUrl: mock.baseUrl, apiKey: VALID_KEY }) instanceof Ring0Client);
  });

  it("calls unauthenticated /health and enforces Bearer auth on protected endpoints", async () => {
    const unauthClient = new Ring0Client({ apiUrl: mock.baseUrl, apiKey: "" });
    const h = await unauthClient.health();
    assert.equal(h.status, "ok");
    assert.equal(h.service, "ring0-api");

    const lastHealthReq = mock.requests.at(-1)!;
    assert.equal(lastHealthReq.headers.authorization, undefined);

    await assert.rejects(
      () => unauthClient.listSandboxes(),
      (err: unknown) => {
        assert.ok(err instanceof Ring0Error);
        assert.equal(err.status, 401);
        assert.equal(err.code, "unauthorized");
        return true;
      },
    );
  });

  it("handles 402, 404, and non-JSON 502 API errors as Ring0Error", async () => {
    await assert.rejects(
      () => client.createSandbox({ name: "no-credits" }),
      (err: unknown) =>
        err instanceof Ring0Error && err.status === 402 && err.code === "insufficient_credits",
    );

    await assert.rejects(
      () => client.getSandbox("missing"),
      (err: unknown) => err instanceof Ring0Error && err.status === 404 && err.code === "not_found",
    );

    await assert.rejects(
      () => client.getSandbox("err-502"),
      (err: unknown) => err instanceof Ring0Error && err.status === 502 && err.code === "http_502",
    );
  });

  it("exercises sandbox lifecycle, metrics, recovery, and WebSocket ticket endpoints", async () => {
    const wsTicket = await client.createWsTicket();
    assert.match(wsTicket.ticket, /^wst_/);
    assert.equal(wsTicket.expires_in_secs, 60);
    assert.match(wsTicket.ws_url, /\/api\/v1\/ws\?ticket=wst_/);
    assert.equal(mock.requests.at(-1)!.method, "POST");
    assert.equal(mock.requests.at(-1)!.url, "/api/v1/ws/ticket");

    const created = await client.createSandbox({
      name: "ci-runner",
      size: "large",
      region: "us-east",
      nested_kvm: true,
      env_vars: { FOO: "bar" },
    });
    assert.equal(created.size, "large");
    assert.equal(created.nested_kvm, true);
    assert.equal(mock.requests.at(-1)!.method, "POST");
    assert.equal(mock.requests.at(-1)!.url, "/api/v1/sandboxes");
    assert.equal(mock.requests.at(-1)!.headers.authorization, `Bearer ${VALID_KEY}`);
    assert.deepEqual(mock.requests.at(-1)!.bodyJson?.env_vars, { FOO: "bar" });

    const list = await client.listSandboxes();
    assert.equal(list.length, 1);
    assert.equal(mock.requests.at(-1)!.url, "/api/v1/sandboxes");

    const listOpts: ListSandboxesOptions = {
      state: "running",
      size: "small",
      name: "worker",
      limit: 25,
      offset: 5,
    };
    const filteredList = await client.listSandboxes(listOpts);
    assert.equal(filteredList.length, 1);
    const filteredUrl = new URL(mock.requests.at(-1)!.url, "http://127.0.0.1");
    assert.equal(filteredUrl.pathname, "/api/v1/sandboxes");
    assert.equal(filteredUrl.searchParams.get("state"), "running");
    assert.equal(filteredUrl.searchParams.get("size"), "small");
    assert.equal(filteredUrl.searchParams.get("name"), "worker");
    assert.equal(filteredUrl.searchParams.get("limit"), "25");
    assert.equal(filteredUrl.searchParams.get("offset"), "5");

    const partialList = await client.listSandboxes({ state: "hibernated", limit: 10 }, new AbortController().signal);
    assert.equal(partialList.length, 1);
    const partialUrl = new URL(mock.requests.at(-1)!.url, "http://127.0.0.1");
    assert.equal(partialUrl.searchParams.get("state"), "hibernated");
    assert.equal(partialUrl.searchParams.get("limit"), "10");
    assert.equal(partialUrl.searchParams.has("size"), false);
    assert.equal(partialUrl.searchParams.has("name"), false);
    assert.equal(partialUrl.searchParams.has("offset"), false);

    const one = await client.getSandbox("sbx-1");
    assert.equal(one.id, "sbx-1");

    const metrics = await client.getSandboxMetrics("sbx-1", { range: "24h" });
    assert.equal(metrics.sandbox_id, "sbx-1");
    assert.equal(metrics.range, "24h");
    assert.equal(metrics.points.length, 1);
    assert.equal(metrics.top_processes[0]?.name, "node");
    assert.equal(metrics.latest?.cpu_pct, 24.5);
    assert.equal(mock.requests.at(-1)!.url, "/api/v1/sandboxes/sbx-1/metrics?range=24h");

    const hib = await client.hibernateSandbox("sbx-1", { archive: true });
    assert.equal(hib.sandbox.state, "hibernated");
    assert.equal(hib.r2_zstd_mib, 128);
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, { upload_to_r2: true });

    const woken = await client.wakeSandbox("sbx-1", { reason: "clean_hibernate" });
    assert.equal(woken.sandbox.state, "running");
    assert.equal(woken.wake_ms, 344);
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, { reason: "clean_hibernate" });

    const forked = await client.forkSandbox("sbx-1", {
      name: "polecat-1",
      mode: "live_ram_and_disk",
    });
    assert.equal(forked.id, "sbx-fork-1");
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, {
      name: "polecat-1",
      mode: "live_ram_and_disk",
    });

    const recovered = await client.recoverSandbox("sbx-1", {
      snapshot_id: "snap-ckpt-1",
      name: "prod-restored",
    });
    assert.equal(recovered.id, "sbx-rec-1");
    assert.equal(recovered.name, "prod-restored");
    assert.equal(mock.requests.at(-1)!.method, "POST");
    assert.equal(mock.requests.at(-1)!.url, "/api/v1/sandboxes/sbx-1/recover");
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, {
      snapshot_id: "snap-ckpt-1",
      name: "prod-restored",
    });

    const stopped = await client.stopSandbox("sbx-1", { take_final_snapshot: true });
    assert.equal(stopped.sandbox.state, "stopped");
    assert.equal(stopped.snapshot_id, "snap-final-1");

    const destroyed = await client.destroySandbox("sbx-1");
    assert.equal(destroyed, undefined);
    assert.equal(mock.requests.at(-1)!.method, "DELETE");
    assert.equal(mock.requests.at(-1)!.url, "/api/v1/sandboxes/sbx-1");
  });

  it("exercises exec, readFile (JSON + raw), and writeFile (text + binary)", async () => {
    const out1 = await client.exec("sbx-1", { cmd: "uname -a", cwd: "/workspace", timeout_secs: 30 });
    assert.equal(out1.exit_code, 0);
    assert.equal(out1.stdout, "ran: uname -a\n");
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, {
      cmd: "uname -a",
      cwd: "/workspace",
      timeout_secs: 30,
    });

    const out2 = await client.exec("sbx-1", "echo hi");
    assert.equal(out2.stdout, "ran: echo hi\n");

    const writtenText = await client.writeFile("sbx-1", {
      path: "/tmp/hello.txt",
      content: "hello ring0",
      mode: 0o600,
    });
    assert.equal(writtenText.bytes_written, 11);
    assert.equal(mock.requests.at(-1)!.method, "PUT");

    const writtenBin = await client.writeFile("sbx-1", "/tmp/bin.dat", new Uint8Array([1, 2, 3, 4]));
    assert.equal(writtenBin.bytes_written, 4);
    assert.equal(mock.requests.at(-1)!.bodyJson?.content_base64, "AQIDBA==");

    const readJson = await client.readFile("sbx-1", "/tmp/hello.txt", { max_bytes: 1024 });
    assert.equal(readJson.content_utf8, "contents of /tmp/hello.txt");
    assert.equal(
      mock.requests.at(-1)!.url,
      "/api/v1/sandboxes/sbx-1/files?path=%2Ftmp%2Fhello.txt&max_bytes=1024",
    );

    const readRaw = await client.readFile("sbx-1", "/tmp/hello.txt", { raw: true });
    assert.ok(readRaw instanceof Uint8Array);
    assert.equal(Buffer.from(readRaw).toString("utf8"), "contents of /tmp/hello.txt");
  });

  it("exercises Safe YOLO policy, approvals, desktop, snapshots, schedules, billing, and nodes", async () => {
    const policyRes = await client.updateNetworkPolicy("sbx-1", {
      outbound: "allow",
      inbound: "ring0-only",
      allow_domains: ["api.openai.com"],
      credentials: [
        {
          domain: "api.openai.com",
          header_name: "Authorization",
          placeholder: "Bearer_DUMMY",
          secret_ref: "sk-live-secret",
        },
      ],
      budgets: [
        {
          id: "b1",
          domain: "api.openai.com",
          path_prefix: "/v1/",
          max_requests: 50,
          window_secs: 3600,
        },
      ],
      approvals: [
        {
          id: "a1",
          domain: "api.stripe.com",
          methods: ["POST"],
          path_prefix: "/v1/charges",
        },
      ],
    });
    assert.equal(policyRes.applied, true);

    const approvals = await client.listApprovals("sbx-1");
    assert.equal(approvals[0]?.approval_id, "appr-42");

    const resolved = await client.resolveApproval("sbx-1", "appr-42", {
      approved: true,
      reason: "verified",
    });
    assert.equal(resolved.resolved, true);
    assert.equal(resolved.approved, true);

    const desk = await client.startDesktop("sbx-1", { width: 1920, height: 1080, fps: 60 });
    assert.equal(desk.websocket_port, 6901);

    const shotJson = await client.desktopScreenshot("sbx-1", { format: "png" });
    assert.equal(shotJson.format, "png");
    assert.equal(shotJson.image_base64, PNG_HEADER.toString("base64"));

    const shotRaw = await client.desktopScreenshot("sbx-1", { format: "png", raw: true });
    assert.ok(shotRaw instanceof Uint8Array);
    assert.deepEqual(Buffer.from(shotRaw), PNG_HEADER);
    assert.equal(mock.requests.at(-1)!.headers.accept, "image/png");

    const inp = await client.desktopInput("sbx-1", {
      action: "mouse_click",
      x: 400,
      y: 300,
      button: 1,
      count: 1,
    });
    assert.equal(inp.duration_ms, 4);

    // Typed held input, drag-and-drop, modifier clicks, and horizontal scroll helpers
    await client.desktopMouseClick("sbx-1", {
      x: 120,
      y: 240,
      button: 1,
      count: 3,
      modifiers: ["ctrl", "shift"],
    });
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, {
      action: "mouse_click",
      x: 120,
      y: 240,
      button: 1,
      count: 3,
      modifiers: ["ctrl", "shift"],
    });

    await client.desktopDoubleClick("sbx-1", {
      x: 150,
      y: 160,
      modifiers: ["alt"],
    });
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, {
      action: "double_click",
      x: 150,
      y: 160,
      modifiers: ["alt"],
    });

    await client.mouseDown("sbx-1", { x: 10, y: 20, button: 3 });
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, {
      action: "mouse_down",
      x: 10,
      y: 20,
      button: 3,
    });

    await client.mouseUp("sbx-1", { button: 3 });
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, {
      action: "mouse_up",
      button: 3,
    });

    await client.mouseDrag("sbx-1", {
      x: 100,
      y: 200,
      endX: 500,
      endY: 450,
      button: 1,
      steps: 15,
      modifiers: ["shift"],
    });
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, {
      action: "mouse_drag",
      x: 100,
      y: 200,
      end_x: 500,
      end_y: 450,
      button: 1,
      steps: 15,
      modifiers: ["shift"],
    });

    await client.keyDown("sbx-1", "cmd", { target: "browser" });
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, {
      action: "key_down",
      key: "cmd",
      target: "browser",
    });

    await client.keyUp("sbx-1", "super", { target: "browser" });
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, {
      action: "key_up",
      key: "super",
      target: "browser",
    });

    await client.desktopScroll("sbx-1", {
      x: 400,
      y: 300,
      deltaX: -6,
      deltaY: 2,
      modifiers: ["ctrl"],
    });
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, {
      action: "scroll",
      x: 400,
      y: 300,
      delta_y: 2,
      delta_x: -6,
      modifiers: ["ctrl"],
    });

    const deskStop = await client.stopDesktop("sbx-1");
    assert.equal(deskStop.stopped, true);

    const snap = await client.createSnapshot("sbx-1", { label: "checkpoint-1", archive: true });
    assert.equal(snap.snapshot_id, "snap-ckpt-1");
    assert.equal(snap.uploaded_to_r2, true);

    const snaps = await client.listSnapshots();
    assert.equal(snaps.length, 1);

    const sched = await client.createSchedule("sbx-1", {
      interval_secs: 300,
      cmd: "uptime",
      rehibernate_after: true,
    });
    assert.equal(sched.id, "sched-12345678");

    const scheds = await client.listSchedules("sbx-1");
    assert.equal(scheds.length, 1);

    const bal = await client.getBalance();
    assert.equal(bal.remaining_credits_usd, 19.928);

    const nodes = await client.listNodes();
    assert.equal(nodes[0]?.node_id, "node-us-east-1");
  });

  it("exercises Console parity endpoints: overview, PATCH sandbox, secrets, approvals, environments, ssh keys, webhook test, audit logs", async () => {
    const overview = await client.getConsoleOverview();
    assert.equal(overview.org.id, "org_default");
    assert.equal(overview.counts.secrets, 1);
    assert.equal(overview.billing.credits_remaining_usd, 19.928);
    assert.equal(overview.recent_audit_logs.length, 1);

    const patched = await client.updateSandbox("sbx-1", {
      name: "renamed-box",
      idle_hibernate_secs: 900,
      hard_ttl_secs: 172800,
    });
    assert.equal(patched.name, "renamed-box");
    assert.equal(patched.idle_hibernate_secs, 900);

    const resized = await client.resizeSandbox("sbx-1", { size: "small" });
    assert.equal(resized.previous_size, "micro");
    assert.equal(resized.size, "small");
    assert.equal(resized.vcpus, 2);
    assert.equal(resized.memory_mib, 4096);
    assert.equal(resized.disk_gib, 50);
    assert.equal(resized.resized_live, true);
    assert.equal(resized.restarted, false);
    assert.equal(resized.disk_expanded, true);
    assert.equal(resized.detail, "Resized microVM in place without restart.");
    assert.equal(resized.sandbox.size, "small");
    assert.equal(mock.requests.at(-1)!.method, "PATCH");
    assert.equal(mock.requests.at(-1)!.url, "/api/v1/sandboxes/sbx-1/resize");
    assert.deepEqual(mock.requests.at(-1)!.bodyJson, { size: "small" });

    const createdSecret = await client.createSecret({
      name: "ANTHROPIC_API_KEY",
      value: "sk-ant-real-1234",
      description: "Prod Claude key",
      allowed_domains: ["api.anthropic.com"],
    });
    assert.equal(createdSecret.version, 1);
    assert.equal((await client.listSecrets()).length, 1);
    assert.equal((await client.getSecret("ANTHROPIC_API_KEY")).name, "ANTHROPIC_API_KEY");
    assert.equal(
      (await client.rotateSecret("ANTHROPIC_API_KEY", { value: "sk-ant-rotated-9999" })).version,
      2,
    );
    assert.equal(await client.deleteSecret("ANTHROPIC_API_KEY"), undefined);

    const allApprovals = await client.listAllApprovals();
    assert.equal(allApprovals[0]?.approval_id, "appr-42");

    assert.equal(await client.deleteSchedule("sbx-1", "sched-12345678"), undefined);
    assert.equal(await client.deleteSnapshot("snap-ckpt-1"), undefined);

    const env = await client.upsertEnvironment("claude-prod", {
      repos: ["https://github.com/acme/app"],
      setup_script: "npm ci",
      safe_for_third_parties: true,
    });
    assert.equal(env.safe_for_third_parties, true);

    const addedKey = await client.addSshKey({
      name: "macbook",
      public_key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIExample user@mac",
    });
    assert.equal(addedKey.id, "sshk-1");
    assert.equal((await client.listSshKeys()).length, 1);
    assert.equal(await client.deleteSshKey("sshk-1"), undefined);

    const ping = await client.testWebhook("whk-1");
    assert.equal(ping.delivered, true);
    assert.equal(ping.http_status, 200);

    const logs = await client.listAuditLogs({
      limit: 25,
      sandbox_id: "sbx-1",
      action: "secret.created",
    });
    assert.equal(logs[0]?.action, "secret.created");
    assert.equal(
      mock.requests.at(-1)!.url,
      "/api/v1/audit-logs?limit=25&sandbox_id=sbx-1&action=secret.created",
    );
  });

  it("exercises GitHub Actions Ephemeral Runner integration and org-wide job endpoints", async () => {
    const list = await client.listGitHubActionsIntegrations();
    assert.equal(list[0]?.id, "gha-1");

    const created = await client.createGitHubActionsIntegration({
      name: "org-runners",
      scope: "org",
      owner: "acme",
      github_token_secret_name: "GITHUB_ORG_PAT",
      default_size: "large",
      required_labels: ["self-hosted", "ring0"],
      cache_snapshot_id: "snap-ci-base",
      enable_nested_kvm: true,
      runner_group_id: 3,
      runner_version: "2.323.0",
      auto_terminate_on_complete: true,
      allow_public_repos: false,
      allow_fork_prs: false,
    });
    assert.equal(created.integration.id, "gha-2");
    assert.equal(created.webhook_secret, "whsec_gha_onetime_secret_123");

    const detail = await client.getGitHubActionsIntegration("gha-1");
    assert.equal(detail.integration.id, "gha-1");
    assert.equal(detail.jobs[0]?.sandbox_id, "sbx-ci-1");

    const updated = await client.updateGitHubActionsIntegration("gha-1", {
      default_size: "large",
      enable_nested_kvm: true,
      enabled: false,
      allow_public_repos: true,
      allow_fork_prs: true,
    });
    assert.equal(updated.integration.enabled, false);

    const jobs = await client.listGitHubActionsJobs("gha-1");
    assert.equal(jobs[0]?.github_job_id, 9001);

    const allJobs = await client.listAllGhaJobs({ limit: 25 });
    assert.equal(allJobs.length, 1);
    assert.equal(allJobs[0]?.integration_name, "acme-ci");
    assert.equal(mock.requests.at(-1)!.url, "/api/v1/integrations/github-actions/jobs?limit=25");

    const jobDetail = await client.getGhaJobDetail("ghj-1");
    assert.equal(jobDetail.id, "ghj-1");
    assert.match(jobDetail.logs_excerpt ?? "", /All tests passed/);
    assert.equal(jobDetail.integration?.id, "gha-1");
    assert.equal(jobDetail.timeline[0]?.action, "gha.job.completed");
    assert.equal(mock.requests.at(-1)!.url, "/api/v1/integrations/github-actions/jobs/ghj-1");

    const deleted = await client.deleteGitHubActionsIntegration("gha-1");
    assert.deepEqual(deleted, { deleted: true, id: "gha-1" });
  });
});

/** Fetch stub that answers after `delayMs` unless the request signal aborts first. */
function delayedJsonFetch(delayMs: number, body: unknown): typeof globalThis.fetch {
  return (_input, init) =>
    new Promise<Response>((resolve, reject) => {
      const timer = setTimeout(() => resolve(Response.json(body)), delayMs);
      init?.signal?.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(init.signal?.reason);
      });
    });
}

describe("@ring0/sdk GitHub Actions integration responses as served by the live API", () => {
  // The API serializes integration views flattened at the top level (serde flatten), not nested.
  const flatView = {
    id: "gha_a72c1a1ecf2b",
    org_id: "org-1",
    name: "acme-ci",
    scope: "repo",
    owner: "acme",
    repo: "monorepo",
    auth_mode: "pat",
    selected_repos: [],
    webhook_url: "https://api.ring0.run/api/v1/integrations/github-actions/gha_a72c1a1ecf2b/webhook",
    has_github_token: true,
    default_size: "micro",
    required_labels: ["self-hosted", "ring0"],
    enable_nested_kvm: false,
    runner_group_id: 1,
    runner_version: "2.338.2",
    auto_terminate_on_complete: true,
    allow_public_repos: false,
    allow_fork_prs: false,
    enabled: true,
    jobs_dispatched: 0,
    jobs_completed: 0,
    jobs_failed: 0,
    created_at: "2026-12-05T06:51:08Z",
    updated_at: "2026-12-05T06:51:08Z",
  };
  const job = { id: "ghj-1", integration_id: flatView.id, github_job_id: 9001, status: "completed" };

  function flatApi(): typeof globalThis.fetch {
    return async (input, init) => {
      const method = init?.method ?? "GET";
      const path = new URL(String(input)).pathname;
      if (method === "POST" && path === "/api/v1/integrations/github-actions") {
        return Response.json({ ...flatView, webhook_secret: "whsec_onetime" }, { status: 201 });
      }
      if (method === "GET" && path === `/api/v1/integrations/github-actions/${flatView.id}`) {
        return Response.json({ ...flatView, jobs: [job] });
      }
      if (method === "PATCH" && path === `/api/v1/integrations/github-actions/${flatView.id}`) {
        const body = JSON.parse(String(init?.body)) as { rotate_webhook_secret?: boolean };
        return Response.json({
          ...flatView,
          enabled: false,
          ...(body.rotate_webhook_secret ? { webhook_secret: "whsec_rotated" } : {}),
        });
      }
      return Response.json({ error: "not_found", message: path }, { status: 404 });
    };
  }

  const client = new Ring0Client({ apiUrl: "https://api.test", apiKey: VALID_KEY, fetch: flatApi() });

  it("createGitHubActionsIntegration returns { integration, webhook_url, webhook_secret }", async () => {
    const { integration, webhook_url, webhook_secret } = await client.createGitHubActionsIntegration({
      name: "acme-ci",
      scope: "repo",
      owner: "acme",
      repo: "monorepo",
    });
    assert.equal(integration.id, flatView.id);
    assert.equal(integration.name, "acme-ci");
    assert.equal(webhook_url, flatView.webhook_url);
    assert.equal(webhook_secret, "whsec_onetime");
    assert.equal(integration.webhook_secret, undefined);
  });

  it("getGitHubActionsIntegration returns { integration, jobs }", async () => {
    const detail = await client.getGitHubActionsIntegration(flatView.id);
    assert.equal(detail.integration.id, flatView.id);
    assert.equal(detail.integration.jobs, undefined);
    assert.equal(detail.jobs.length, 1);
    assert.equal(detail.jobs[0]?.github_job_id, 9001);
  });

  it("updateGitHubActionsIntegration returns { integration } and surfaces a rotated webhook_secret", async () => {
    const updated = await client.updateGitHubActionsIntegration(flatView.id, { enabled: false });
    assert.equal(updated.integration.id, flatView.id);
    assert.equal(updated.integration.enabled, false);
    assert.equal(updated.webhook_secret, undefined);

    const rotated = await client.updateGitHubActionsIntegration(flatView.id, {
      rotate_webhook_secret: true,
    });
    assert.equal(rotated.integration.id, flatView.id);
    assert.equal(rotated.webhook_secret, "whsec_rotated");
    assert.equal(rotated.integration.webhook_secret, undefined);
  });
});

describe("@ring0/sdk response types match live API payloads", () => {
  function staticApi(routes: Record<string, unknown>): typeof globalThis.fetch {
    return async (input) => {
      const path = new URL(String(input)).pathname;
      return path in routes
        ? Response.json(routes[path])
        : Response.json({ error: "not_found", message: path }, { status: 404 });
    };
  }

  it("getConsoleOverview exposes the counts and nullable plan limit the API returns", async () => {
    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      fetch: staticApi({
        "/api/v1/console/overview": {
          is_admin: false,
          org: { id: "org-1", slug: "org-1", name: "org-1", plan: "pro" },
          counts: {
            sandboxes_total: 3,
            running: 1,
            hibernated: 1,
            stopped: 1,
            secrets: 2,
            environments: 0,
            snapshots: 4,
            schedules: 0,
            webhooks: 0,
            ssh_keys: 1,
            api_keys: 1,
          },
          billing: {
            credits_remaining_usd: 99.5,
            current_burn_rate_usd_per_hr: 0,
            free_tier_weekly_used_secs: 0,
            free_tier_weekly_limit_secs: null,
          },
          recent_audit_logs: [],
        },
      }),
    });
    const overview = await client.getConsoleOverview();
    const total: number = overview.counts.sandboxes_total;
    const running: number = overview.counts.running;
    const hibernated: number = overview.counts.hibernated;
    const stopped: number = overview.counts.stopped;
    const limit: number | null | undefined = overview.billing.free_tier_weekly_limit_secs;
    assert.deepEqual([total, running, hibernated, stopped], [3, 1, 1, 1]);
    assert.equal(limit, null);
  });

  it("upsertEnvironment types secret_files as the redacted view the API returns", async () => {
    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      fetch: staticApi({
        "/api/v1/environments/env-1": {
          name: "env-1",
          repos: [],
          env_vars: {},
          secret_files: [{ path: "/root/.cfg", mode: 384, redacted: true }],
          setup_script: "",
          safe_for_third_parties: false,
          created_at: "2026-12-05T06:44:44Z",
          updated_at: "2026-12-05T06:44:44Z",
        },
      }),
    });
    const env = await client.upsertEnvironment("env-1", {
      secret_files: [{ path: "/root/.cfg", content: "k=v", mode: 0o600 }],
    });
    const redacted: boolean | undefined = env.secret_files[0]?.redacted;
    assert.equal(redacted, true);
    assert.equal(env.secret_files[0]?.mode, 0o600);
  });
});

describe("@ring0/sdk paginated org-wide lists", () => {
  function recordingApi(urls: string[], body: unknown): typeof globalThis.fetch {
    return async (input) => {
      const url = new URL(String(input));
      urls.push(`${url.pathname}${url.search}`);
      return Response.json(body);
    };
  }

  it("listAuditLogs forwards offset so entries beyond the 200-entry page cap are reachable", async () => {
    const urls: string[] = [];
    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      fetch: recordingApi(urls, { audit_logs: [], total: 450, limit: 200, offset: 400, has_more: false }),
    });
    await client.listAuditLogs({ limit: 200, offset: 400 });
    assert.equal(urls.at(-1), "/api/v1/audit-logs?limit=200&offset=400");
  });

  it("listAllGhaJobs forwards offset, status, repo, q, and sort filters", async () => {
    const urls: string[] = [];
    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      fetch: recordingApi(urls, []),
    });
    await client.listAllGhaJobs({ limit: 50, offset: 50 });
    assert.equal(urls.at(-1), "/api/v1/integrations/github-actions/jobs?limit=50&offset=50");

    await client.listAllGhaJobs({
      limit: 25,
      offset: 0,
      status: "failed",
      repo: "acme/api",
      q: "cargo",
      sort: "active_first",
    });
    assert.equal(
      urls.at(-1),
      "/api/v1/integrations/github-actions/jobs?limit=25&offset=0&status=failed&repo=acme%2Fapi&q=cargo&sort=active_first",
    );
  });
});

describe("@ring0/sdk exec client timeout", () => {
  const execBody = {
    exit_code: 0,
    stdout: "ok\n",
    stderr: "",
    duration_ms: 5,
    truncated: false,
    timed_out: false,
  };

  it("keeps headroom over the server default exec timeout when timeout_secs is omitted", async () => {
    // The server applies a 60 s default when timeout_secs is absent, so the client must not
    // abort at its own (shorter or equal) request timeout while the command is still allowed to run.
    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      timeoutMs: 50,
      fetch: delayedJsonFetch(200, execBody),
    });
    const out = await client.exec("sbx-1", "sleep 59");
    assert.equal(out.stdout, "ok\n");
  });

  it("treats timeout_secs 0 as the server default exec timeout", async () => {
    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      timeoutMs: 50,
      fetch: delayedJsonFetch(200, execBody),
    });
    const out = await client.exec("sbx-1", "sleep 59", { timeout_secs: 0 });
    assert.equal(out.exit_code, 0);
  });

  it("returns a command that ran past timeout_secs as a result with its captured output", async () => {
    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      fetch: delayedJsonFetch(0, {
        exit_code: 124,
        stdout: "partial\n",
        stderr: "command timed out after 1s\n",
        duration_ms: 1004,
        truncated: false,
        timed_out: true,
      }),
    });
    const out = await client.exec("sbx-1", "echo partial; sleep 5", { timeout_secs: 1 });
    assert.equal(out.timed_out, true);
    assert.equal(out.exit_code, 124);
    assert.equal(out.stdout, "partial\n");
    assert.equal(out.stderr, "command timed out after 1s\n");
  });

  it("still applies the client timeout to non-exec requests", async () => {
    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      timeoutMs: 50,
      fetch: delayedJsonFetch(200, { status: "ok", service: "ring0-api", version: "0" }),
    });
    await assert.rejects(
      () => client.health(),
      (err: unknown) => err instanceof Ring0Error && err.code === "network_error",
    );
  });
});

describe("@ring0/sdk streaming, retries, and AbortSignal", () => {
  it("execStream returns raw SSE Response with Accept: text/event-stream", async () => {
    let seenAccept = "";
    let seenUrl = "";
    const mockFetch: typeof globalThis.fetch = async (input, init) => {
      seenUrl = String(input);
      seenAccept = String((init?.headers as Record<string, string>)?.Accept ?? "");
      return new Response("event: stdout\ndata: {\"chunk\":\"hi\"}\n\n", {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    };
    const client = new Ring0Client({ apiUrl: "https://api.test", apiKey: VALID_KEY, fetch: mockFetch });
    const res = await client.execStream("sbx-1", { cmd: "echo hi" });
    assert.equal(seenUrl, "https://api.test/api/v1/sandboxes/sbx-1/commands/stream");
    assert.equal(seenAccept, "text/event-stream");
    assert.equal(res.status, 200);
    assert.match(await res.text(), /event: stdout/);
  });

  it("retries retryable 503 responses on idempotent calls when retryAttempts > 1", async () => {
    let calls = 0;
    const mockFetch: typeof globalThis.fetch = async () => {
      calls += 1;
      if (calls < 3) {
        return new Response(JSON.stringify({ error: "unavailable" }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      retryAttempts: 3,
      retryBaseMs: 5,
      fetch: mockFetch,
    });
    const list = await client.listSandboxes();
    assert.deepEqual(list, []);
    assert.equal(calls, 3);
  });

  it("defaults to 3 retry attempts, sends ring0-sdk-ts User-Agent, and honors Retry-After on capacity 429s", async () => {
    let calls = 0;
    let seenUserAgent = "";
    const mockFetch: typeof globalThis.fetch = async (_input, init) => {
      calls += 1;
      seenUserAgent = String((init?.headers as Record<string, string>)?.["User-Agent"] ?? "");
      if (calls === 1) {
        return new Response(
          JSON.stringify({
            error: "resource_exhausted",
            message: "capacity temporarily full",
            retry_after_secs: 30,
          }),
          {
            status: 429,
            headers: {
              "Content-Type": "application/json",
              "Retry-After": "0.01",
            },
          },
        );
      }
      return new Response(
        JSON.stringify({
          id: "sbx-fork-1",
          name: "forked",
          size: "micro",
          region: "us-east",
          state: "running",
          nested_kvm: false,
          generation: 1,
          node_id: "node-1",
          ssh_command: "ring0 ssh sbx-fork-1",
          preview_base_url: "https://on.ring0.run/s/sbx-fork-1",
          idle_hibernate_secs: 1800,
          hard_ttl_secs: 86400,
          last_state_change_unix: 1,
          created_at: "2026-12-22T00:00:00Z",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      );
    };
    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      fetch: mockFetch,
    });
    assert.equal(client.retryAttempts, 3);
    assert.equal(client.maxRetryDelayMs, 60_000);
    // POST /fork is not idempotent for 502s, but transient 429 with Retry-After is retried safely.
    const forked = await client.forkSandbox("sbx-1", { name: "forked" });
    assert.equal(forked.id, "sbx-fork-1");
    assert.equal(calls, 2);
    assert.match(seenUserAgent, /^ring0-sdk-ts\//);
  });

  it("retries 429 with HTTP-date Retry-After and body retry_after_secs, clamping to maxRetryDelayMs", async () => {
    const delays: number[] = [];
    const realSetTimeout = globalThis.setTimeout;
    const origSetTimeout = globalThis.setTimeout;
    globalThis.setTimeout = ((fn: (...args: unknown[]) => void, ms?: number, ...rest: unknown[]) => {
      delays.push(ms ?? 0);
      return origSetTimeout(fn, 0, ...rest);
    }) as typeof globalThis.setTimeout;

    try {
      let calls = 0;
      const mockFetch: typeof globalThis.fetch = async () => {
        calls += 1;
        if (calls === 1) {
          return new Response(
            JSON.stringify({ error: "resource_exhausted", message: "busy", retry_after_secs: 30 }),
            { status: 429, headers: { "Content-Type": "application/json", "Retry-After": "30" } },
          );
        }
        if (calls === 2) {
          return new Response(
            JSON.stringify({ error: "resource_exhausted", message: "still busy", retry_after_secs: 120 }),
            { status: 429, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      };
      const client = new Ring0Client({
        apiUrl: "https://api.test",
        apiKey: VALID_KEY,
        retryAttempts: 3,
        maxRetryDelayMs: 60_000,
        fetch: mockFetch,
      });
      const list = await client.listSandboxes();
      assert.deepEqual(list, []);
      assert.equal(calls, 3);
      assert.deepEqual(delays, [30_000, 60_000]);
    } finally {
      globalThis.setTimeout = realSetTimeout;
    }
  });

  it("does NOT retry plan/quota 429s without Retry-After and surfaces retryAfterSecs when exhausted", async () => {
    let quotaCalls = 0;
    const quotaClient = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      retryAttempts: 3,
      fetch: async () => {
        quotaCalls += 1;
        return new Response(
          JSON.stringify({ error: "concurrency_limit_exceeded", message: "plan cap reached" }),
          { status: 429, headers: { "Content-Type": "application/json" } },
        );
      },
    });
    await assert.rejects(
      () => quotaClient.createSandbox({ name: "capped" }),
      (err: unknown) =>
        err instanceof Ring0Error &&
        err.status === 429 &&
        err.code === "concurrency_limit_exceeded" &&
        err.retryAfterSecs === undefined,
    );
    assert.equal(quotaCalls, 1);

    let capCalls = 0;
    const exhaustedClient = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      retryAttempts: 2,
      maxRetryDelayMs: 5,
      fetch: async () => {
        capCalls += 1;
        return new Response(
          JSON.stringify({ error: "resource_exhausted", message: "full", retry_after_secs: 30 }),
          { status: 429, headers: { "Content-Type": "application/json", "Retry-After": "30" } },
        );
      },
    });
    await assert.rejects(
      () => exhaustedClient.createSandbox({ name: "full" }),
      (err: unknown) =>
        err instanceof Ring0Error &&
        err.status === 429 &&
        err.code === "resource_exhausted" &&
        err.retryAfterSecs === 30,
    );
    assert.equal(capCalls, 2);
  });

  it("propagates caller AbortSignal cancellation", async () => {
    const controller = new AbortController();
    const mockFetch: typeof globalThis.fetch = async (_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        const sig = init?.signal;
        if (sig?.aborted) {
          reject(sig.reason);
          return;
        }
        sig?.addEventListener("abort", () => reject(sig.reason), { once: true });
      });
    };
    const client = new Ring0Client({ apiUrl: "https://api.test", apiKey: VALID_KEY, fetch: mockFetch });
    const p = client.listSandboxes(controller.signal);
    controller.abort(new Error("caller cancelled"));
    await assert.rejects(() => p, /caller cancelled/);
  });
});

describe("@ring0/sdk API parity: receipts, races, stacks, volumes, wire policies, VLANs, orgs, keys, browser/recording", () => {
  it("supports receipts, races, stacks, volumes, and approval hibernation fields", async () => {
    const calls: Array<{ method: string; url: string; auth?: string; body?: Record<string, unknown> }> = [];
    const sampleReceipt = {
      id: "rcpt-01",
      org_id: "org-1",
      sandbox_id: "sbx-1",
      trigger: "manual",
      key_id: "r0-ed25519-test",
      payload_sha256: "abc123",
      issued_at: "2026-12-07T00:00:00Z",
      envelope: {
        payloadType: "application/vnd.ring0.execution-receipt+json",
        payload: "e30=",
        signatures: [{ keyid: "r0-ed25519-test", sig: "sig-b64" }],
      },
      receipt: {
        schema_version: "1",
        receipt_id: "rcpt-01",
        issuer: "https://api.ring0.run",
        issued_at: "2026-12-07T00:00:00Z",
        trigger: "manual",
        org_id: "org-1",
        sandbox_id: "sbx-1",
        node_id: "ny2-01",
        size: "default",
        generation: 2,
        state_at_issue: "running",
        started_at: "2026-12-07T00:00:00Z",
        ended_at: "2026-12-07T00:01:00Z",
        active_secs: 60,
        compute_cost_usd: 0.01,
        egress: {
          outbound_mode: "allow",
          raw_ip_egress_blocked: true,
          allowed_domains: ["api.github.com"],
          observed_domains: [{ domain: "api.github.com", hits: 3, via_dns: true, via_tls: true }],
          blocked_domains: [],
          credential_rules_count: 1,
          budget_rules_count: 1,
          approval_rules_count: 1,
          egress_bytes_total: 4096,
        },
        approvals: [],
      },
    };
    const sampleSbx = {
      id: "sbx-1",
      name: "agent-1",
      size: "default",
      region: "us-east",
      state: "running",
      nested_kvm: false,
      generation: 1,
      node_id: "ny2-01",
      ssh_command: "ring0 ssh sbx-1",
      preview_base_url: "https://on.ring0.run/s/sbx-1",
      idle_hibernate_secs: 0,
      hard_ttl_secs: 86400,
      last_state_change_unix: 1700000000,
      created_at: "2026-12-07T00:00:00Z",
      attached_volumes: [
        {
          volume_id: "vol-1",
          volume_slug: "monorepo",
          revision: "v1",
          mount_path: "/workspace",
          read_only: false,
          volume_index: 0,
        },
      ],
    };
    const sampleRace = {
      race: {
        id: "race-1",
        org_id: "org-1",
        source_sandbox_id: "sbx-1",
        name: "fix-auth",
        status: "running",
        budget_group_id: "bg-1",
        max_compute_cost_usd: 2.5,
        branch_ids: ["sbx-b1", "sbx-b2"],
        created_at: "2026-12-07T00:00:00Z",
        updated_at: "2026-12-07T00:00:00Z",
      },
      branches: [sampleSbx],
      total_compute_cost_usd: 0.12,
    };
    const sampleStack = {
      stack: {
        id: "stk-1",
        org_id: "org-1",
        name: "staging",
        vlan_id: "vlan-1",
        node_id: "ny2-01",
        members: [{ service_name: "agent", sandbox_id: "sbx-1" }],
        created_at: "2026-12-07T00:00:00Z",
        updated_at: "2026-12-07T00:00:00Z",
      },
      members: [
        {
          service_name: "agent",
          internal_hostname: "agent.internal",
          sandbox_id: "sbx-1",
          sandbox: sampleSbx,
        },
      ],
    };
    const sampleVolume = {
      id: "vol-1",
      org_id: "org-1",
      name: "monorepo",
      slug: "monorepo",
      node_id: "ny2-01",
      region: "us-east",
      size_gib: 50,
      latest_revision: "v2",
      revisions: [{ revision: "v2", source_sandbox_id: "sbx-1", created_at: "2026-12-07T00:00:00Z" }],
      attached_sandbox_ids: ["sbx-1"],
      created_at: "2026-12-07T00:00:00Z",
      updated_at: "2026-12-07T00:00:00Z",
    };

    const mockFetch: typeof globalThis.fetch = async (input, init) => {
      const u = new URL(String(input));
      const method = init?.method ?? "GET";
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
      calls.push({ method, url: u.pathname + u.search, auth: headers.Authorization, body });

      const json = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), {
          status,
          headers: { "Content-Type": "application/json" },
        });

      if (u.pathname === "/api/v1/.well-known/ring0-receipt-keys.json") {
        return json({ keys: [{ kty: "OKP", crv: "Ed25519", kid: "r0-ed25519-test", x: "pub" }] });
      }
      if (method === "POST" && u.pathname === "/api/v1/sandboxes") return json(sampleSbx, 201);
      if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-1/approvals/apr-1") {
        return json({ resolved: true, approval_id: "apr-1", approved: true, woke_sandbox: true, wake_ms: 340 });
      }
      if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-1/receipt") return json(sampleReceipt, 201);
      if (method === "GET" && u.pathname === "/api/v1/sandboxes/sbx-1/receipts") return json({ receipts: [sampleReceipt] });
      if (method === "GET" && u.pathname === "/api/v1/receipts") return json({ receipts: [sampleReceipt] });
      if (method === "GET" && u.pathname === "/api/v1/receipts/rcpt-01") return json(sampleReceipt);
      if (method === "POST" && u.pathname === "/api/v1/receipts/verify") {
        return json({ valid: true, key_id: "r0-ed25519-test", payload_sha256: "abc123", receipt: sampleReceipt.receipt });
      }
      if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-1/race") return json(sampleRace, 201);
      if (method === "GET" && u.pathname === "/api/v1/races") return json({ races: [sampleRace] });
      if (method === "GET" && u.pathname === "/api/v1/races/race-1") return json(sampleRace);
      if (method === "GET" && u.pathname === "/api/v1/races/race-1/diffs") {
        return json({ race_id: "race-1", path: "/workspace", diffs: [] });
      }
      if (method === "POST" && u.pathname === "/api/v1/races/race-1/promote") {
        return json({ race: sampleRace.race, winner: sampleSbx, receipt: sampleReceipt, reaped_sandbox_ids: ["sbx-b2"] });
      }
      if (method === "DELETE" && u.pathname === "/api/v1/races/race-1") {
        return json({ race: sampleRace.race, reaped_sandbox_ids: [] });
      }
      if (method === "POST" && u.pathname === "/api/v1/stacks") return json(sampleStack, 201);
      if (method === "GET" && u.pathname === "/api/v1/stacks") return json({ stacks: [sampleStack] });
      if (method === "GET" && u.pathname === "/api/v1/stacks/stk-1") return json(sampleStack);
      if (method === "POST" && u.pathname === "/api/v1/stacks/stk-1/hibernate") return json(sampleStack);
      if (method === "POST" && u.pathname === "/api/v1/stacks/stk-1/wake") return json(sampleStack);
      if (method === "POST" && u.pathname === "/api/v1/stacks/stk-1/fork") return json(sampleStack, 201);
      if (method === "DELETE" && u.pathname === "/api/v1/stacks/stk-1") {
        return json({ deleted: true, stack_id: "stk-1", destroyed_sandbox_ids: ["sbx-1"] });
      }
      if (method === "POST" && u.pathname === "/api/v1/volumes") return json(sampleVolume, 201);
      if (method === "GET" && u.pathname === "/api/v1/volumes") return json({ volumes: [sampleVolume] });
      if (method === "GET" && u.pathname === "/api/v1/volumes/monorepo") return json(sampleVolume);
      if (method === "POST" && u.pathname === "/api/v1/volumes/monorepo/snapshot") return json(sampleVolume);
      if (method === "DELETE" && u.pathname === "/api/v1/volumes/monorepo") {
        return json({ deleted: true, volume_id: "vol-1" });
      }
      return json({ error: "not_found" }, 404);
    };

    const client = new Ring0Client({ apiUrl: "https://api.test", apiKey: VALID_KEY, fetch: mockFetch });

    // Create sandbox with CoW volumes, VLAN, hibernate-on-approval-hold, wire rules (Git/Postgres/SSH), and gRPC rules
    const sbx = await client.createSandbox({
      name: "agent-1",
      vlan: "staging",
      volumes: [{ volume: "monorepo", revision: "v1", mount_path: "/workspace" }],
      network_policy: {
        outbound: "allow",
        allow_domains: ["github.com", "grpc.billing.example.com"],
        credentials: [
          {
            domain: "grpc.billing.example.com",
            methods: ["POST"],
            path_prefix: "/acme.billing.v1.BillingService/",
            header_name: "authorization",
            placeholder: "Bearer placeholder_billing",
            secret_ref: "secret:BILLING_GRPC_TOKEN",
          },
        ],
        budgets: [
          {
            id: "grpc-billing-cap",
            domain: "grpc.billing.example.com",
            methods: ["POST"],
            path_prefix: "/acme.billing.v1.BillingService/CreateCharge",
            max_requests: 20,
            window_secs: 3600,
          },
        ],
        approvals: [
          { id: "deploy", domain: "api.prod.example", hibernate_after_secs: 60 },
          {
            id: "grpc-charge",
            domain: "grpc.billing.example.com",
            methods: ["POST"],
            path_prefix: "/acme.billing.v1.BillingService/CreateCharge",
            timeout_secs: 300,
            hibernate_after_secs: 60,
          },
        ],
        git_rules: [{ domain: "github.com", protected_refs: ["refs/heads/main"] }],
        postgres_rules: [
          {
            upstream_host: "db.internal",
            upstream_database: "staging",
            upstream_user: "readonly",
            upstream_password: "secret:PG_PASS",
            upstream_tls: true,
            mode: "approve_writes",
          },
        ],
        ssh_rules: [
          {
            id: "ssh-github",
            host_alias: "ssh.internal",
            listen_port: 22,
            upstream_host: "github.com",
            upstream_port: 22,
            upstream_user: "git",
            credential_value: "secret:GITHUB_DEPLOY_KEY",
            dummy_user: "git",
            upstream_host_key_sha256: "SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU",
            allow_commands: [],
            allow_ref_prefixes: ["refs/heads/feat/"],
            protected_refs: ["refs/heads/main", "refs/heads/master"],
            require_approval_on_protected: true,
            require_approval_on_delete: true,
            require_approval_on_unknown_cmd: false,
            approval_timeout_secs: 300,
            approval_hibernate_after_secs: 60,
            approval_webhook_url: "",
          },
        ],
        redis_rules: [
          {
            id: "redis-staging",
            host_alias: "redis.internal",
            listen_port: 6379,
            upstream_host: "redis.staging.example.com",
            upstream_port: 6379,
            upstream_username: "agent_ro",
            upstream_password: "secret:STAGING_REDIS_PASS",
            upstream_tls: true,
            upstream_db: 2,
            dummy_password: "dummy_redis_pw",
            mode: "approve_writes",
            allow_key_prefixes: ["agent:", "cache:"],
            approval_timeout_secs: 300,
            approval_hibernate_after_secs: 60,
            approval_webhook_url: "",
          },
        ],
        mysql_rules: [
          {
            id: "mysql-staging",
            host_alias: "mysql.internal",
            listen_port: 3306,
            upstream_host: "mysql.staging.example.com",
            upstream_port: 3306,
            upstream_database: "staging_app",
            upstream_user: "app_svc",
            upstream_password: "secret:STAGING_MYSQL_PASS",
            upstream_tls: true,
            dummy_user: "agent",
            dummy_password: "dummy_mysql_pw",
            mode: "approve_destructive",
            approval_timeout_secs: 300,
            approval_hibernate_after_secs: 60,
            approval_webhook_url: "",
          },
        ],
        mongo_rules: [
          {
            id: "mongo-staging",
            host_alias: "mongo.internal",
            listen_port: 27017,
            upstream_host: "mongo.staging.example.com",
            upstream_port: 27017,
            upstream_database: "staging_app",
            auth_source: "admin",
            upstream_user: "app_svc",
            upstream_password: "secret:STAGING_MONGO_PASS",
            upstream_tls: true,
            dummy_user: "agent",
            dummy_password: "dummy_mongo_pw",
            mode: "approve_writes",
            approval_timeout_secs: 300,
            approval_hibernate_after_secs: 60,
            approval_webhook_url: "",
          },
        ],
        kafka_rules: [
          {
            id: "kafka-staging",
            host_alias: "kafka.internal",
            listen_port: 9092,
            upstream_host: "kafka.staging.example.com",
            upstream_port: 9092,
            sasl_mechanism: "SCRAM-SHA-256",
            sasl_username: "kafka_svc",
            sasl_password: "secret:STAGING_KAFKA_PASS",
            upstream_tls: true,
            dummy_username: "agent",
            dummy_password: "dummy_kafka_pw",
            mode: "approve_destructive",
            allow_topics: ["events.staging", "agent-tasks"],
            approval_timeout_secs: 300,
            approval_hibernate_after_secs: 60,
            approval_webhook_url: "",
          },
        ],
        budget_group_id: "bg-1",
      },
    });
    assert.equal(sbx.attached_volumes?.[0]?.volume_slug, "monorepo");
    assert.equal((calls.at(-1)?.body?.volumes as unknown[])?.length, 1);
    const sentPolicy = calls.at(-1)?.body?.network_policy as {
      ssh_rules?: Array<Record<string, unknown>>;
      redis_rules?: Array<Record<string, unknown>>;
      mysql_rules?: Array<Record<string, unknown>>;
      mongo_rules?: Array<Record<string, unknown>>;
      kafka_rules?: Array<Record<string, unknown>>;
      credentials?: Array<Record<string, unknown>>;
      approvals?: Array<Record<string, unknown>>;
    };
    assert.equal(sentPolicy?.ssh_rules?.length, 1);
    assert.equal(sentPolicy?.ssh_rules?.[0]?.id, "ssh-github");
    assert.equal(sentPolicy?.ssh_rules?.[0]?.host_alias, "ssh.internal");
    assert.equal(sentPolicy?.ssh_rules?.[0]?.listen_port, 22);
    assert.equal(sentPolicy?.ssh_rules?.[0]?.upstream_host, "github.com");
    assert.equal(sentPolicy?.ssh_rules?.[0]?.upstream_user, "git");
    assert.equal(sentPolicy?.ssh_rules?.[0]?.credential_value, "secret:GITHUB_DEPLOY_KEY");
    assert.equal(
      sentPolicy?.ssh_rules?.[0]?.upstream_host_key_sha256,
      "SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU",
    );
    assert.deepEqual(sentPolicy?.ssh_rules?.[0]?.allow_ref_prefixes, ["refs/heads/feat/"]);
    assert.deepEqual(sentPolicy?.ssh_rules?.[0]?.protected_refs, ["refs/heads/main", "refs/heads/master"]);
    assert.equal(sentPolicy?.ssh_rules?.[0]?.require_approval_on_protected, true);
    assert.equal(sentPolicy?.ssh_rules?.[0]?.require_approval_on_delete, true);
    assert.equal(sentPolicy?.ssh_rules?.[0]?.require_approval_on_unknown_cmd, false);
    assert.equal(sentPolicy?.ssh_rules?.[0]?.approval_timeout_secs, 300);
    assert.equal(sentPolicy?.ssh_rules?.[0]?.approval_hibernate_after_secs, 60);
    assert.equal(sentPolicy?.redis_rules?.length, 1);
    assert.equal(sentPolicy?.redis_rules?.[0]?.id, "redis-staging");
    assert.equal(sentPolicy?.redis_rules?.[0]?.host_alias, "redis.internal");
    assert.equal(sentPolicy?.redis_rules?.[0]?.listen_port, 6379);
    assert.equal(sentPolicy?.redis_rules?.[0]?.upstream_host, "redis.staging.example.com");
    assert.equal(sentPolicy?.redis_rules?.[0]?.upstream_port, 6379);
    assert.equal(sentPolicy?.redis_rules?.[0]?.upstream_username, "agent_ro");
    assert.equal(sentPolicy?.redis_rules?.[0]?.upstream_password, "secret:STAGING_REDIS_PASS");
    assert.equal(sentPolicy?.redis_rules?.[0]?.upstream_tls, true);
    assert.equal(sentPolicy?.redis_rules?.[0]?.upstream_db, 2);
    assert.equal(sentPolicy?.redis_rules?.[0]?.dummy_password, "dummy_redis_pw");
    assert.equal(sentPolicy?.redis_rules?.[0]?.mode, "approve_writes");
    assert.deepEqual(sentPolicy?.redis_rules?.[0]?.allow_key_prefixes, ["agent:", "cache:"]);
    assert.equal(sentPolicy?.redis_rules?.[0]?.approval_timeout_secs, 300);
    assert.equal(sentPolicy?.redis_rules?.[0]?.approval_hibernate_after_secs, 60);
    assert.equal(sentPolicy?.mysql_rules?.length, 1);
    assert.equal(sentPolicy?.mysql_rules?.[0]?.id, "mysql-staging");
    assert.equal(sentPolicy?.mysql_rules?.[0]?.host_alias, "mysql.internal");
    assert.equal(sentPolicy?.mysql_rules?.[0]?.listen_port, 3306);
    assert.equal(sentPolicy?.mysql_rules?.[0]?.upstream_host, "mysql.staging.example.com");
    assert.equal(sentPolicy?.mysql_rules?.[0]?.upstream_port, 3306);
    assert.equal(sentPolicy?.mysql_rules?.[0]?.upstream_database, "staging_app");
    assert.equal(sentPolicy?.mysql_rules?.[0]?.upstream_user, "app_svc");
    assert.equal(sentPolicy?.mysql_rules?.[0]?.upstream_password, "secret:STAGING_MYSQL_PASS");
    assert.equal(sentPolicy?.mysql_rules?.[0]?.upstream_tls, true);
    assert.equal(sentPolicy?.mysql_rules?.[0]?.dummy_user, "agent");
    assert.equal(sentPolicy?.mysql_rules?.[0]?.dummy_password, "dummy_mysql_pw");
    assert.equal(sentPolicy?.mysql_rules?.[0]?.mode, "approve_destructive");
    assert.equal(sentPolicy?.mysql_rules?.[0]?.approval_timeout_secs, 300);
    assert.equal(sentPolicy?.mysql_rules?.[0]?.approval_hibernate_after_secs, 60);
    assert.equal(sentPolicy?.mongo_rules?.length, 1);
    assert.equal(sentPolicy?.mongo_rules?.[0]?.id, "mongo-staging");
    assert.equal(sentPolicy?.mongo_rules?.[0]?.host_alias, "mongo.internal");
    assert.equal(sentPolicy?.mongo_rules?.[0]?.listen_port, 27017);
    assert.equal(sentPolicy?.mongo_rules?.[0]?.upstream_host, "mongo.staging.example.com");
    assert.equal(sentPolicy?.mongo_rules?.[0]?.upstream_port, 27017);
    assert.equal(sentPolicy?.mongo_rules?.[0]?.upstream_database, "staging_app");
    assert.equal(sentPolicy?.mongo_rules?.[0]?.auth_source, "admin");
    assert.equal(sentPolicy?.mongo_rules?.[0]?.upstream_user, "app_svc");
    assert.equal(sentPolicy?.mongo_rules?.[0]?.upstream_password, "secret:STAGING_MONGO_PASS");
    assert.equal(sentPolicy?.mongo_rules?.[0]?.upstream_tls, true);
    assert.equal(sentPolicy?.mongo_rules?.[0]?.dummy_user, "agent");
    assert.equal(sentPolicy?.mongo_rules?.[0]?.dummy_password, "dummy_mongo_pw");
    assert.equal(sentPolicy?.mongo_rules?.[0]?.mode, "approve_writes");
    assert.equal(sentPolicy?.mongo_rules?.[0]?.approval_timeout_secs, 300);
    assert.equal(sentPolicy?.mongo_rules?.[0]?.approval_hibernate_after_secs, 60);
    assert.equal(sentPolicy?.kafka_rules?.length, 1);
    assert.equal(sentPolicy?.kafka_rules?.[0]?.id, "kafka-staging");
    assert.equal(sentPolicy?.kafka_rules?.[0]?.host_alias, "kafka.internal");
    assert.equal(sentPolicy?.kafka_rules?.[0]?.listen_port, 9092);
    assert.equal(sentPolicy?.kafka_rules?.[0]?.upstream_host, "kafka.staging.example.com");
    assert.equal(sentPolicy?.kafka_rules?.[0]?.upstream_port, 9092);
    assert.equal(sentPolicy?.kafka_rules?.[0]?.sasl_mechanism, "SCRAM-SHA-256");
    assert.equal(sentPolicy?.kafka_rules?.[0]?.sasl_username, "kafka_svc");
    assert.equal(sentPolicy?.kafka_rules?.[0]?.sasl_password, "secret:STAGING_KAFKA_PASS");
    assert.equal(sentPolicy?.kafka_rules?.[0]?.upstream_tls, true);
    assert.equal(sentPolicy?.kafka_rules?.[0]?.dummy_username, "agent");
    assert.equal(sentPolicy?.kafka_rules?.[0]?.dummy_password, "dummy_kafka_pw");
    assert.equal(sentPolicy?.kafka_rules?.[0]?.mode, "approve_destructive");
    assert.deepEqual(sentPolicy?.kafka_rules?.[0]?.allow_topics, ["events.staging", "agent-tasks"]);
    assert.equal(sentPolicy?.kafka_rules?.[0]?.approval_timeout_secs, 300);
    assert.equal(sentPolicy?.kafka_rules?.[0]?.approval_hibernate_after_secs, 60);
    assert.equal(sentPolicy?.credentials?.[0]?.path_prefix, "/acme.billing.v1.BillingService/");
    assert.equal(sentPolicy?.approvals?.[1]?.path_prefix, "/acme.billing.v1.BillingService/CreateCharge");

    // Hibernate-on-approval-hold resolution metadata
    const resolved = await client.resolveApproval("sbx-1", "apr-1", { approved: true });
    assert.equal(resolved.woke_sandbox, true);
    assert.equal(resolved.wake_ms, 340);

    // Receipts (JWKS must be unauthenticated)
    const jwks = await client.getReceiptJwks();
    assert.equal(jwks.keys[0]?.kid, "r0-ed25519-test");
    assert.equal(calls.at(-1)?.auth, undefined);
    const issued = await client.issueSandboxReceipt("sbx-1", { workspace_diff_sha256: "deadbeef" });
    assert.equal(issued.id, "rcpt-01");
    assert.equal((await client.listSandboxReceipts("sbx-1", 10)).length, 1);
    assert.equal((await client.listOrgReceipts(20)).length, 1);
    assert.equal((await client.getReceipt("rcpt-01")).key_id, "r0-ed25519-test");
    const verified = await client.verifyReceiptEnvelope(issued.envelope);
    assert.equal(verified.valid, true);

    // Races
    const race = await client.startRace("sbx-1", { count: 2, name: "fix-auth", max_compute_cost_usd: 2.5 });
    assert.equal(race.race.id, "race-1");
    assert.equal((await client.listRaces(10)).length, 1);
    assert.equal((await client.getRace("race-1")).total_compute_cost_usd, 0.12);
    const diffs = await client.getRaceDiffs("race-1", "/workspace/app");
    assert.equal(diffs.race_id, "race-1");
    assert.equal(calls.at(-1)?.url, "/api/v1/races/race-1/diffs?path=%2Fworkspace%2Fapp");
    const promoted = await client.promoteRace("race-1", { winner_sandbox_id: "sbx-b1" });
    assert.equal(promoted.reaped_sandbox_ids[0], "sbx-b2");
    await client.cancelRace("race-1", true);
    assert.equal(calls.at(-1)?.url, "/api/v1/races/race-1?keep_branches=true");

    // Stacks
    const stack = await client.createStack({
      name: "staging",
      services: [{ name: "agent", size: "default" }],
    });
    assert.equal(stack.stack.id, "stk-1");
    assert.equal((await client.listStacks()).length, 1);
    assert.equal((await client.getStack("stk-1")).members[0]?.internal_hostname, "agent.internal");
    await client.hibernateStack("stk-1");
    await client.wakeStack("stk-1");
    await client.forkStack("stk-1", { name: "staging-copy", mode: "live_ram_and_disk" });
    const delStack = await client.deleteStack("stk-1");
    assert.equal(delStack.deleted, true);

    // Volumes
    const vol = await client.createVolume({ name: "monorepo", size_gib: 50 });
    assert.equal(vol.slug, "monorepo");
    assert.equal((await client.listVolumes()).length, 1);
    assert.equal((await client.getVolume("monorepo")).latest_revision, "v2");
    await client.snapshotVolume("monorepo", { sandbox_id: "sbx-1", revision: "v2" });
    const delVol = await client.deleteVolume("monorepo");
    assert.equal(delVol.deleted, true);
  });

  it("supports auto-tighten policy, VLANs, browser/recording, environments, webhooks, API keys, and orgs", async () => {
    const seen: string[] = [];
    const mockFetch: typeof globalThis.fetch = async (input, init) => {
      const u = new URL(String(input));
      const method = init?.method ?? "GET";
      seen.push(`${method} ${u.pathname}${u.search}`);
      const json = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), {
          status,
          headers: { "Content-Type": "application/json" },
        });
      if (method === "DELETE" && (u.pathname.startsWith("/api/v1/environments/") || u.pathname.startsWith("/api/v1/webhooks/") || u.pathname.startsWith("/api/v1/api-keys/"))) {
        return new Response(null, { status: 204 });
      }
      if (u.pathname.endsWith("/observations")) {
        return json({ sandbox_id: "sbx-1", outbound: "learn", auto_locked: false, allow_domains: [], observed_domains: [], blocked_domains: [], suggested_wildcards: [] });
      }
      if (u.pathname.endsWith("/lock") && u.pathname.includes("/network-policy/")) {
        return json({ sandbox_id: "sbx-1", outbound: "allow", allow_domains: ["api.github.com"] });
      }
      if (u.pathname.endsWith("/allow-domain")) {
        return json({ sandbox_id: "sbx-1", outbound: "allow", domain: "*.github.com", allow_domains: ["*.github.com"] });
      }
      if (u.pathname.endsWith("/relearn") && u.pathname.includes("/network-policy/")) {
        return json({ sandbox_id: "sbx-1", outbound: "learn", learn_window_secs: 3600, allow_domains: [] });
      }
      if (u.pathname.endsWith("/browser")) {
        return method === "POST"
          ? json({ sandbox_id: "sbx-1", websocket_port: 6081, cdp_port: 9222, display: ":100" })
          : json({ stopped: true });
      }
      if (u.pathname.endsWith("/desktop/record")) {
        return json({ sandbox_id: "sbx-1", recording: method !== "DELETE", stopped: method === "DELETE", target: "desktop", display: ":99", output_path: "/tmp/rec.mp4", fps: 30, width: 1280, height: 720, started_unix: 1, duration_ms: 500, size_bytes: 1024 });
      }
      if (u.pathname === "/api/v1/vlans") {
        return method === "GET"
          ? json({ vlans: [{ id: "v-1", org_id: "o-1", slug: "default", name: "Default", cidr: "10.90.0.0/24", is_default: true, member_count: 0, running_count: 0, members: [], created_at: "", updated_at: "" }] })
          : json({ vlan: { id: "v-2", org_id: "o-1", slug: "mesh", name: "Mesh", cidr: "10.90.1.0/24", is_default: false, member_count: 0, running_count: 0, members: [], created_at: "", updated_at: "" } }, 201);
      }
      if (u.pathname === "/api/v1/vlans/mesh") return json({ deleted: true, vlan_id: "v-2", slug: "mesh" });
      if (u.pathname === "/api/v1/sandboxes/sbx-1/vlan") return json({ sandbox: { id: "sbx-1", size: "default", region: "us-east", state: "running", nested_kvm: false, generation: 1, node_id: "n-1", ssh_command: "", preview_base_url: "", idle_hibernate_secs: 0, hard_ttl_secs: 86400, last_state_change_unix: 0, created_at: "" } });
      if (u.pathname === "/api/v1/environments") return json([]);
      if (u.pathname === "/api/v1/environments/dev") return json({ name: "dev", repos: [], env_vars: {}, secret_files: [], setup_script: "", safe_for_third_parties: false, created_at: "", updated_at: "" });
      if (u.pathname === "/api/v1/webhooks") return method === "GET" ? json([]) : json({ id: "wh-1", url: "https://example.com/hook", events: ["approval.required"], enabled: true }, 201);
      if (u.pathname === "/api/v1/webhooks/wh-1/rotate") return json({ id: "wh-1", url: "https://example.com/hook", events: ["approval.required"], enabled: true, secret: "whsec_new" });
      if (u.pathname === "/api/v1/api-keys") return method === "GET" ? json([]) : json({ id: "k-1", name: "ci", key_prefix: "r0_1234", auto_scope_mode: "learning" }, 201);
      if (u.pathname.startsWith("/api/v1/api-keys/k-1/")) return json({ id: "k-1", name: "ci", key_prefix: "r0_1234", auto_scope_mode: "locked", scopes: ["sandboxes:read"] });
      if (u.pathname === "/api/v1/orgs") return method === "GET" ? json({ active_org_id: "o-1", orgs: [] }) : json({ org: { id: "o-2", slug: "team", name: "Team", role: "owner", is_primary: false, is_active: false, plan_tier: "pro", auto_attach_default_vlan: true, running_sandboxes: 0, total_sandboxes: 0, current_burn_rate_usd_per_hr: 0 } }, 201);
      if (u.pathname === "/api/v1/orgs/o-2") return method === "PATCH" ? json({ org: { id: "o-2", slug: "team", name: "Team 2", role: "owner", is_primary: false, is_active: false, plan_tier: "pro", auto_attach_default_vlan: false, running_sandboxes: 0, total_sandboxes: 0, current_burn_rate_usd_per_hr: 0 } }) : json({ deleted: true, org_id: "o-2", active_org_id: "o-1" });
      if (u.pathname === "/api/v1/orgs/active") return json({ active_org_id: "o-2", org: null, orgs: [] });
      if (u.pathname === "/api/v1/billing/plans") {
        return json({
          current_plan: "indie",
          plans: [
            {
              id: "indie",
              name: "Indie",
              monthly_price_usd: 20,
              included_credits_usd: 20,
              credits_recurring: true,
              max_concurrent_sandboxes: 16,
              max_stored_sandboxes: 50,
              max_active_vcpus: 16,
              max_active_ram_mib: 32768,
              max_size: "large",
              allow_xlarge: false,
              allowed_sizes: ["micro", "small", "default", "large"],
              max_manual_snapshots: 15,
              max_snapshot_storage_mib: 61440,
              max_volumes: 3,
              max_volume_size_gib: 60,
              max_volume_total_gib: 60,
              max_rewind_checkpoints: 16,
              max_forensic_storage_mib: 51200,
              max_debug_artifacts: 10,
              max_debug_artifact_ttl_hours: 72,
              max_vcr_cassettes: 250,
              max_vcr_storage_mib: 2048,
              max_custom_templates: 10,
              max_custom_warm_pool_vms: 1,
              max_sleeping_storage_mib: 512000,
              audit_retention_days: 30,
              idle_cleanup_days: null,
              shared_slack_support: false,
            },
          ],
        });
      }
      return json({ error: "not_found" }, 404);
    };

    const client = new Ring0Client({ apiUrl: "https://api.test", apiKey: VALID_KEY, fetch: mockFetch });
    const plans = await client.getBillingPlans();
    assert.equal(plans.current_plan, "indie");
    assert.equal(plans.plans[0].included_credits_usd, 20);
    assert.equal(plans.plans[0].max_stored_sandboxes, 50);
    assert.equal(plans.plans[0].max_active_vcpus, 16);
    assert.equal(plans.plans[0].max_volume_total_gib, 60);
    assert.equal(plans.plans[0].max_forensic_storage_mib, 51200);
    assert.equal(plans.plans[0].max_debug_artifacts, 10);
    assert.equal(plans.plans[0].max_vcr_cassettes, 250);
    assert.equal(plans.plans[0].max_custom_templates, 10);
    assert.equal(plans.plans[0].max_custom_warm_pool_vms, 1);
    assert.equal(plans.plans[0].max_sleeping_storage_mib, 512000);
    assert.equal(plans.plans[0].shared_slack_support, false);
    await client.getNetworkPolicyObservations("sbx-1");
    await client.lockNetworkPolicy("sbx-1", { include_domains: ["api.github.com"] });
    await client.allowNetworkPolicyDomain("sbx-1", "*.github.com");
    await client.relearnNetworkPolicy("sbx-1", { window_secs: 3600 });
    await client.startBrowser("sbx-1", { url: "https://example.com" });
    await client.stopBrowser("sbx-1");
    await client.startDesktopRecording("sbx-1", { target: "desktop", fps: 30 });
    await client.getDesktopRecordingStatus("sbx-1", "desktop");
    await client.stopDesktopRecording("sbx-1", "desktop");
    await client.listVlans();
    await client.createVlan({ name: "Mesh", slug: "mesh" });
    await client.attachSandboxVlan("sbx-1", "mesh");
    await client.detachSandboxVlan("sbx-1");
    await client.deleteVlan("mesh");
    await client.listEnvironments();
    await client.getEnvironment("dev");
    await client.deleteEnvironment("dev");
    await client.listWebhooks();
    await client.createWebhook({ url: "https://example.com/hook", events: ["approval.required"] });
    await client.rotateWebhook("wh-1");
    await client.deleteWebhook("wh-1");
    await client.listApiKeys();
    await client.createApiKey({ name: "ci", auto_scope_days: 7 });
    await client.lockApiKey("k-1", ["sandboxes:read"]);
    await client.relearnApiKey("k-1", 7);
    await client.updateApiKeyScopes("k-1", { add_scopes: ["sandboxes:exec"] });
    await client.revokeApiKey("k-1");
    await client.listOrgs();
    await client.createOrg({ name: "Team" });
    await client.updateOrg("o-2", { name: "Team 2", auto_attach_default_vlan: false });
    await client.setActiveOrg("o-2");
    await client.deleteOrg("o-2");

    assert.ok(seen.includes("GET /api/v1/sandboxes/sbx-1/network-policy/observations"));
    assert.ok(seen.includes("POST /api/v1/sandboxes/sbx-1/browser"));
    assert.ok(seen.includes("DELETE /api/v1/sandboxes/sbx-1/desktop/record?target=desktop"));
    assert.ok(seen.includes("POST /api/v1/api-keys/k-1/lock"));
    assert.ok(seen.includes("POST /api/v1/orgs/active"));
  });

  it("supports OAuth grants, billing checkout/portal, getMe, promptSandbox, createEnvironment, GitHub App endpoints, and 100% parity with canonical MCP catalog", async () => {
    const seen: string[] = [];
    const client = new Ring0Client({
      apiUrl: "http://127.0.0.1:1",
      apiKey: "k-test",
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const method = init?.method ?? "GET";
        seen.push(`${method} ${url.pathname}`);
        if (url.pathname === "/api/v1/sandboxes/sbx-1/prompt") {
          return new Response("event: done\ndata: {\"ok\":true}\n\n", {
            status: 200,
            headers: { "Content-Type": "text/event-stream" },
          });
        }
        const ok = (body: unknown) =>
          new Response(JSON.stringify(body), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        if (url.pathname === "/api/v1/auth/me") return ok({ authenticated: true, auth_kind: "api_key" });
        if (url.pathname === "/api/v1/billing/checkout") return ok({ url: "https://checkout.stripe.com/s_1" });
        if (url.pathname === "/api/v1/billing/portal") return ok({ url: "https://billing.stripe.com/p_1" });
        if (url.pathname === "/api/v1/environments") return ok({ name: "ci-env" });
        if (url.pathname === "/api/v1/oauth/grants") {
          return ok({
            grants: [
              {
                id: "og-1",
                client_id: "r0_cid_1",
                client_name: "Claude Desktop",
                user_email: "dev@ring0.run",
                org_id: "org-1",
                scopes: ["sandboxes:read"],
                resource: "https://api.ring0.run/mcp",
                created_at_unix: 1700000000,
              },
            ],
          });
        }
        if (url.pathname === "/api/v1/oauth/grants/og-1") {
          return ok({ revoked: true, id: "og-1", client_name: "Claude Desktop" });
        }
        if (url.pathname === "/api/v1/integrations/github-app/status") {
          return ok({ configured: true, installations: [] });
        }
        if (url.pathname === "/api/v1/integrations/github-app/installations/42/repos") {
          return ok({ installation_id: 42, repositories: [] });
        }
        if (url.pathname === "/api/v1/integrations/github-app/installations/link") {
          return ok({ id: "gha-1", name: "App Link", scope: "org", owner: "acme" });
        }
        return ok({});
      },
    });

    const me = await client.getMe();
    assert.equal(me.authenticated, true);
    const checkout = await client.createBillingCheckout({ plan: "pro" });
    assert.equal(checkout.url, "https://checkout.stripe.com/s_1");
    const portal = await client.createBillingPortal({ return_url: "https://ring0.run/console" });
    assert.equal(portal.url, "https://billing.stripe.com/p_1");
    const promptResp = await client.promptSandbox("sbx-1", { prompt: "hello", agent: "echo" });
    assert.equal(promptResp.status, 200);
    const env = await client.createEnvironment({ name: "ci-env" });
    assert.equal(env.name, "ci-env");
    const grants = await client.listOAuthGrants();
    assert.equal(grants.length, 1);
    assert.equal(grants[0].client_name, "Claude Desktop");
    const revoked = await client.revokeOAuthGrant("og-1");
    assert.equal(revoked.revoked, true);
    const ghStatus = await client.getGitHubAppStatus();
    assert.equal(ghStatus.configured, true);
    const ghRepos = await client.listGitHubAppInstallationRepos(42);
    assert.equal(ghRepos.installation_id, 42);
    const ghLinked = await client.linkGitHubAppInstallation({ installation_id: 42 });
    assert.equal(ghLinked.integration.id, "gha-1");

    assert.ok(seen.includes("GET /api/v1/oauth/grants"));
    assert.ok(seen.includes("DELETE /api/v1/oauth/grants/og-1"));
    assert.ok(seen.includes("POST /api/v1/sandboxes/sbx-1/prompt"));

    // Automated monorepo parity gate against contracts/mcp/tools.json
    const here = path.dirname(fileURLToPath(import.meta.url));
    const pkgRoot =
      path.basename(path.resolve(here, "..")) === ".test-dist"
        ? path.resolve(here, "..", "..")
        : path.resolve(here, "..");
    const catalogPath = path.resolve(pkgRoot, "..", "..", "contracts", "mcp", "tools.json");
    if (fs.existsSync(catalogPath)) {
      const sdkSrc = fs.readFileSync(path.join(pkgRoot, "src", "index.ts"), "utf8");
      const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8")) as {
        tools: Array<{ name: string; http: { method: string; path: string } }>;
      };
      const normalize = (raw: string): string => {
        const clean = raw
          .replace(/\$\{[^}]+\}/g, "{}")
          .replace(/\{[^}]+\}/g, "{}")
          .split("?")[0];
        if (clean.startsWith("/api/v1") || clean.startsWith("/.well-known")) return clean;
        return `/api/v1${clean.startsWith("/") ? clean : `/${clean}`}`;
      };
      const sdkOps = new Set<string>();
      for (const m of sdkSrc.matchAll(/this\._request\w*(?:<[\s\S]*?>)?\(\s*"([A-Z]+)"\s*,\s*[`"]([^`"]+)[`"]/g)) {
        sdkOps.add(`${m[1]} ${normalize(m[2])}`);
      }
      const missing: string[] = [];
      for (const tool of catalog.tools) {
        const op = `${tool.http.method} ${normalize(tool.http.path)}`;
        if (!sdkOps.has(op)) {
          missing.push(`${tool.name} (${op})`);
        }
      }
      assert.equal(
        catalog.tools.length,
        231,
        `expected 231 canonical MCP tools in contracts/mcp/tools.json, got ${catalog.tools.length}`,
      );
      assert.deepEqual(
        missing,
        [],
        `TypeScript SDK is missing canonical API operations: ${missing.join(", ")}`,
      );
    }
  });

  it("supports Wave 1 and Wave 2 debug artifacts, doom-loop guardrail, checkpoints/rewind, and VCR cassettes", async () => {
    const calls: Array<{ method: string; url: string; body?: Record<string, unknown> }> = [];
    const sampleSbx = {
      id: "sbx-w12",
      name: "agent-w12",
      size: "default",
      region: "us-east",
      state: "running",
      nested_kvm: false,
      generation: 1,
      node_id: "ny2-01",
      ssh_command: "ring0 ssh sbx-w12",
      preview_base_url: "https://on.ring0.run/s/sbx-w12",
      idle_hibernate_secs: 0,
      hard_ttl_secs: 86400,
      last_state_change_unix: 1700000000,
      created_at: "2026-12-08T00:00:00Z",
      rewind_buffer_size: 4,
      auto_checkpoint_on_exec: true,
      doom_loop_status: {
        enabled: true,
        triggered: false,
        estimated_spend_usd: 0.42,
        total_input_tokens: 12000,
        total_output_tokens: 3400,
        consecutive_error_count: 0,
        stalled_turns: 0,
        turn_seq: 3,
        action: "hibernate",
      },
    };
    const sampleTrace = {
      ts_unix: 1700000100,
      proto: "https",
      action: "allow",
      domain: "api.anthropic.com",
      method: "POST",
      path: "/v1/messages",
      status_code: 200,
      duration_ms: 820,
      rule_id: "anthropic-key",
    };
    const sampleArtifact = {
      id: "dbg-01",
      org_id: "org-1",
      receipt_id: "rcpt-dbg-01",
      sandbox_id: "sbx-w12",
      node_id: "ny2-01",
      includes_ram: true,
      size_mib: 512,
      vcpus: 2,
      memory_mib: 4096,
      disk_gib: 20,
      nested_kvm: false,
      failure_reason: "pytest failed",
      exit_code: 1,
      recent_egress_trace: [sampleTrace],
      expires_at_unix: 1700172800,
      expired: false,
      console_url: "https://ring0.run/console/receipts?receipt=rcpt-dbg-01",
      debug_cli: "ring0 debug rcpt-dbg-01",
      created_at: "2026-12-08T00:00:00Z",
    };
    const sampleDebugReceipt = {
      id: "rcpt-dbg-01",
      org_id: "org-1",
      sandbox_id: "sbx-w12",
      trigger: "debug_freeze",
      key_id: "r0-ed25519-test",
      payload_sha256: "deadbeef",
      issued_at: "2026-12-08T00:00:00Z",
      envelope: { payloadType: "application/vnd.ring0.receipt+json", payload: "e30=", signatures: [] },
      receipt: {
        schema_version: "1.0",
        receipt_id: "rcpt-dbg-01",
        issuer: "https://ring0.run",
        issued_at: "2026-12-08T00:00:00Z",
        trigger: "debug_freeze",
        org_id: "org-1",
        sandbox_id: "sbx-w12",
        node_id: "ny2-01",
        size: "default",
        generation: 1,
        state_at_issue: "running",
        started_at: "2026-12-08T00:00:00Z",
        ended_at: "2026-12-08T00:01:00Z",
        active_secs: 60,
        compute_cost_usd: 0.01,
        egress: {
          outbound_mode: "allow",
          raw_ip_egress_blocked: true,
          allowed_domains: ["api.anthropic.com"],
          observed_domains: [],
          blocked_domains: [],
          credential_rules_count: 1,
          budget_rules_count: 0,
          approval_rules_count: 0,
          egress_bytes_total: 1024,
        },
        approvals: [],
        debug_artifact: {
          artifact_id: "dbg-01",
          node_id: "ny2-01",
          includes_ram: true,
          size_mib: 512,
          failure_reason: "pytest failed",
          exit_code: 1,
          expires_at_unix: 1700172800,
          console_url: "https://ring0.run/console/receipts?receipt=rcpt-dbg-01",
          debug_cli: "ring0 debug rcpt-dbg-01",
          recent_egress_trace: [sampleTrace],
        },
      },
    };
    const sampleCheckpoint = {
      id: "ckpt-01",
      org_id: "org-1",
      sandbox_id: "sbx-w12",
      step_index: 1,
      trigger: "manual",
      label: "before-refactor",
      includes_ram: true,
      size_mib: 128,
      zfs_snapshot_name: "tank/sbx-w12@ckpt-01",
      created_at: "2026-12-08T00:00:00Z",
      created_at_unix: 1700000050,
    };
    const sampleEntry = {
      seq: 1,
      match_key: "GET:api.example.com:/v1/items:",
      method: "GET",
      host: "api.example.com",
      path: "/v1/items",
      query: "",
      request_body_sha256: "",
      status_code: 200,
      status_reason: "OK",
      response_headers: [["content-type", "application/json"]] as Array<[string, string]>,
      response_body_b64: "W10=",
      recorded_at_unix: 1700000060,
      latency_ms: 42,
    };
    const sampleCassetteSummary = {
      id: "cas-01",
      org_id: "org-1",
      name: "eval-suite-v1",
      description: "Deterministic eval fixture",
      source_sandbox_id: "sbx-w12",
      domains: ["api.example.com"],
      entry_count: 1,
      size_bytes: 256,
      created_at: "2026-12-08T00:00:00Z",
      updated_at: "2026-12-08T00:00:00Z",
    };
    const sampleCassetteDetail = {
      ...sampleCassetteSummary,
      entries: [sampleEntry],
    };

    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      fetch: async (input, init) => {
        const u = new URL(String(input));
        const method = init?.method ?? "GET";
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
        calls.push({ method, url: u.pathname + u.search, body });

        const json = (data: unknown, status = 200) =>
          new Response(JSON.stringify(data), {
            status,
            headers: { "Content-Type": "application/json" },
          });

        if (method === "POST" && u.pathname === "/api/v1/sandboxes") return json(sampleSbx, 201);
        if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-w12/fork") {
          return json({ ...sampleSbx, id: "sbx-w12-fork", name: "fork-from-ckpt" }, 201);
        }
        if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-w12/race") {
          return json({
            race: {
              id: "race-w12",
              org_id: "org-1",
              source_sandbox_id: "sbx-w12",
              status: "running",
              budget_group_id: "bg-w12",
              branch_ids: ["sbx-r1", "sbx-r2"],
              created_at: "2026-12-08T00:00:00Z",
              updated_at: "2026-12-08T00:00:00Z",
            },
            branches: [sampleSbx],
            total_compute_cost_usd: 0,
          }, 201);
        }
        if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-w12/runs") {
          return json({
            run_id: "run-w12",
            sandbox_id: "sbx-w12",
            cmd: "pytest",
            cwd: "/workspace",
            state: "exited",
            exit_code: 1,
            started_at_unix: 1700000000,
            finished_at_unix: 1700000005,
            duration_ms: 5000,
            total_bytes: 120,
            retained_from_offset: 0,
            truncated: false,
            error: null,
            output_retention_bytes: 16777216,
            output_retention_secs: 86400,
            freeze_on_failure: true,
            freeze_ttl_hours: 72,
            debug_receipt_id: "rcpt-dbg-01",
            debug_artifact_id: "dbg-01",
          }, 201);
        }
        if (method === "GET" && u.pathname === "/api/v1/sandboxes/sbx-w12/network-policy/observations") {
          return json({
            sandbox_id: "sbx-w12",
            outbound: "allow",
            auto_locked: false,
            allow_domains: ["api.anthropic.com"],
            observed_domains: [],
            blocked_domains: [],
            suggested_wildcards: [],
            recent_egress_trace: [sampleTrace],
            doom_loop_status: sampleSbx.doom_loop_status,
            vcr_status: {
              mode: "record",
              cassette_id: "cas-01",
              loaded_entries: 0,
              recorded_entries: 1,
              replay_hits: 0,
              replay_misses: 0,
            },
          });
        }
        if (method === "POST" && u.pathname === "/api/v1/integrations/github-actions") {
          return json({
            id: "gha-w12",
            name: "ci-freeze",
            scope: "repo",
            owner: "acme",
            repo: "app",
            default_size: "default",
            required_labels: ["ring0"],
            enable_nested_kvm: false,
            auto_terminate_on_complete: true,
            freeze_on_failure: true,
            freeze_ttl_hours: 24,
            enabled: true,
            webhook_url: "https://api.ring0.run/webhooks/gha/gha-w12",
            webhook_secret: "whsec_gha",
          }, 201);
        }
        if (method === "PATCH" && u.pathname === "/api/v1/integrations/github-actions/gha-w12") {
          return json({
            id: "gha-w12",
            name: "ci-freeze",
            scope: "repo",
            owner: "acme",
            repo: "app",
            default_size: "default",
            required_labels: ["ring0"],
            enable_nested_kvm: false,
            auto_terminate_on_complete: true,
            freeze_on_failure: false,
            freeze_ttl_hours: 48,
            enabled: true,
          });
        }
        if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-w12/freeze-debug") {
          return json({ artifact: sampleArtifact, receipt: sampleDebugReceipt }, 201);
        }
        if (method === "POST" && u.pathname === "/api/v1/receipts/rcpt-dbg-01/debug-fork") {
          return json({
            sandbox: { ...sampleSbx, id: "sbx-debug-1", name: "debug-session" },
            artifact_id: "dbg-01",
            receipt_id: "rcpt-dbg-01",
            fork_ms: 185,
          }, 201);
        }
        if (method === "GET" && u.pathname === "/api/v1/debug-artifacts") {
          return json({ debug_artifacts: [sampleArtifact] });
        }
        if (method === "DELETE" && u.pathname === "/api/v1/debug-artifacts/dbg-01") {
          return new Response(null, { status: 204 });
        }
        if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-w12/doom-loop/reset") {
          return json({ sandbox_id: "sbx-w12", reset: true });
        }
        if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-w12/checkpoints") {
          return json({ checkpoint: sampleCheckpoint, capture_ms: 48, evicted_checkpoint_ids: [] }, 201);
        }
        if (method === "GET" && u.pathname === "/api/v1/sandboxes/sbx-w12/checkpoints") {
          return json({
            sandbox_id: "sbx-w12",
            rewind_buffer_size: 4,
            auto_checkpoint_on_exec: true,
            checkpoints: [sampleCheckpoint],
          });
        }
        if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-w12/rewind") {
          const isFork = typeof body?.fork_name === "string" && body.fork_name.length > 0;
          return json({
            mode: isFork ? "fork" : "in_place",
            sandbox: isFork ? { ...sampleSbx, id: "sbx-branch-1", name: body?.fork_name } : sampleSbx,
            rewound_to_checkpoint_id: "ckpt-01",
            rewind_ms: 63,
            pruned_newer_checkpoint_ids: isFork ? [] : ["ckpt-02"],
          });
        }
        if (method === "DELETE" && u.pathname === "/api/v1/sandboxes/sbx-w12/checkpoints/ckpt-01") {
          return new Response(null, { status: 204 });
        }
        if (method === "GET" && u.pathname === "/api/v1/cassettes") {
          return json({ cassettes: [sampleCassetteSummary] });
        }
        if (method === "POST" && u.pathname === "/api/v1/cassettes") {
          return json(sampleCassetteDetail, 201);
        }
        if (method === "GET" && u.pathname === "/api/v1/cassettes/cas-01") {
          return json(sampleCassetteDetail);
        }
        if (method === "DELETE" && u.pathname === "/api/v1/cassettes/cas-01") {
          return new Response(null, { status: 204 });
        }
        if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-w12/vcr/flush") {
          return json({
            sandbox_id: "sbx-w12",
            cassette_id: "cas-01",
            flushed_entries: 1,
            total_entries: 1,
          });
        }
        return json({ error: "not_found" }, 404);
      },
    });

    // Extended existing options
    const created = await client.createSandbox({
      name: "agent-w12",
      rewind_buffer_size: 4,
      auto_checkpoint_on_exec: true,
      network_policy: {
        outbound: "allow",
        allow_domains: ["api.anthropic.com", "api.example.com"],
        doom_loop_guard: {
          enabled: true,
          max_spend_usd: 5.0,
          max_repeated_errors: 4,
          action: "hibernate",
          freeze_debug_artifact: true,
        },
        vcr: {
          mode: "record",
          cassette_id: "cas-01",
          domains: ["api.example.com"],
          on_miss: "fail",
        },
      },
    });
    assert.equal(created.rewind_buffer_size, 4);
    assert.equal(created.auto_checkpoint_on_exec, true);
    assert.equal(created.doom_loop_status?.turn_seq, 3);
    assert.equal(calls.at(-1)?.body?.rewind_buffer_size, 4);
    assert.equal(calls.at(-1)?.body?.auto_checkpoint_on_exec, true);

    await client.forkSandbox("sbx-w12", { name: "fork-from-ckpt", from_checkpoint_id: "ckpt-01" });
    assert.equal(calls.at(-1)?.body?.from_checkpoint_id, "ckpt-01");

    await client.startRace("sbx-w12", { count: 2, from_checkpoint_id: "ckpt-01" });
    assert.equal(calls.at(-1)?.body?.from_checkpoint_id, "ckpt-01");

    const run = await client.startRun("sbx-w12", {
      cmd: "pytest",
      freeze_on_failure: true,
      freeze_ttl_hours: 72,
    });
    assert.equal(run.freeze_on_failure, true);
    assert.equal(run.debug_receipt_id, "rcpt-dbg-01");
    assert.equal(run.debug_artifact_id, "dbg-01");
    assert.equal(calls.at(-1)?.body?.freeze_on_failure, true);
    assert.equal(calls.at(-1)?.body?.freeze_ttl_hours, 72);

    const obs = await client.getNetworkPolicyObservations("sbx-w12");
    assert.equal(obs.recent_egress_trace?.[0]?.domain, "api.anthropic.com");
    assert.equal(obs.doom_loop_status?.enabled, true);
    assert.equal(obs.vcr_status?.cassette_id, "cas-01");

    const ghaCreated = await client.createGitHubActionsIntegration({
      name: "ci-freeze",
      scope: "repo",
      owner: "acme",
      repo: "app",
      freeze_on_failure: true,
      freeze_ttl_hours: 24,
    });
    assert.equal(ghaCreated.integration.freeze_on_failure, true);
    assert.equal(calls.at(-1)?.body?.freeze_on_failure, true);
    assert.equal(calls.at(-1)?.body?.freeze_ttl_hours, 24);

    const ghaUpdated = await client.updateGitHubActionsIntegration("gha-w12", {
      freeze_on_failure: false,
      freeze_ttl_hours: 48,
    });
    assert.equal(ghaUpdated.integration.freeze_on_failure, false);
    assert.equal(calls.at(-1)?.body?.freeze_on_failure, false);
    assert.equal(calls.at(-1)?.body?.freeze_ttl_hours, 48);

    // 1-4: Debug artifacts & debug-fork
    const frozen = await client.freezeDebugArtifact("sbx-w12", {
      include_ram: true,
      reason: "pytest failed",
      exit_code: 1,
      ttl_hours: 48,
    });
    assert.equal(frozen.artifact.id, "dbg-01");
    assert.equal(frozen.receipt.receipt.debug_artifact?.artifact_id, "dbg-01");

    const debugFork = await client.debugForkReceipt("rcpt-dbg-01", {
      name: "debug-session",
      network_policy: { outbound: "deny" },
    });
    assert.equal(debugFork.sandbox.id, "sbx-debug-1");
    assert.equal(debugFork.fork_ms, 185);

    const artifacts = await client.listDebugArtifacts();
    assert.equal(artifacts.length, 1);
    assert.equal(artifacts[0]?.id, "dbg-01");

    await client.deleteDebugArtifact("dbg-01");

    // 5: Doom-loop reset
    const dlReset = await client.resetDoomLoop("sbx-w12");
    assert.equal(dlReset.reset, true);
    assert.equal(dlReset.sandbox_id, "sbx-w12");

    // 6-9: Checkpoints & rewind
    const ckptCreated = await client.createCheckpoint("sbx-w12", {
      label: "before-refactor",
      include_ram: true,
      trigger: "manual",
    });
    assert.equal(ckptCreated.checkpoint.id, "ckpt-01");
    assert.equal(ckptCreated.capture_ms, 48);

    const ckpts = await client.listCheckpoints("sbx-w12");
    assert.equal(ckpts.rewind_buffer_size, 4);
    assert.equal(ckpts.checkpoints.length, 1);

    const rewoundInPlace = await client.rewindSandbox("sbx-w12", { steps: 1 });
    assert.equal(rewoundInPlace.mode, "in_place");
    assert.deepEqual(rewoundInPlace.pruned_newer_checkpoint_ids, ["ckpt-02"]);

    const rewoundFork = await client.rewindSandbox("sbx-w12", {
      checkpoint_id: "ckpt-01",
      fork_name: "alt-branch",
    });
    assert.equal(rewoundFork.mode, "fork");
    assert.equal(rewoundFork.sandbox.name, "alt-branch");

    await client.deleteCheckpoint("sbx-w12", "ckpt-01");

    // 10-14: VCR cassettes & flush
    const casCreated = await client.createCassette({
      name: "eval-suite-v1",
      description: "Deterministic eval fixture",
      domains: ["api.example.com"],
      entries: [sampleEntry],
    });
    assert.equal(casCreated.id, "cas-01");
    assert.equal(casCreated.entries.length, 1);

    const cassettes = await client.listCassettes();
    assert.equal(cassettes.length, 1);
    assert.equal(cassettes[0]?.name, "eval-suite-v1");

    const casDetail = await client.getCassette("cas-01");
    assert.equal(casDetail.entries[0]?.status_code, 200);

    const flushed = await client.flushVcr("sbx-w12");
    assert.equal(flushed.cassette_id, "cas-01");
    assert.equal(flushed.flushed_entries, 1);

    await client.deleteCassette("cas-01");

    const visited = calls.map((c) => `${c.method} ${c.url}`);
    for (const expected of [
      "POST /api/v1/sandboxes/sbx-w12/freeze-debug",
      "POST /api/v1/receipts/rcpt-dbg-01/debug-fork",
      "GET /api/v1/debug-artifacts",
      "DELETE /api/v1/debug-artifacts/dbg-01",
      "POST /api/v1/sandboxes/sbx-w12/doom-loop/reset",
      "POST /api/v1/sandboxes/sbx-w12/checkpoints",
      "GET /api/v1/sandboxes/sbx-w12/checkpoints",
      "POST /api/v1/sandboxes/sbx-w12/rewind",
      "DELETE /api/v1/sandboxes/sbx-w12/checkpoints/ckpt-01",
      "GET /api/v1/cassettes",
      "POST /api/v1/cassettes",
      "GET /api/v1/cassettes/cas-01",
      "DELETE /api/v1/cassettes/cas-01",
      "POST /api/v1/sandboxes/sbx-w12/vcr/flush",
    ]) {
      assert.ok(visited.includes(expected), `expected call ${expected}`);
    }
  });

  it("supports all Wave 3 endpoints and enhanced schemas (templates, slack approvals, evals, vlan tailscale, volume DLP, LLM spend caps, multi-host stacks)", async () => {
    const calls: Array<{ method: string; url: string; body?: Record<string, any> }> = [];

    const sampleTemplate = {
      id: "tpl-0123456789ab",
      org_id: "org_default",
      slug: "my-python-agent",
      name: "My Python Agent",
      description: "Python 3.13 + pytest",
      base_image: "ubuntu-24.04",
      dockerfile: "FROM ubuntu-24.04\nRUN pip3 install pytest",
      setup_script: "",
      env_vars: { APP_ENV: "eval" },
      latest_version: 1,
      latest_snapshot_id: "snap-tpl-1",
      r2_sandbox_id: "bld-01",
      r2_snapshot_name: "snap-tpl-1",
      build_status: "ready",
      build_log: "installed pytest",
      build_error: null,
      warm_pool_size: 1,
      warm_pool_tier: "small",
      versions: [
        {
          version: 1,
          snapshot_id: "snap-tpl-1",
          delta_mib: 64,
          created_at: "2026-04-01T00:00:00Z",
        },
      ],
      created_at: "2026-04-01T00:00:00Z",
      updated_at: "2026-04-01T00:00:00Z",
    };

    const sampleOfficialTemplate = {
      id: "official-ubuntu-24.04",
      slug: "ubuntu-24.04",
      name: "Ubuntu 24.04 LTS",
      description: "Default golden image",
      base_image: "ubuntu-24.04",
      official: true,
      is_default: true,
      default_size: "default",
      tags: ["default", "ubuntu"],
    };

    const sampleSlack = {
      integration: {
        configured: true,
        enabled: true,
        channel_id: "C0123456789",
        workspace_name: "Ring0 Ops",
        bot_token_preview: "xoxb-***1234",
        signing_secret_preview: "abcd***wxyz",
        last_notified_at: "2026-04-01T00:05:00Z",
        last_error: null,
        created_at: "2026-04-01T00:00:00Z",
        updated_at: "2026-04-01T00:05:00Z",
      },
      interact_url: "https://api.ring0.run/api/v1/integrations/slack-approvals/interact",
    };

    const sampleEval = {
      id: "eval-0123456789ab",
      org_id: "org_default",
      name: "swe-smoke",
      status: "completed",
      config: {
        size: "small",
        region: "us-east",
        template: "my-python-agent@v1",
        from_snapshot: null,
        volumes: [{ volume: "vol-dlp-1", mount_path: "/data", read_only: true }],
        cassette_id: "cas-01",
        vcr_on_miss: "fail",
        network_policy: null,
        max_llm_spend_usd: 2.5,
        max_concurrency: 4,
        timeout_secs: 300,
        freeze_on_failure: true,
      },
      tasks: [
        {
          id: "task-1",
          name: "unit-check",
          command: "pytest -q",
          grade_command: "test -f passed.txt",
          status: "passed",
          sandbox_id: "sbx-eval-01",
          exit_code: 0,
          grade_exit_code: 0,
          duration_ms: 1450,
          stdout_tail: "1 passed\n",
          stderr_tail: "",
          compute_cost_usd: 0.0002,
          llm_spend_usd: 0.041,
          receipt_id: "rcpt-eval-1",
          debug_artifact_id: null,
          error: null,
          started_at: "2026-04-01T00:00:01Z",
          finished_at: "2026-04-01T00:00:02Z",
        },
      ],
      summary: {
        total_tasks: 1,
        completed_tasks: 1,
        passed_tasks: 1,
        failed_tasks: 0,
        cancelled_tasks: 0,
        pass_rate: 1.0,
        total_compute_cost_usd: 0.0002,
        total_llm_spend_usd: 0.041,
        total_duration_ms: 1450,
      },
      created_at: "2026-04-01T00:00:00Z",
      updated_at: "2026-04-01T00:00:02Z",
      finished_at: "2026-04-01T00:00:02Z",
    };

    const sampleTailscaleResp = {
      vlan_id: "vlan-1",
      vlan_slug: "prod-mesh",
      vlan_cidr: "10.200.1.0/24",
      vni: 10001,
      configured: true,
      config: {
        enabled: true,
        hostname: "ring0-prod-mesh",
        auth_key_preview: "tskey-***9999",
        advertise_vlan_routes: true,
        accept_tailnet_routes: true,
        allowed_tailnet_cidrs: ["100.64.0.0/10"],
        node_id: "ny2-epyc-01",
        updated_at: "2026-04-01T00:00:00Z",
      },
      status: {
        vlan_id: "vlan-1",
        state: "connected",
        tailscale_ip: "100.64.12.34",
        hostname: "ring0-prod-mesh",
        advertise_vlan_routes: true,
        accept_tailnet_routes: true,
        allowed_tailnet_cidrs: ["100.64.0.0/10"],
        advertised_routes: ["10.200.1.0/24"],
        peer_count: 3,
        last_error: null,
        tailscaled_available: true,
      },
      failed_sync_sandbox_ids: [],
    };

    const sampleTaintedVolume = {
      id: "vol-dlp-1",
      org_id: "org_default",
      name: "Customer Exports",
      slug: "customer-exports",
      node_id: "ny2-epyc-01",
      region: "us-east",
      size_gib: 20,
      latest_revision: "v1",
      revisions: [{ revision: "v1", created_at: "2026-04-01T00:00:00Z" }],
      tainted: true,
      dlp_action: "block",
      dlp_detect_pii: true,
      dlp_exempt_domains: ["api.internal.example"],
      dlp_canary_count: 1,
      dlp_shingle_count: 128,
      created_at: "2026-04-01T00:00:00Z",
      updated_at: "2026-04-01T00:01:00Z",
    };

    const mockFetch: typeof fetch = async (input, init) => {
      const u = new URL(String(input));
      const method = init?.method ?? "GET";
      const pathAndQuery = `${u.pathname}${u.search}`;
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, any>) : undefined;
      calls.push({ method, url: pathAndQuery, body });

      const json = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), {
          status,
          headers: { "Content-Type": "application/json" },
        });

      // Enhanced sandbox, race, receipt, policy observations, stack
      if (method === "POST" && u.pathname === "/api/v1/sandboxes") {
        return json(
          {
            id: "sbx-w3-1",
            name: body?.name ?? "sbx-w3-1",
            size: "small",
            region: "us-east",
            state: "running",
            nested_kvm: false,
            generation: 1,
            created_at: "2026-04-01T00:00:00Z",
          },
          201,
        );
      }
      if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-w3-1/race") {
        return json(
          {
            race: {
              id: "race-w3-1",
              org_id: "org_default",
              source_sandbox_id: "sbx-w3-1",
              status: "running",
              budget_group_id: "bg-w3-1",
              max_llm_spend_usd: body?.max_llm_spend_usd ?? null,
              branch_ids: ["sbx-b1", "sbx-b2"],
              created_at: "2026-04-01T00:00:00Z",
              updated_at: "2026-04-01T00:00:00Z",
            },
            branches: [],
            total_compute_cost_usd: 0,
          },
          201,
        );
      }
      if (method === "DELETE" && u.pathname === "/api/v1/races/race-w3-1") {
        if (u.searchParams.get("purge") === "true") {
          return json({
            race: {
              id: "race-w3-1",
              org_id: "org_default",
              source_sandbox_id: "sbx-w3-1",
              status: "cancelled",
              budget_group_id: "bg-w3-1",
              branch_ids: ["sbx-b1", "sbx-b2"],
              created_at: "2026-04-01T00:00:00Z",
              updated_at: "2026-04-01T00:00:01Z",
            },
            race_id: "race-w3-1",
            deleted: true,
            purged: true,
            reaped_sandbox_ids: ["sbx-b1", "sbx-b2"],
            failed_reap_sandbox_ids: [],
          });
        }
        return json({
          deleted: true,
          race_id: "race-w3-1",
          previous_status: "promoted",
        });
      }
      if (method === "GET" && u.pathname === "/api/v1/sandboxes/sbx-w3-1/network-policy/observations") {
        return json({
          sandbox_id: "sbx-w3-1",
          outbound: "allow",
          auto_locked: false,
          allow_domains: ["api.anthropic.com"],
          observed_domains: [],
          blocked_domains: [],
          suggested_wildcards: [],
          doom_loop_status: {
            enabled: true,
            triggered: false,
            estimated_spend_usd: 0.42,
            group_estimated_spend_usd: 1.25,
            total_input_tokens: 12000,
            total_output_tokens: 3000,
            total_cache_read_tokens: 4500,
            consecutive_error_count: 0,
            stalled_turns: 0,
            turn_seq: 3,
            action: "hibernate",
            by_model: [
              {
                model: "claude-sonnet-4-6",
                turns: 3,
                input_tokens: 12000,
                output_tokens: 3000,
                cache_read_tokens: 4500,
                estimated_spend_usd: 0.42,
              },
            ],
          },
          dlp_status: {
            enabled: true,
            indexed_shingles: 128,
            canary_count: 1,
            tier1_blocks: 1,
            tier2_blocks: 0,
            approval_holds: 2,
            last_blocked_reason: "canary_match",
            last_blocked_unix: 1700000200,
          },
        });
      }
      if (method === "GET" && u.pathname === "/api/v1/receipts/rcpt-w3-1") {
        return json({
          id: "rcpt-w3-1",
          org_id: "org_default",
          sandbox_id: "sbx-w3-1",
          trigger: "stop",
          key_id: "r0-ed25519-abc123",
          payload_sha256: "deadbeef",
          issued_at: "2026-04-01T00:00:00Z",
          envelope: { payloadType: "application/vnd.ring0.execution-receipt+json;v=1", payload: "", signatures: [] },
          receipt: {
            schema_version: "ring0.execution_receipt.v1",
            receipt_id: "rcpt-w3-1",
            issuer: "https://ring0.run",
            issued_at: "2026-04-01T00:00:00Z",
            trigger: "stop",
            org_id: "org_default",
            sandbox_id: "sbx-w3-1",
            node_id: "ny2-epyc-01",
            size: "small",
            generation: 1,
            state_at_issue: "stopped",
            started_at: "2026-04-01T00:00:00Z",
            ended_at: "2026-04-01T00:01:00Z",
            active_secs: 60,
            compute_cost_usd: 0.0004,
            egress: {
              outbound_mode: "allow",
              raw_ip_egress_blocked: true,
              allowed_domains: [],
              observed_domains: [],
              blocked_domains: [],
              credential_rules_count: 0,
              budget_rules_count: 0,
              approval_rules_count: 0,
            },
            approvals: [],
            llm_spend_usd: 0.42,
            llm_input_tokens: 12000,
            llm_output_tokens: 3000,
            llm_cache_read_tokens: 4500,
          },
        });
      }
      if (method === "GET" && u.pathname === "/api/v1/stacks/stk-mh-1") {
        return json({
          stack: {
            id: "stk-mh-1",
            org_id: "org_default",
            name: "distributed-stack",
            vlan_id: "vlan-1",
            node_id: "ny2-epyc-01",
            members: [
              { service_name: "api", sandbox_id: "sbx-a", node_id: "ny2-epyc-01" },
              { service_name: "db", sandbox_id: "sbx-b", node_id: "ny2-epyc-02" },
            ],
            created_at: "2026-04-01T00:00:00Z",
            updated_at: "2026-04-01T00:00:00Z",
          },
          node_ids: ["ny2-epyc-01", "ny2-epyc-02"],
          multi_host: true,
          members: [
            { service_name: "api", internal_hostname: "api.internal", sandbox_id: "sbx-a", node_id: "ny2-epyc-01" },
            { service_name: "db", internal_hostname: "db.internal", sandbox_id: "sbx-b", node_id: "ny2-epyc-02" },
          ],
        });
      }

      // Volumes + DLP
      if (method === "POST" && u.pathname === "/api/v1/volumes") {
        return json(sampleTaintedVolume, 201);
      }
      if (method === "PATCH" && u.pathname === "/api/v1/volumes/vol-dlp-1") {
        return json({ ...sampleTaintedVolume, dlp_action: body?.dlp_action ?? "block" });
      }

      // VLAN Tailscale
      if (method === "GET" && u.pathname === "/api/v1/vlans/vlan-1/tailscale") {
        return json(sampleTailscaleResp);
      }
      if (method === "PUT" && u.pathname === "/api/v1/vlans/vlan-1/tailscale") {
        return json(sampleTailscaleResp);
      }
      if (method === "DELETE" && u.pathname === "/api/v1/vlans/vlan-1/tailscale") {
        return json({
          disconnected: true,
          vlan_id: "vlan-1",
          vlan_slug: "prod-mesh",
          status: { ...sampleTailscaleResp.status, state: "disconnected" },
          failed_sync_sandbox_ids: [],
        });
      }

      // Templates
      if (method === "GET" && u.pathname === "/api/v1/templates") {
        return json({ templates: [sampleTemplate], official_templates: [sampleOfficialTemplate] });
      }
      if (method === "POST" && u.pathname === "/api/v1/templates") {
        return json({ template: sampleTemplate }, 201);
      }
      if (method === "GET" && u.pathname === "/api/v1/templates/my-python-agent") {
        return json({ template: sampleTemplate, official: false });
      }
      if (method === "PATCH" && u.pathname === "/api/v1/templates/tpl-0123456789ab") {
        return json({ template: { ...sampleTemplate, warm_pool_size: body?.warm_pool_size ?? 2 } });
      }
      if (method === "POST" && u.pathname === "/api/v1/templates/tpl-0123456789ab/build") {
        return json({ template: { ...sampleTemplate, latest_version: 2 } });
      }
      if (method === "DELETE" && u.pathname === "/api/v1/templates/tpl-0123456789ab") {
        return json({ deleted: true, template_id: "tpl-0123456789ab", slug: "my-python-agent" });
      }

      // Slack Approvals
      if (method === "GET" && u.pathname === "/api/v1/integrations/slack-approvals") {
        return json(sampleSlack);
      }
      if (method === "PUT" && u.pathname === "/api/v1/integrations/slack-approvals") {
        return json(sampleSlack);
      }
      if (method === "POST" && u.pathname === "/api/v1/integrations/slack-approvals/test") {
        return json({ ok: true, channel_id: "C0123456789" });
      }
      if (method === "DELETE" && u.pathname === "/api/v1/integrations/slack-approvals") {
        return json({ deleted: true });
      }

      // Batch Evals
      if (method === "GET" && u.pathname === "/api/v1/evals") {
        return json({ evals: [sampleEval] });
      }
      if (method === "POST" && u.pathname === "/api/v1/evals") {
        return json({ eval: sampleEval }, 201);
      }
      if (method === "GET" && u.pathname === "/api/v1/evals/eval-0123456789ab") {
        return json({ eval: sampleEval });
      }
      if (method === "DELETE" && u.pathname === "/api/v1/evals/eval-0123456789ab") {
        return json({ deleted: true, eval_id: "eval-0123456789ab" });
      }

      return json({ error: "not_found", path: pathAndQuery }, 404);
    };

    const client = new Ring0Client({ apiUrl: "https://api.test", apiKey: VALID_KEY, fetch: mockFetch });

    // Enhanced createSandbox, startRace, cancelRace (purge + finished), observations, receipt, stack
    await client.createSandbox({
      name: "w3-worker",
      template: "my-python-agent@v1",
      max_llm_spend_usd: 5.0,
    });
    assert.equal(calls.at(-1)?.body?.template, "my-python-agent@v1");
    assert.equal(calls.at(-1)?.body?.max_llm_spend_usd, 5.0);

    const raceView = await client.startRace("sbx-w3-1", {
      count: 2,
      max_llm_spend_usd: 10.0,
    });
    assert.equal(raceView.race.max_llm_spend_usd, 10.0);

    const purgedRace = await client.cancelRace("race-w3-1", { keep_branches: false, purge: true });
    assert.equal(purgedRace.purged, true);
    assert.equal(purgedRace.deleted, true);
    assert.equal(calls.at(-1)?.url, "/api/v1/races/race-w3-1?purge=true");

    const deletedFinishedRace = await client.cancelRace("race-w3-1");
    assert.equal(deletedFinishedRace.deleted, true);
    assert.equal(deletedFinishedRace.previous_status, "promoted");

    const obs = await client.getNetworkPolicyObservations("sbx-w3-1");
    assert.equal(obs.doom_loop_status?.group_estimated_spend_usd, 1.25);
    assert.equal(obs.doom_loop_status?.total_cache_read_tokens, 4500);
    assert.equal(obs.doom_loop_status?.by_model?.[0]?.model, "claude-sonnet-4-6");
    assert.equal(obs.dlp_status?.enabled, true);
    assert.equal(obs.dlp_status?.approval_holds, 2);

    const receipt = await client.getReceipt("rcpt-w3-1");
    assert.equal(receipt.receipt.llm_spend_usd, 0.42);
    assert.equal(receipt.receipt.llm_input_tokens, 12000);
    assert.equal(receipt.receipt.llm_output_tokens, 3000);
    assert.equal(receipt.receipt.llm_cache_read_tokens, 4500);

    const mhStack = await client.getStack("stk-mh-1");
    assert.deepEqual(mhStack.node_ids, ["ny2-epyc-01", "ny2-epyc-02"]);
    assert.equal(mhStack.multi_host, true);
    assert.equal(mhStack.members[1]?.node_id, "ny2-epyc-02");

    // Tainted volumes + PATCH /volumes/{id}
    const createdVol = await client.createVolume({
      name: "Customer Exports",
      size_gib: 20,
      tainted: true,
      dlp_action: "block",
      dlp_detect_pii: true,
      dlp_exempt_domains: ["api.internal.example"],
      dlp_canaries: ["CANARY-SECRET-123"],
    });
    assert.equal(createdVol.tainted, true);
    assert.equal(createdVol.dlp_canary_count, 1);

    const updatedVol = await client.updateVolume("vol-dlp-1", {
      dlp_action: "approval_hold",
      reindex: true,
    });
    assert.equal(updatedVol.dlp_action, "approval_hold");
    assert.equal(calls.at(-1)?.body?.reindex, true);

    // VLAN Tailscale
    const tsGet = await client.getVlanTailscale("vlan-1");
    assert.equal(tsGet.configured, true);
    assert.equal(tsGet.status?.tailscale_ip, "100.64.12.34");

    const tsPut = await client.configureVlanTailscale("vlan-1", {
      auth_key: "tskey-auth-example-123456",
      hostname: "ring0-prod-mesh",
      advertise_vlan_routes: true,
      accept_tailnet_routes: true,
      allowed_tailnet_cidrs: ["100.64.0.0/10"],
    });
    assert.equal(tsPut.config?.hostname, "ring0-prod-mesh");

    const tsDel = await client.disconnectVlanTailscale("vlan-1");
    assert.equal(tsDel.disconnected, true);

    // Custom Templates
    const tplList = await client.listTemplates();
    assert.equal(tplList.templates.length, 1);
    assert.equal(tplList.official_templates.length, 1);

    const tplCreated = await client.createTemplate({
      name: "My Python Agent",
      dockerfile: "FROM ubuntu-24.04\nRUN pip3 install pytest",
      warm_pool_size: 1,
      warm_pool_tier: "small",
      build: true,
    });
    assert.equal(tplCreated.id, "tpl-0123456789ab");

    const tplGot = await client.getTemplate("my-python-agent");
    assert.equal(tplGot.official, false);

    const tplUpdated = await client.updateTemplate("tpl-0123456789ab", { warm_pool_size: 2 });
    assert.equal(tplUpdated.warm_pool_size, 2);

    const tplBuilt = await client.buildTemplate("tpl-0123456789ab", { build_async: false });
    assert.equal(tplBuilt.latest_version, 2);

    const tplDeleted = await client.deleteTemplate("tpl-0123456789ab");
    assert.equal(tplDeleted.deleted, true);

    // Slack Approvals
    const slackGet = await client.getSlackApprovals();
    assert.equal(slackGet.integration.enabled, true);

    const slackPut = await client.configureSlackApprovals({
      enabled: true,
      channel_id: "C0123456789",
      workspace_name: "Ring0 Ops",
      bot_token: "xoxb-test-token-1234",
      signing_secret: "secret-signing-key-1234",
    });
    assert.equal(slackPut.interact_url.endsWith("/integrations/slack-approvals/interact"), true);

    const slackTest = await client.testSlackApprovals();
    assert.equal(slackTest.ok, true);

    const slackDel = await client.deleteSlackApprovals();
    assert.equal(slackDel.deleted, true);

    // Batch Evals
    const evalCreated = await client.createEval({
      name: "swe-smoke",
      template: "my-python-agent@v1",
      max_concurrency: 4,
      max_llm_spend_usd: 2.5,
      freeze_on_failure: true,
      tasks: [{ id: "task-1", command: "pytest -q", grade_command: "test -f passed.txt" }],
    });
    assert.equal(evalCreated.id, "eval-0123456789ab");
    assert.equal(evalCreated.summary.pass_rate, 1.0);

    const evals = await client.listEvals();
    assert.equal(evals.length, 1);

    const evalGot = await client.getEval("eval-0123456789ab");
    assert.equal(evalGot.tasks[0]?.receipt_id, "rcpt-eval-1");

    const evalDeleted = await client.deleteEval("eval-0123456789ab");
    assert.equal(evalDeleted.deleted, true);

    const visited = calls.map((c) => `${c.method} ${c.url.split("?")[0]}`);
    for (const expected of [
      "GET /api/v1/evals",
      "POST /api/v1/evals",
      "GET /api/v1/evals/eval-0123456789ab",
      "DELETE /api/v1/evals/eval-0123456789ab",
      "GET /api/v1/integrations/slack-approvals",
      "PUT /api/v1/integrations/slack-approvals",
      "DELETE /api/v1/integrations/slack-approvals",
      "POST /api/v1/integrations/slack-approvals/test",
      "GET /api/v1/templates",
      "POST /api/v1/templates",
      "GET /api/v1/templates/my-python-agent",
      "PATCH /api/v1/templates/tpl-0123456789ab",
      "DELETE /api/v1/templates/tpl-0123456789ab",
      "POST /api/v1/templates/tpl-0123456789ab/build",
      "GET /api/v1/vlans/vlan-1/tailscale",
      "PUT /api/v1/vlans/vlan-1/tailscale",
      "DELETE /api/v1/vlans/vlan-1/tailscale",
      "PATCH /api/v1/volumes/vol-dlp-1",
    ]) {
      assert.ok(visited.includes(expected), `expected call ${expected}`);
    }
  });

  it("rejects empty, dot-segment, separator, control, and encoded traversal path segments before fetch", async () => {
    let fetchCalls = 0;
    const mockFetch: typeof globalThis.fetch = async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify({}), { status: 200 });
    };
    const client = new Ring0Client({ apiUrl: "https://api.test", apiKey: VALID_KEY, fetch: mockFetch });

    // Valid slugs and identifiers (including dots inside version slugs) pass validation.
    for (const ok of ["sbx-123", "ubuntu-24.04", "PROD_API_KEY", "my-template@v2"]) {
      assert.equal(validatePathSegment("id", ok), ok);
    }

    const badSegments = [
      "",
      "   ",
      ".",
      "..",
      " .. ",
      "../secrets/PROD",
      "sbx/evil",
      "sbx\\evil",
      "sbx\0id",
      "sbx\nid",
      "sbx?foo=1",
      "sbx#frag",
      "%2e%2e",
      "sbx%2fevil",
      "sbx%2Fevil",
      "sbx%5cevil",
      "sbx%00evil",
    ];

    for (const bad of badSegments) {
      assert.throws(
        () => validatePathSegment("sandbox_id", bad),
        (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
        `expected validatePathSegment to reject ${JSON.stringify(bad)}`,
      );
      await assert.rejects(
        () => client.getSandbox(bad),
        (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
        `expected getSandbox to reject ${JSON.stringify(bad)}`,
      );
      await assert.rejects(
        () => client.deleteSecret(bad),
        (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
        `expected deleteSecret to reject ${JSON.stringify(bad)}`,
      );
      await assert.rejects(
        () => client.resolveApproval("sbx-1", bad, { approved: true }),
        (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
        `expected resolveApproval to reject approvalId=${JSON.stringify(bad)}`,
      );
      assert.throws(
        () => client.previewUrl(bad, 8080),
        (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
        `expected previewUrl to reject ${JSON.stringify(bad)}`,
      );
    }

    assert.equal(fetchCalls, 0, "rejected path segments must never trigger HTTP requests");
  });

  it("supports all 15 Procedures lifecycle, simulation, governance, and invocation endpoints", async () => {
    const calls: Array<{
      method: string;
      url: string;
      headers: Record<string, string>;
      body?: Record<string, unknown>;
    }> = [];

    const sampleCap = {
      kind: "read",
      domain: "api.stripe.com",
      methods: ["GET"],
      path_prefix: "/v1/charges/",
      secret_ref: "secret:STRIPE_API_KEY",
      header_name: "Authorization",
      header_prefix: "Bearer ",
      target_name: "stripe",
      description: "Read Stripe charges",
    };

    const sampleFixture = {
      name: "small_refund_ok",
      kind: "golden",
      input: { charge_id: "ch_1234", refund_cents: 4500, currency: "usd", reason: "duplicate" },
      expected_status: "completed",
      expected_decision: "refunded",
      http_mocks: [
        {
          method: "GET",
          domain: "api.stripe.com",
          path_prefix: "/v1/charges/",
          status_code: 200,
          body: { id: "ch_1234", amount: 120000, amount_refunded: 20000, currency: "usd", disputed: false },
          phase: "plan",
        },
      ],
    };

    const samplePolicy = {
      auto_approve_max: 50000,
      policy_field: "refund_cents",
      daily_value_cap: 500000,
      max_pending_approvals: 25,
      rate_limit_per_hour: 120,
      concurrency_limit: 10,
      concurrency_key: "charge_id",
      max_phase_duration_secs: 30,
      approval_timeout_secs: 21600,
      require_approval_always: false,
      allowed_caller_key_ids: [],
    };

    const samplePinnedTest = {
      id: "ptest_01",
      name: "reject_disputed",
      input: { charge_id: "ch_disp", refund_cents: 1000 },
      expected_status: "rejected",
      expected_decision: "disputed",
      simulate_decision: "approve",
      simulate_drift: false,
      created_at: 1797379220,
    };

    const sampleSingleSim = {
      name: "custom_input",
      category: "custom",
      passed: true,
      status: "completed",
      plan: { charge_id: "ch_1234", refund_cents: 4500 },
      output: { decision: "refunded", refund_id: "re_123" },
      error: null,
      traces: [{ phase: "plan", method: "GET", domain: "api.stripe.com" }],
      host_verified_facts: ["GET api.stripe.com/v1/charges/ch_1234 -> 200"],
      untrusted_claims: [],
      effects: [{ kind: "write", domain: "api.stripe.com" }],
      duration_ms: 14,
    };

    const sampleSimReport = {
      passed: true,
      build_ok: true,
      static_checks_ok: true,
      static_issues: [],
      golden_passed: 1,
      golden_total: 1,
      adversarial_passed: 12,
      adversarial_total: 12,
      approval_branches_passed: 2,
      approval_branches_total: 2,
      pinned_passed: 0,
      pinned_total: 0,
      observed_capabilities: [sampleCap],
      untested_capabilities: [],
      cases: [sampleSingleSim],
      behavioral_diff: [],
      simulated_at: 1797379210,
    };

    const sampleProcedure = {
      id: "proc_0123456789ab",
      org_id: "org-1",
      slug: "issue-refund",
      name: "Issue Stripe Refund",
      description: "Validates a Stripe charge and issues a refund with approval above $500.",
      status: "active",
      active_revision: 1,
      latest_revision: 1,
      policy: samplePolicy,
      pinned_tests: [],
      invocation_count: 4,
      pending_approvals_count: 1,
      created_at: 1797379200,
      updated_at: 1797379200,
    };

    const sampleRevision = {
      id: "prev_0123456789ab",
      procedure_id: "proc_0123456789ab",
      revision: 1,
      status: "approved",
      summary: "Initial refund procedure",
      source_go: "package procedure\n",
      input_schema: { type: "object" },
      output_schema: { type: "object" },
      requested_capabilities: [sampleCap],
      authorized_capabilities: [sampleCap],
      fixtures: [sampleFixture],
      artifact_sha256: "sha256:aaa",
      manifest_sha256: "sha256:bbb",
      simulation: sampleSimReport,
      review_note: null,
      approved_by: "usr-1",
      approved_at: 1797379250,
      created_at: 1797379200,
      updated_at: 1797379250,
    };

    const sampleInvocation = {
      invocation_id: "pinv_0123456789ab",
      procedure_id: "proc_0123456789ab",
      procedure_slug: "issue-refund",
      org_id: "org-1",
      revision: 1,
      manifest_sha256: "sha256:bbb",
      caller_key_id: "key-1",
      idempotency_key: "ticket-98412-1",
      input_sha256: "sha256:ccc",
      input: { charge_id: "ch_1234", refund_cents: 4500 },
      status: "completed",
      plan: { charge_id: "ch_1234", refund_cents: 4500 },
      plan_hash: "sha256:ddd",
      plan_summary: "Refund $45.00 on ch_1234",
      policy_fields: { refund_cents: 4500 },
      approval: null,
      effects: [{ domain: "api.stripe.com", method: "POST" }],
      outbox: [],
      output: { decision: "refunded", refund_id: "re_123" },
      error_code: null,
      error_message: null,
      receipt_id: "rcpt-123",
      plan_duration_ms: 180,
      execute_duration_ms: 210,
      created_at: 1797379300,
      updated_at: 1797379301,
      completed_at: 1797379301,
    };

    const json = (payload: unknown, status = 200) =>
      new Response(JSON.stringify(payload), {
        status,
        headers: { "Content-Type": "application/json" },
      });

    const mockFetch: typeof globalThis.fetch = async (input, init) => {
      const u = new URL(String(input));
      const method = init?.method ?? "GET";
      const pathAndQuery = `${u.pathname}${u.search}`;
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
      const headers: Record<string, string> = {};
      if (init?.headers && typeof init.headers === "object") {
        for (const [k, v] of Object.entries(init.headers as Record<string, string>)) {
          headers[k] = String(v);
        }
      }
      calls.push({ method, url: pathAndQuery, headers, body });

      if (method === "GET" && u.pathname === "/api/v1/procedures") {
        return json({ procedures: [sampleProcedure] });
      }
      if (method === "POST" && u.pathname === "/api/v1/procedures") {
        return json({ procedure: sampleProcedure, revision: sampleRevision }, 201);
      }
      if (method === "GET" && u.pathname === "/api/v1/procedures/issue-refund") {
        return json({ procedure: sampleProcedure, revisions: [sampleRevision] });
      }
      if (method === "POST" && u.pathname === "/api/v1/procedures/proc_0123456789ab/revisions") {
        return json(
          { procedure: { ...sampleProcedure, latest_revision: 2 }, revision: { ...sampleRevision, revision: 2 } },
          201,
        );
      }
      if (method === "POST" && u.pathname === "/api/v1/procedures/proc_0123456789ab/simulate") {
        return json({ procedure: sampleProcedure, revision: sampleRevision, simulation: sampleSimReport });
      }
      if (method === "POST" && u.pathname === "/api/v1/procedures/proc_0123456789ab/submit") {
        return json({
          procedure: sampleProcedure,
          revision: { ...sampleRevision, status: "pending_approval" },
          review_url: "https://ring0.run/console/procedures/proc_0123456789ab",
        });
      }
      if (method === "POST" && u.pathname === "/api/v1/procedures/proc_0123456789ab/test-input") {
        return json({ simulation_run: sampleSingleSim });
      }
      if (method === "POST" && u.pathname === "/api/v1/procedures/proc_0123456789ab/test-cases") {
        return json(
          { procedure: { ...sampleProcedure, pinned_tests: [samplePinnedTest] }, test_case: samplePinnedTest },
          201,
        );
      }
      if (method === "POST" && u.pathname === "/api/v1/procedures/proc_0123456789ab/approve") {
        return json({ procedure: sampleProcedure, revision: sampleRevision });
      }
      if (method === "PUT" && u.pathname === "/api/v1/procedures/proc_0123456789ab/policy") {
        return json({
          procedure: {
            ...sampleProcedure,
            status: (body?.status as string) ?? "active",
            policy: { ...samplePolicy, auto_approve_max: (body?.auto_approve_max as number | null) ?? null },
          },
        });
      }
      if (method === "POST" && u.pathname === "/api/v1/procedures/issue-refund/invoke") {
        const refundCents = (body?.input as Record<string, unknown> | undefined)?.refund_cents;
        if (refundCents === 95000) {
          return json({ ...sampleInvocation, status: "awaiting_approval", completed_at: null }, 202);
        }
        return json(sampleInvocation, 200);
      }
      if (method === "GET" && u.pathname === "/api/v1/procedures/issue-refund/invocations") {
        return json({ invocations: [sampleInvocation] });
      }
      if (method === "GET" && u.pathname === "/api/v1/procedures/issue-refund/invocations/pinv_0123456789ab") {
        return json(sampleInvocation);
      }
      if (
        method === "POST" &&
        u.pathname === "/api/v1/procedures/issue-refund/invocations/pinv_0123456789ab/decide"
      ) {
        return json({ ...sampleInvocation, status: "completed", approval: { decision: body?.decision } });
      }
      if (
        method === "POST" &&
        u.pathname === "/api/v1/procedures/issue-refund/invocations/pinv_0123456789ab/action"
      ) {
        return json({
          ...sampleInvocation,
          status: body?.action === "cancel" ? "cancelled" : "completed",
        });
      }
      return json({ error: "not_found", path: pathAndQuery }, 404);
    };

    const client = new Ring0Client({ apiUrl: "https://api.test", apiKey: VALID_KEY, fetch: mockFetch });

    const listed = await client.listProcedures({ status: "active", limit: 25 });
    assert.equal(listed.length, 1);
    assert.equal(listed[0].slug, "issue-refund");
    assert.equal(calls.at(-1)?.url, "/api/v1/procedures?status=active&limit=25");

    const created = await client.createProcedure({
      slug: "issue-refund",
      name: "Issue Stripe Refund",
      description: "Validates a Stripe charge and issues a refund with approval above $500.",
      source_go: "package procedure\n",
      input_schema: { type: "object" },
      output_schema: { type: "object" },
      requested_capabilities: [sampleCap],
      fixtures: [sampleFixture],
      policy: { auto_approve_max: 50000, policy_field: "refund_cents" },
    });
    assert.equal(created.procedure.id, "proc_0123456789ab");
    assert.equal(created.revision.revision, 1);

    const fetched = await client.getProcedure("issue-refund");
    assert.equal(fetched.procedure.id, "proc_0123456789ab");
    assert.equal(fetched.revisions.length, 1);

    const revised = await client.createProcedureRevision("proc_0123456789ab", {
      summary: "Handle partial refunds",
      source_go: "package procedure\n// rev 2\n",
      fixtures: [sampleFixture],
    });
    assert.equal(revised.revision.revision, 2);

    const sim = await client.simulateProcedure("proc_0123456789ab", {
      revision: 2,
      run_adversarial: true,
    });
    assert.equal(sim.simulation.passed, true);
    assert.equal(sim.simulation.adversarial_passed, 12);

    const submitted = await client.submitProcedureForApproval("proc_0123456789ab", { revision: 2 });
    assert.equal(submitted.revision.status, "pending_approval");
    assert.ok(submitted.review_url.includes("proc_0123456789ab"));

    const singleRun = await client.testProcedureInput("proc_0123456789ab", {
      revision: 2,
      input: { charge_id: "ch_1234", refund_cents: 4500 },
      simulate_decision: "approve",
      simulate_drift: false,
      simulate_outbox_failure: false,
      fixtures_override: [sampleFixture],
    });
    assert.equal(singleRun.passed, true);
    assert.equal(singleRun.duration_ms, 14);

    const savedCase = await client.saveProcedureTestCase("proc_0123456789ab", {
      name: "reject_disputed",
      input: { charge_id: "ch_disp", refund_cents: 1000 },
      expected_status: "rejected",
      expected_decision: "disputed",
      simulate_decision: "approve",
      simulate_drift: false,
    });
    assert.equal(savedCase.test_case.name, "reject_disputed");
    assert.equal(savedCase.procedure.pinned_tests.length, 1);

    const approved = await client.approveProcedure("proc_0123456789ab", {
      action: "approve",
      revision: 2,
      note: "Looks solid",
      authorized_capabilities: [sampleCap],
    });
    assert.equal(approved.revision.status, "approved");

    const updatedPolicy = await client.updateProcedurePolicy("proc_0123456789ab", {
      status: "disabled",
      auto_approve_max: null,
      require_approval_always: true,
      allowed_caller_key_ids: ["key-1"],
    });
    assert.equal(updatedPolicy.status, "disabled");
    assert.equal(calls.at(-1)?.body?.auto_approve_max, null);

    const invoked = await client.invokeProcedure("issue-refund", {
      input: { charge_id: "ch_1234", refund_cents: 4500 },
      revision: 1,
      idempotency_key: "ticket-98412-1",
    });
    assert.equal(invoked.invocation_id, "pinv_0123456789ab");
    assert.equal(invoked.status, "completed");
    assert.equal(calls.at(-1)?.headers["Idempotency-Key"], "ticket-98412-1");
    assert.equal(calls.at(-1)?.body?.idempotency_key, "ticket-98412-1");

    // 202 awaiting_approval + camelCase idempotencyKey alias
    const awaiting = await client.invokeProcedure("issue-refund", {
      input: { charge_id: "ch_1234", refund_cents: 95000 },
      idempotencyKey: "ticket-98412-2",
    });
    assert.equal(awaiting.status, "awaiting_approval");
    assert.equal(calls.at(-1)?.headers["Idempotency-Key"], "ticket-98412-2");
    assert.equal(calls.at(-1)?.body?.idempotency_key, "ticket-98412-2");

    const invocations = await client.listProcedureInvocations("issue-refund", {
      status: "completed",
      limit: 10,
    });
    assert.equal(invocations.length, 1);
    assert.equal(calls.at(-1)?.url, "/api/v1/procedures/issue-refund/invocations?status=completed&limit=10");

    const inv = await client.getProcedureInvocation("issue-refund", "pinv_0123456789ab");
    assert.equal(inv.receipt_id, "rcpt-123");

    const decided = await client.decideProcedureApproval("issue-refund", "pinv_0123456789ab", {
      decision: "approve",
      note: "Verified ticket",
    });
    assert.equal(decided.status, "completed");

    const cancelled = await client.actOnProcedureInvocation("issue-refund", "pinv_0123456789ab", {
      action: "cancel",
      note: "Duplicate request",
    });
    assert.equal(cancelled.status, "cancelled");

    const visited = calls.map((c) => `${c.method} ${c.url.split("?")[0]}`);
    for (const expected of [
      "GET /api/v1/procedures",
      "POST /api/v1/procedures",
      "GET /api/v1/procedures/issue-refund",
      "POST /api/v1/procedures/proc_0123456789ab/revisions",
      "POST /api/v1/procedures/proc_0123456789ab/simulate",
      "POST /api/v1/procedures/proc_0123456789ab/submit",
      "POST /api/v1/procedures/proc_0123456789ab/test-input",
      "POST /api/v1/procedures/proc_0123456789ab/test-cases",
      "POST /api/v1/procedures/proc_0123456789ab/approve",
      "PUT /api/v1/procedures/proc_0123456789ab/policy",
      "POST /api/v1/procedures/issue-refund/invoke",
      "GET /api/v1/procedures/issue-refund/invocations",
      "GET /api/v1/procedures/issue-refund/invocations/pinv_0123456789ab",
      "POST /api/v1/procedures/issue-refund/invocations/pinv_0123456789ab/decide",
      "POST /api/v1/procedures/issue-refund/invocations/pinv_0123456789ab/action",
    ]) {
      assert.ok(visited.includes(expected), `expected call ${expected}`);
    }

    // Verify traversal protection on procedure and invocation path segments
    await assert.rejects(
      () => client.getProcedure("../secrets"),
      (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
    );
    await assert.rejects(
      () => client.getProcedureInvocation("issue-refund", "../other"),
      (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
    );
  });

  it("supports all 11 Event-Bound Authority endpoints and authority fields on procedures and receipts", async () => {
    const calls: Array<{
      method: string;
      url: string;
      headers: Record<string, string>;
      body?: Record<string, unknown>;
    }> = [];

    const sampleSource = {
      id: "asrc_0123456789ab",
      org_id: "org-1",
      slug: "stripe-refund-events",
      name: "Stripe Refund Events",
      description: "Verifies refund webhooks and mints single-use authority grants.",
      status: "active",
      version: 1,
      ingest_mode: "standard_webhooks",
      ingest_url: "https://api.ring0.run/api/v1/authority/ingest/tok_abc123",
      authority_namespace: "stripe-refund-events",
      allowed_procedures: [{ procedure_id: "proc_0123456789ab", manifest_sha256: "sha256:" + "a".repeat(64) }],
      event_type_field: "/type",
      allowed_event_types: ["charge.dispute.closed"],
      event_id_pointer: "@header:webhook-id",
      business_operation_id_pointer: "/data/charge_id",
      facts_schema: [
        {
          name: "charge_id",
          pointer: "/data/charge_id",
          value_type: "string",
          required: true,
          string_format: "id_token",
          agent_visible: true,
          guest_visible: true,
        },
        {
          name: "max_refund_cents",
          pointer: "/data/amount",
          value_type: "integer",
          required: true,
          min_int: 1,
          max_int: 100000,
          agent_visible: true,
          guest_visible: true,
        },
      ],
      default_ttl_secs: 3600,
      max_mints_per_hour: 500,
      max_active_grants: 1000,
      has_signing_secret: true,
      previous_secret_expires_at: null,
      signing_secret: "whsec_generated_once_secret_123456",
      created_at: 1797379200,
      updated_at: 1797379200,
    };

    const sampleDelivery = {
      id: "adlv_0123456789ab",
      org_id: "org-1",
      source_id: "asrc_0123456789ab",
      status: "minted",
      reason: "ok",
      event_type: "charge.dispute.closed",
      grant_id: "agrt_0123456789ab",
      created_at: 1797379250,
    };

    const sampleGrant = {
      id: "agrt_0123456789ab",
      org_id: "org-1",
      source_id: "asrc_0123456789ab",
      source_slug: "stripe-refund-events",
      source_version: 1,
      authority_namespace: "stripe-refund-events",
      external_event_id: "msg_evt_001",
      business_operation_id: "ch_1234",
      event_type: "charge.dispute.closed",
      event_payload_sha256: "sha256:" + "b".repeat(64),
      facts: { charge_id: "ch_1234", max_refund_cents: 5000 },
      facts_commitment_sha256: "sha256:" + "c".repeat(64),
      allowed_procedures: [{ procedure_id: "proc_0123456789ab", manifest_sha256: "sha256:" + "a".repeat(64) }],
      status: "active",
      attempt_epoch: 0,
      reserved_by_invocation_id: null,
      reservation_expires_at: null,
      consumed_by_invocation_id: null,
      operation_sha256: null,
      dispatch_started_at: null,
      dispatch_upstream_status: null,
      dispatch_request_sha256: null,
      consumed_at: null,
      revoked_at: null,
      revoked_by: null,
      reconciled_at: null,
      reconciled_by: null,
      reconcile_note: null,
      expires_at: 1797382800,
      created_at: 1797379250,
      updated_at: 1797379250,
    };

    const sampleTransition = {
      id: "atrn_0123456789ab",
      grant_id: "agrt_0123456789ab",
      org_id: "org-1",
      from_status: "none",
      to_status: "active",
      attempt_epoch: 0,
      invocation_id: null,
      actor: "key-mint-1",
      reason: "minted",
      created_at: 1797379250,
    };

    const sampleAuthorityConfig = {
      require_grant: true,
      allowed_source_ids: ["asrc_0123456789ab"],
      waive_human_approval: true,
      operation: {
        connection: "stripe",
        method: "POST",
        origin: "https://api.stripe.com",
        path_template: "/v1/refunds",
        encoding: "form",
        fields: {
          charge: { source: "fact", fact: "charge_id" },
          amount: { source: "plan", plan_pointer: "/refund_cents", value_type: "positive_integer", lte_fact: "max_refund_cents" },
          reason: { source: "literal", literal: "requested_by_customer" },
        },
        static_headers: { "Stripe-Version": "2024-06-20" },
      },
    };

    const sampleInvocationAuthority = {
      grant_id: "agrt_0123456789ab",
      source_id: "asrc_0123456789ab",
      source_slug: "stripe-refund-events",
      source_version: 1,
      attempt_epoch: 1,
      facts_commitment_sha256: "sha256:" + "c".repeat(64),
      operation_sha256: "sha256:" + "d".repeat(64),
      operation_preview: {
        connection: "stripe",
        method: "POST",
        origin: "https://api.stripe.com",
        exact_path: "/v1/refunds",
        content_type: "application/x-www-form-urlencoded",
        body_preview: "amount=4500&charge=ch_1234&reason=requested_by_customer",
        operation_sha256: "sha256:" + "d".repeat(64),
        static_headers: { "Stripe-Version": "2024-06-20" },
      },
      dispatch_status: "consumed",
      upstream_status: 200,
      request_sha256: "sha256:" + "e".repeat(64),
    };

    const json = (payload: unknown, status = 200) =>
      new Response(JSON.stringify(payload), {
        status,
        headers: { "Content-Type": "application/json" },
      });

    const mockFetch: typeof globalThis.fetch = async (input, init) => {
      const u = new URL(String(input));
      const method = init?.method ?? "GET";
      const pathAndQuery = `${u.pathname}${u.search}`;
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
      const headers: Record<string, string> = {};
      if (init?.headers && typeof init.headers === "object") {
        for (const [k, v] of Object.entries(init.headers as Record<string, string>)) {
          headers[k] = String(v);
        }
      }
      calls.push({ method, url: pathAndQuery, headers, body });

      if (method === "GET" && u.pathname === "/api/v1/authority/sources") {
        return json({ sources: [sampleSource] });
      }
      if (method === "POST" && u.pathname === "/api/v1/authority/sources") {
        return json(sampleSource, 201);
      }
      if (method === "GET" && u.pathname === "/api/v1/authority/sources/asrc_0123456789ab") {
        return json({ source: sampleSource, recent_deliveries: [sampleDelivery] });
      }
      if (method === "PUT" && u.pathname === "/api/v1/authority/sources/asrc_0123456789ab") {
        return json({ ...sampleSource, version: 2, status: (body?.status as string) ?? "active" });
      }
      if (method === "POST" && u.pathname === "/api/v1/authority/sources/asrc_0123456789ab/rotate-secret") {
        return json({
          ...sampleSource,
          version: 3,
          previous_secret_expires_at: 1797382800,
          signing_secret: "whsec_rotated_secret_987654",
        });
      }
      if (method === "POST" && u.pathname === "/api/v1/authority/sources/asrc_0123456789ab/test-extract") {
        return json({
          valid: true,
          event_type: "charge.dispute.closed",
          external_event_id: "msg_evt_001",
          business_operation_id: "ch_1234",
          facts: { charge_id: "ch_1234", max_refund_cents: 5000 },
          agent_visible_facts: { charge_id: "ch_1234", max_refund_cents: 5000 },
          guest_visible_facts: { charge_id: "ch_1234", max_refund_cents: 5000 },
        });
      }
      if (method === "POST" && u.pathname === "/api/v1/authority/sources/asrc_0123456789ab/events") {
        return json({ accepted: true, deduplicated: false, grant: sampleGrant }, 201);
      }
      if (method === "GET" && u.pathname === "/api/v1/authority/grants") {
        return json({ grants: [sampleGrant] });
      }
      if (method === "GET" && u.pathname === "/api/v1/authority/grants/agrt_0123456789ab") {
        return json({ grant: sampleGrant, transitions: [sampleTransition] });
      }
      if (method === "POST" && u.pathname === "/api/v1/authority/grants/agrt_0123456789ab/revoke") {
        return json({
          grant: { ...sampleGrant, status: "revoked", revoked_at: 1797379300, revoked_by: "usr-1" },
          cancelled_invocation_id: "pinv_cancelled_1",
        });
      }
      if (method === "POST" && u.pathname === "/api/v1/authority/grants/agrt_0123456789ab/reconcile") {
        return json({
          grant: {
            ...sampleGrant,
            status: body?.action === "mark_consumed" ? "consumed" : "closed",
            reconciled_at: 1797379400,
            reconciled_by: "usr-1",
            reconcile_note: body?.note,
          },
        });
      }
      if (method === "POST" && u.pathname === "/api/v1/procedures") {
        return json(
          {
            procedure: { id: "proc_0123456789ab", org_id: "org-1", slug: "refund-eba", name: "Refund", description: "d", status: "draft", latest_revision: 1, policy: {}, pinned_tests: [], invocation_count: 0, pending_approvals_count: 0, created_at: 1, updated_at: 1 },
            revision: { id: "prev_1", procedure_id: "proc_0123456789ab", revision: 1, status: "draft", summary: "init", source_go: "package procedure\n", input_schema: {}, output_schema: {}, requested_capabilities: [], authorized_capabilities: [], fixtures: body?.fixtures ?? [], authority: body?.authority ?? null, created_at: 1, updated_at: 1 },
          },
          201,
        );
      }
      if (method === "POST" && u.pathname === "/api/v1/procedures/proc_0123456789ab/revisions") {
        return json(
          {
            procedure: { id: "proc_0123456789ab", org_id: "org-1", slug: "refund-eba", name: "Refund", description: "d", status: "draft", latest_revision: 2, policy: {}, pinned_tests: [], invocation_count: 0, pending_approvals_count: 0, created_at: 1, updated_at: 1 },
            revision: { id: "prev_2", procedure_id: "proc_0123456789ab", revision: 2, status: "draft", summary: "v2", source_go: "package procedure\n", input_schema: {}, output_schema: {}, requested_capabilities: [], authorized_capabilities: [], fixtures: [], authority: body?.authority ?? null, created_at: 1, updated_at: 1 },
          },
          201,
        );
      }
      if (method === "POST" && u.pathname === "/api/v1/procedures/proc_0123456789ab/test-input") {
        return json({
          simulation_run: {
            name: "custom",
            category: "custom",
            passed: true,
            status: "completed",
            traces: [],
            host_verified_facts: [],
            untrusted_claims: [],
            effects: [],
            duration_ms: 9,
          },
        });
      }
      if (method === "POST" && u.pathname === "/api/v1/procedures/refund-eba/invoke") {
        return json({
          invocation_id: "pinv_eba_1",
          procedure_id: "proc_0123456789ab",
          procedure_slug: "refund-eba",
          org_id: "org-1",
          revision: 2,
          input: body?.input ?? {},
          status: "completed",
          effects: [],
          outbox: [],
          authority: sampleInvocationAuthority,
          receipt_id: "rcpt_eba_1",
          created_at: 1797379300,
          updated_at: 1797379301,
        });
      }
      if (method === "GET" && u.pathname === "/api/v1/receipts/rcpt_eba_1") {
        return json({
          id: "rcpt_eba_1",
          org_id: "org-1",
          sandbox_id: "sbx_eba_1",
          trigger: "procedure_execute",
          key_id: "k1",
          payload_sha256: "sha256:abc",
          issued_at: "2026-12-16T00:00:00Z",
          envelope: { payloadType: "application/vnd.ring0.receipt+json", payload: "e30=", signatures: [] },
          receipt: {
            schema_version: "1",
            receipt_id: "rcpt_eba_1",
            issuer: "ring0",
            issued_at: "2026-12-16T00:00:00Z",
            trigger: "procedure_execute",
            org_id: "org-1",
            sandbox_id: "sbx_eba_1",
            node_id: "ny2-epyc-01",
            size: "micro",
            generation: 1,
            state_at_issue: "stopped",
            started_at: "2026-12-16T00:00:00Z",
            ended_at: "2026-12-16T00:00:01Z",
            active_secs: 1,
            compute_cost_usd: 0.0001,
            egress: {
              outbound_mode: "deny",
              raw_ip_egress_blocked: true,
              allowed_domains: ["api.stripe.com"],
              observed_domains: [],
              blocked_domains: [],
              credential_rules_count: 1,
              budget_rules_count: 0,
              approval_rules_count: 0,
            },
            approvals: [],
            procedure: {
              procedure_id: "proc_0123456789ab",
              procedure_slug: "refund-eba",
              revision: 2,
              invocation_id: "pinv_eba_1",
              phase: "execute",
              manifest_sha256: "sha256:" + "a".repeat(64),
              authority_grant_id: "agrt_0123456789ab",
              authority_source_id: "asrc_0123456789ab",
              authority_source_version: 1,
              authority_facts_commitment: "sha256:" + "c".repeat(64),
              authority_operation_sha256: "sha256:" + "d".repeat(64),
              authority_attempt_epoch: 1,
              authority_dispatch_status: "consumed",
              authority_upstream_status: 200,
              authority_request_sha256: "sha256:" + "e".repeat(64),
            },
          },
        });
      }
      return json({ error: "not_found", message: `${method} ${u.pathname}` }, 404);
    };

    const client = new Ring0Client({ apiUrl: "https://api.test", apiKey: VALID_KEY, fetch: mockFetch });

    const sources = await client.listAuthoritySources();
    assert.equal(sources.length, 1);
    assert.equal(sources[0].id, "asrc_0123456789ab");

    const createdSrc = await client.createAuthoritySource({
      slug: "stripe-refund-events",
      name: "Stripe Refund Events",
      ingest_mode: "standard_webhooks",
      allowed_procedures: [{ procedure_id: "proc_0123456789ab" }],
      event_type_field: "/type",
      allowed_event_types: ["charge.dispute.closed"],
      event_id_pointer: "@header:webhook-id",
      business_operation_id_pointer: "/data/charge_id",
      facts_schema: sampleSource.facts_schema,
    });
    assert.equal(createdSrc.signing_secret, "whsec_generated_once_secret_123456");

    const fetchedSrc = await client.getAuthoritySource("asrc_0123456789ab");
    assert.equal(fetchedSrc.source.slug, "stripe-refund-events");
    assert.equal(fetchedSrc.recent_deliveries.length, 1);

    const updatedSrc = await client.updateAuthoritySource("asrc_0123456789ab", {
      status: "disabled",
      event_type_field: null,
      default_ttl_secs: 7200,
    });
    assert.equal(updatedSrc.version, 2);
    assert.equal(updatedSrc.status, "disabled");
    assert.equal(calls.at(-1)?.body?.event_type_field, null);

    const rotatedSrc = await client.rotateAuthoritySourceSecret("asrc_0123456789ab", {
      grace_period_secs: 1800,
    });
    assert.equal(rotatedSrc.signing_secret, "whsec_rotated_secret_987654");
    assert.equal(calls.at(-1)?.body?.grace_period_secs, 1800);

    const dryRun = await client.testAuthoritySourceExtract("asrc_0123456789ab", {
      payload: { type: "charge.dispute.closed", data: { charge_id: "ch_1234", amount: 5000 } },
      webhook_id: "msg_evt_001",
    });
    assert.equal(dryRun.valid, true);
    assert.equal(dryRun.business_operation_id, "ch_1234");
    assert.equal(dryRun.agent_visible_facts?.max_refund_cents, 5000);

    const minted = await client.mintAuthorityEvent("asrc_0123456789ab", {
      payload: { id: "evt_1", type: "charge.dispute.closed", data: { charge_id: "ch_1234", amount: 5000 } },
    });
    assert.equal(minted.accepted, true);
    assert.equal(minted.deduplicated, false);
    assert.equal(minted.grant?.id, "agrt_0123456789ab");

    const grants = await client.listAuthorityGrants({
      source_id: "asrc_0123456789ab",
      procedure_id: "proc_0123456789ab",
      status: "active",
      limit: 25,
    });
    assert.equal(grants.length, 1);
    assert.equal(
      calls.at(-1)?.url,
      "/api/v1/authority/grants?source_id=asrc_0123456789ab&procedure_id=proc_0123456789ab&status=active&limit=25",
    );

    const fetchedGrant = await client.getAuthorityGrant("agrt_0123456789ab");
    assert.equal(fetchedGrant.grant.id, "agrt_0123456789ab");
    assert.equal(fetchedGrant.transitions?.length, 1);

    const revokedGrant = await client.revokeAuthorityGrant("agrt_0123456789ab", {
      reason: "customer_withdrew_request",
    });
    assert.equal(revokedGrant.grant.status, "revoked");
    assert.equal(revokedGrant.cancelled_invocation_id, "pinv_cancelled_1");

    const reconciledGrant = await client.reconcileAuthorityGrant("agrt_0123456789ab", {
      action: "mark_consumed",
      note: "Verified refund re_999 in Stripe dashboard",
    });
    assert.equal(reconciledGrant.grant.status, "consumed");
    assert.equal(reconciledGrant.grant.reconcile_note, "Verified refund re_999 in Stripe dashboard");

    // Verify authority fields on procedure create, revise, test-input, invoke, and receipts
    const createdProc = await client.createProcedure({
      slug: "refund-eba",
      name: "Refund",
      description: "Authority-bound refund",
      source_go: "package procedure\n",
      input_schema: { type: "object" },
      output_schema: { type: "object" },
      fixtures: [
        {
          name: "with_grant",
          input: { refund_cents: 4500 },
          authority_grant: {
            source_id: "asrc_0123456789ab",
            event_type: "charge.dispute.closed",
            facts: { charge_id: "ch_1234", max_refund_cents: 5000 },
          },
        },
      ],
      authority: sampleAuthorityConfig,
    });
    assert.equal(createdProc.revision.authority?.require_grant, true);

    const revisedProc = await client.createProcedureRevision("proc_0123456789ab", {
      summary: "Tighten authority operation",
      source_go: "package procedure\n// v2\n",
      authority: sampleAuthorityConfig,
    });
    assert.equal(revisedProc.revision.authority?.operation?.method, "POST");

    const simRun = await client.testProcedureInput("proc_0123456789ab", {
      input: { refund_cents: 4500 },
      authority_grant: {
        source_slug: "stripe-refund-events",
        facts: { charge_id: "ch_1234", max_refund_cents: 5000 },
      },
    });
    assert.equal(simRun.passed, true);
    assert.equal(
      (calls.at(-1)?.body?.authority_grant as Record<string, unknown> | undefined)?.source_slug,
      "stripe-refund-events",
    );

    const inv = await client.invokeProcedure("refund-eba", {
      input: { refund_cents: 4500 },
      grantId: "agrt_0123456789ab",
      idempotencyKey: "eba-inv-1",
    });
    assert.equal(calls.at(-1)?.body?.grant_id, "agrt_0123456789ab");
    assert.equal(inv.authority?.grant_id, "agrt_0123456789ab");
    assert.equal(inv.authority?.operation_preview?.exact_path, "/v1/refunds");
    assert.equal(inv.authority?.dispatch_status, "consumed");

    const rcpt = await client.getReceipt("rcpt_eba_1");
    assert.equal(rcpt.receipt.procedure?.authority_grant_id, "agrt_0123456789ab");
    assert.equal(rcpt.receipt.procedure?.authority_facts_commitment, "sha256:" + "c".repeat(64));
    assert.equal(rcpt.receipt.procedure?.authority_upstream_status, 200);

    // Path traversal protection on authority IDs
    await assert.rejects(
      () => client.getAuthoritySource("../secrets"),
      (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
    );
    await assert.rejects(
      () => client.getAuthorityGrant("../other"),
      (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
    );

    const visited = calls.map((c) => `${c.method} ${c.url.split("?")[0]}`);
    for (const expected of [
      "GET /api/v1/authority/sources",
      "POST /api/v1/authority/sources",
      "GET /api/v1/authority/sources/asrc_0123456789ab",
      "PUT /api/v1/authority/sources/asrc_0123456789ab",
      "POST /api/v1/authority/sources/asrc_0123456789ab/rotate-secret",
      "POST /api/v1/authority/sources/asrc_0123456789ab/test-extract",
      "POST /api/v1/authority/sources/asrc_0123456789ab/events",
      "GET /api/v1/authority/grants",
      "GET /api/v1/authority/grants/agrt_0123456789ab",
      "POST /api/v1/authority/grants/agrt_0123456789ab/revoke",
      "POST /api/v1/authority/grants/agrt_0123456789ab/reconcile",
    ]) {
      assert.ok(visited.includes(expected), `expected call ${expected}`);
    }
  });

  it("exposes read-only deletion_protection on Sandbox and has no SDK mutator", async () => {
    const client = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      fetch: async (input, init) => {
        const u = new URL(typeof input === "string" ? input : input.toString());
        if (init?.method === "GET" && u.pathname === "/api/v1/sandboxes/sbx-dp") {
          return new Response(
            JSON.stringify({
              id: "sbx-dp",
              size: "micro",
              region: "us-east",
              state: "running",
              nested_kvm: false,
              generation: 1,
              node_id: "n-1",
              ssh_command: "ring0 ssh sbx-dp",
              preview_base_url: "https://on.ring0.run/s/sbx-dp",
              idle_hibernate_secs: 0,
              hard_ttl_secs: 86400,
              deletion_protection: true,
              last_state_change_unix: 0,
              created_at: "2026-12-19T00:00:00Z",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            error: "deletion_protected",
            message: "sandbox 'sbx-dp' has deletion protection enabled",
          }),
          { status: 409, headers: { "content-type": "application/json" } },
        );
      },
    });
    const sbx = await client.getSandbox("sbx-dp");
    assert.equal(sbx.deletion_protection, true);
    assert.equal("setSandboxDeletionProtection" in client, false);
    assert.equal("setDeletionProtection" in client, false);
    await assert.rejects(
      () => client.destroySandbox("sbx-dp"),
      (err: unknown) => err instanceof Ring0Error && err.status === 409 && err.code === "deletion_protected",
    );
  });


  it("serializes server-side vault secrets attachment specs on createSandbox", async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const client = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      fetch: async (_input, init) => {
        capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            id: "sbx-sec-ts",
            size: "small",
            region: "us-east",
            state: "running",
            nested_kvm: false,
            generation: 1,
            node_id: "n-1",
            ssh_command: "ring0 ssh sbx-sec-ts",
            preview_base_url: "https://on.ring0.run/s/sbx-sec-ts",
            idle_hibernate_secs: 1800,
            hard_ttl_secs: 86400,
            last_state_change_unix: 0,
            created_at: "2026-12-24T00:00:00Z",
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        );
      },
    });
    const sbx = await client.createSandbox({
      name: "secret-attached",
      size: "small",
      secrets: [
        "ANTHROPIC_API_KEY",
        {
          name: "prod_openai",
          env: "OPENAI_API_KEY",
          header: "Authorization",
          domains: ["api.openai.com"],
        },
      ],
    });
    assert.equal(sbx.id, "sbx-sec-ts");
    assert.deepEqual(capturedBody?.secrets, [
      "ANTHROPIC_API_KEY",
      {
        name: "prod_openai",
        env: "OPENAI_API_KEY",
        header: "Authorization",
        domains: ["api.openai.com"],
      },
    ]);
  });

  it("honors Should-Retry: false short-circuit and exercises compute cap, keep-awake, reboot wake, timeline, and docs/ask", async () => {
    let shortCircuitCalls = 0;
    const scClient = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      retryAttempts: 3,
      retryBaseMs: 1,
      fetch: async () => {
        shortCircuitCalls += 1;
        return new Response(
          JSON.stringify({ error: "concurrency_limit_exceeded", message: "plan cap reached" }),
          {
            status: 503,
            headers: {
              "content-type": "application/json",
              "should-retry": "false",
              "retry-after": "0",
            },
          },
        );
      },
    });
    await assert.rejects(
      () => scClient.getSandbox("sbx-1"),
      (err: unknown) =>
        err instanceof Ring0Error && err.status === 503 && err.shouldRetry === false,
    );
    assert.equal(shortCircuitCalls, 1, "Should-Retry: false must short-circuit retries immediately");

    const seen: Array<{ method: string; url: string; body?: Record<string, unknown> }> = [];
    const client = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      fetch: async (input, init) => {
        const u = new URL(typeof input === "string" ? input : input.toString());
        const method = init?.method ?? "GET";
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
        seen.push({ method, url: u.pathname + u.search, body });
        if (method === "POST" && u.pathname === "/api/v1/sandboxes") {
          return new Response(
            JSON.stringify({
              id: "sbx-cap",
              size: "micro",
              region: "us-east",
              state: "running",
              nested_kvm: false,
              generation: 1,
              node_id: "n-1",
              ssh_command: "ring0 ssh sbx-cap",
              preview_base_url: "https://on.ring0.run/s/sbx-cap",
              idle_hibernate_secs: 600,
              hard_ttl_secs: 86400,
              max_compute_cost_usd: 1.5,
              compute_cost_action: "stop",
              last_state_change_unix: 1700000000,
              created_at: "2026-12-24T00:00:00Z",
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        if (u.pathname === "/api/v1/sandboxes/sbx-cap/keep-awake") {
          return new Response(
            JSON.stringify({
              sandbox_id: "sbx-cap",
              active: method !== "DELETE",
              keep_awake_until_unix: method === "DELETE" ? null : 1700003600,
              remaining_secs: method === "DELETE" ? 0 : 3600,
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-cap/wake") {
          return new Response(
            JSON.stringify({
              sandbox: {
                id: "sbx-cap",
                size: "micro",
                region: "us-east",
                state: "running",
                nested_kvm: false,
                generation: 2,
                node_id: "n-1",
                ssh_command: "ring0 ssh sbx-cap",
                preview_base_url: "https://on.ring0.run/s/sbx-cap",
                idle_hibernate_secs: 600,
                hard_ttl_secs: 86400,
                last_state_change_unix: 1700000100,
                created_at: "2026-12-24T00:00:00Z",
              },
              wake_ms: 420,
              generation: 2,
              rebooted: true,
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "GET" && u.pathname === "/api/v1/sandboxes/sbx-cap/timeline") {
          return new Response(
            JSON.stringify({
              sandbox_id: "sbx-cap",
              termination_reason: "compute_spend_cap_exceeded",
              events: [
                {
                  id: "tle-1",
                  sandbox_id: "sbx-cap",
                  event_type: "spend_cap_triggered",
                  state: "stopped",
                  reason: "compute_spend_cap_exceeded",
                  cost_nanodollars: 1500000000,
                  cost_usd: 1.5,
                  billed_running_secs: 300,
                  ts_unix: 1700000300,
                  created_at: "2026-12-24T00:05:00Z",
                },
              ],
              total: 1,
              limit: 20,
              has_more: false,
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "POST" && u.pathname === "/api/v1/docs/ask") {
          return new Response(
            JSON.stringify({
              query: "keep-awake",
              answer: "Use POST /api/v1/sandboxes/{id}/keep-awake",
              results: [
                {
                  title: "Keep Awake",
                  section: "CLI Reference",
                  score: 8.5,
                  snippet: "ring0 keep-awake",
                  canonical_url: "https://ring0.run/docs/cli",
                  markdown_url: "https://ring0.run/docs/cli.md",
                  source: "llms-full.txt",
                },
              ],
              index_sections: 42,
              llms_full_url: "https://ring0.run/llms-full.txt",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
      },
    });

    const created = await client.createSandbox({
      name: "cap-vm",
      max_compute_cost_usd: 1.5,
      compute_cost_action: "stop",
    });
    assert.equal(created.max_compute_cost_usd, 1.5);
    assert.equal(created.compute_cost_action, "stop");

    const leaseSet = await client.setKeepAwake("sbx-cap", 3600);
    assert.equal(leaseSet.active, true);
    const leaseStatus = await client.getKeepAwake("sbx-cap");
    assert.equal(leaseStatus.remaining_secs, 3600);
    const leaseRel = await client.releaseKeepAwake("sbx-cap");
    assert.equal(leaseRel.active, false);

    const woken = await client.wakeSandbox("sbx-cap", { reboot: true });
    assert.equal(woken.rebooted, true);
    const wakeCall = seen.find((c) => c.url === "/api/v1/sandboxes/sbx-cap/wake");
    assert.equal(wakeCall?.body?.reboot, true);

    const tl = await client.getSandboxTimeline("sbx-cap", { since: 1700000000, limit: 20 });
    assert.equal(tl.termination_reason, "compute_spend_cap_exceeded");
    assert.equal(tl.events.length, 1);

    const docs = await client.askDocs("keep-awake", { limit: 3 });
    assert.equal(docs.results[0].markdown_url, "https://ring0.run/docs/cli.md");
  });

  it("does not auto-retry wakeSandbox({ reboot: true }) on 503/504 while normal wakeSandbox retries", async () => {
    // 1. Normal wake retries transient 503 and succeeds on attempt 2.
    let normalAttempts = 0;
    const normalClient = new Ring0Client({
      apiUrl: "https://api.ring0.test",
      apiKey: "r0_test",
      retryAttempts: 3,
      retryBaseMs: 1,
      fetch: async () => {
        normalAttempts += 1;
        if (normalAttempts === 1) {
          return new Response(JSON.stringify({ error: "unavailable", message: "transient" }), {
            status: 503,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            sandbox: { id: "sbx-wake", state: "running" },
            wake_ms: 95,
            generation: 2,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    });
    const woke = await normalClient.wakeSandbox("sbx-wake");
    assert.equal(normalAttempts, 2);
    assert.equal(woke.wake_ms, 95);

    // 2. Reboot wake must NOT retry on 503 or 504 so a sandbox cannot be cold-booted twice.
    for (const status of [503, 504]) {
      let rebootAttempts = 0;
      const rebootClient = new Ring0Client({
        apiUrl: "https://api.ring0.test",
        apiKey: "r0_test",
        retryAttempts: 3,
        retryBaseMs: 1,
        fetch: async () => {
          rebootAttempts += 1;
          return new Response(JSON.stringify({ error: "upstream_error", message: "timeout" }), {
            status,
            headers: { "content-type": "application/json" },
          });
        },
      });
      await assert.rejects(
        () => rebootClient.wakeSandbox("sbx-wake", { reboot: true }),
        (err: unknown) => err instanceof Ring0Error && err.status === status,
      );
      assert.equal(
        rebootAttempts,
        1,
        `wakeSandbox({ reboot: true }) must not retry on HTTP ${status}`,
      );
    }
  });

  it("supports zero-retention ephemeral create, fork, and stop auto-destroy", async () => {
    const seenBodies: Array<{ path: string; body: Record<string, unknown> }> = [];
    const client = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      fetch: async (input, init) => {
        const u = new URL(typeof input === "string" ? input : input.toString());
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        seenBodies.push({ path: u.pathname, body });
        if (init?.method === "POST" && u.pathname === "/api/v1/sandboxes") {
          return new Response(
            JSON.stringify({
              id: "sbx-eph-1",
              name: "scratch",
              size: "small",
              region: "us-east",
              state: "running",
              nested_kvm: false,
              generation: 1,
              node_id: "n-1",
              ssh_command: "ring0 ssh sbx-eph-1",
              preview_base_url: "https://on.ring0.run/s/sbx-eph-1",
              idle_hibernate_secs: 600,
              hard_ttl_secs: 86400,
              ttl_action: "destroy",
              ephemeral: true,
              last_state_change_unix: 0,
              created_at: "2026-12-24T00:00:00Z",
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        if (init?.method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-eph-1/fork") {
          return new Response(
            JSON.stringify({
              id: "sbx-eph-fork",
              size: "small",
              region: "us-east",
              state: "running",
              nested_kvm: false,
              generation: 2,
              node_id: "n-1",
              ssh_command: "ring0 ssh sbx-eph-fork",
              preview_base_url: "https://on.ring0.run/s/sbx-eph-fork",
              idle_hibernate_secs: 600,
              hard_ttl_secs: 86400,
              ttl_action: body.ephemeral ? "destroy" : "stop",
              ephemeral: Boolean(body.ephemeral),
              last_state_change_unix: 0,
              created_at: "2026-12-24T00:00:00Z",
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        if (init?.method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-eph-1/stop") {
          return new Response(
            JSON.stringify({
              sandbox: {
                id: "sbx-eph-1",
                size: "small",
                region: "us-east",
                state: "stopped",
                nested_kvm: false,
                generation: 1,
                node_id: "n-1",
                ssh_command: "ring0 ssh sbx-eph-1",
                preview_base_url: "https://on.ring0.run/s/sbx-eph-1",
                idle_hibernate_secs: 600,
                hard_ttl_secs: 86400,
                ttl_action: "destroy",
                ephemeral: true,
                last_state_change_unix: 0,
                created_at: "2026-12-24T00:00:00Z",
              },
              snapshot_id: "",
              destroyed: true,
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response("not found", { status: 404 });
      },
    });

    const sbx = await client.createSandbox({ name: "scratch", size: "small", ephemeral: true });
    assert.equal(sbx.ephemeral, true);
    assert.equal(seenBodies[0].body.ephemeral, true);

    const ephFork = await client.forkSandbox("sbx-eph-1", { ephemeral: true, mode: "disk_only" });
    assert.equal(ephFork.ephemeral, true);
    assert.equal(seenBodies[1].body.ephemeral, true);

    const promoted = await client.forkSandbox("sbx-eph-1", { ephemeral: false });
    assert.equal(promoted.ephemeral, false);
    assert.equal(seenBodies[2].body.ephemeral, false);

    const stopped = await client.stopSandbox("sbx-eph-1");
    assert.equal(stopped.destroyed, true);
    assert.equal(stopped.sandbox.ephemeral, true);
  });

  it("supports GHA job debugging and per-sandbox / per-job right-sizing advice", async () => {
    const calls: Array<{ method: string; url: string; body?: unknown }> = [];
    const client = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      fetch: async (input, init) => {
        const u = new URL(typeof input === "string" ? input : input.toString());
        const method = init?.method ?? "GET";
        const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
        calls.push({ method, url: `${u.pathname}${u.search}`, body });

        if (method === "POST" && u.pathname === "/api/v1/integrations/github-actions/jobs/ghaj-1/debug") {
          return new Response(
            JSON.stringify({
              sandbox: {
                id: "sbx-dbg-ci",
                name: "ci-debug-1",
                size: "small",
                region: "us-east",
                state: "running",
                nested_kvm: false,
                generation: 1,
                node_id: "ny2-01",
                ssh_command: "ring0 ssh sbx-dbg-ci",
                preview_base_url: "https://on.ring0.run/s/sbx-dbg-ci",
                idle_hibernate_secs: 1800,
                hard_ttl_secs: 7200,
                last_state_change_unix: 1700000000,
                created_at: "2026-12-20T00:00:00Z",
              },
              sandboxes: [],
              job_id: "ghaj-1",
              github_job_id: 901,
              github_run_id: 42,
              repo_full_name: "acme/app",
              head_sha: "abcdef1234567",
              head_branch: "main",
              size: "small",
              ttl_secs: 7200,
              race_count: 1,
              secret_free: true,
              debug_metadata_path: "/root/.ring0-ci-debug.json",
              repro_script_path: "/root/ring0-ci-repro.sh",
              ssh_command: "ring0 ssh sbx-dbg-ci",
              verification: {
                repo_full_name: "acme/app",
                github_job_id: 901,
                github_run_id: 42,
                poll_job_api_path: "/api/v1/integrations/github-actions/jobs/ghaj-1",
              },
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }

        if (
          method === "GET" &&
          (u.pathname === "/api/v1/sandboxes/sbx-1/right-sizing" ||
            u.pathname === "/api/v1/integrations/github-actions/jobs/ghaj-1/right-sizing")
        ) {
          const isJob = u.pathname.includes("/jobs/");
          return new Response(
            JSON.stringify({
              target_kind: isJob ? "gha_job" : "sandbox",
              target_id: isJob ? "ghaj-1" : "sbx-1",
              range: isJob ? null : "24h",
              recommendation: "downsize",
              confidence: "high",
              current_size: "default",
              recommended_size: "small",
              current_spec: { size: "default", vcpus: 4, memory_mib: 8192, disk_gib: 80, hourly_usd: 0.072, monthly_usd: 52.56 },
              recommended_spec: { size: "small", vcpus: 2, memory_mib: 4096, disk_gib: 50, hourly_usd: 0.036, monthly_usd: 26.28 },
              plan_allows_recommended: true,
              min_samples_required: isJob ? 2 : 3,
              telemetry: {
                sample_count: 12,
                sample_duration_secs: 240,
                avg_cpu_pct: 12.5,
                p95_cpu_pct: 18.0,
                peak_cpu_pct: 22.0,
                avg_ram_mib: 1200,
                p95_ram_mib: 1400,
                peak_ram_mib: 1500,
                ram_total_mib: 8192,
                p95_ram_pct: 17.09,
                peak_ram_pct: 18.31,
                oom_kills: 0,
              },
              estimated_hourly_savings_usd: 0.036,
              estimated_monthly_savings_usd: 26.28,
              estimated_hourly_cost_delta_usd: -0.036,
              estimated_monthly_cost_delta_usd: -26.28,
              savings_pct: 50.0,
              vcpu_delta: -2,
              memory_mib_delta: -4096,
              per_job_estimated_savings_usd: isJob ? 0.006 : null,
              reasons: ["Observed CPU and RAM fit comfortably on small."],
              resize_action: isJob
                ? null
                : {
                    method: "PATCH",
                    path: "/api/v1/sandboxes/sbx-1/resize",
                    target_size: "small",
                    cli_command: "ring0 resize sbx-1 --size small",
                  },
              gha_label_hint: isJob ? "runs-on: [self-hosted, ring0, ring0-small]" : null,
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }

        return new Response("not found", { status: 404 });
      },
    });

    const dbg = await client.debugGhaJob("ghaj-1", {
      name: "ci-debug-1",
      size: "small",
      ttl_secs: 7200,
      include_snapshot: true,
    });
    assert.equal(dbg.sandbox.id, "sbx-dbg-ci");
    assert.equal(dbg.secret_free, true);
    assert.equal(dbg.debug_metadata_path, "/root/.ring0-ci-debug.json");
    assert.equal(dbg.verification.github_run_id, 42);

    const sbxRs = await client.getSandboxRightSizing("sbx-1", { range: "24h" });
    assert.equal(sbxRs.recommendation, "downsize");
    assert.equal(sbxRs.recommended_size, "small");
    assert.equal(sbxRs.estimated_monthly_savings_usd, 26.28);
    assert.equal(sbxRs.resize_action?.path, "/api/v1/sandboxes/sbx-1/resize");

    const jobRs = await client.getGhaJobRightSizing("ghaj-1");
    assert.equal(jobRs.target_kind, "gha_job");
    assert.equal(jobRs.recommended_size, "small");
    assert.equal(jobRs.gha_label_hint, "runs-on: [self-hosted, ring0, ring0-small]");

    assert.equal(calls[0].method, "POST");
    assert.equal(calls[0].url, "/api/v1/integrations/github-actions/jobs/ghaj-1/debug");
    assert.equal(calls[1].url, "/api/v1/sandboxes/sbx-1/right-sizing?range=24h");
    assert.equal(calls[2].url, "/api/v1/integrations/github-actions/jobs/ghaj-1/right-sizing");
  });


  it("supports ordered l7_rules, inject_in_json_body, lifecycle grace seconds, run callbacks, and waitRun", async () => {
    const calls: Array<{ method: string; url: string; body?: Record<string, unknown> }> = [];
    const client = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      fetch: async (input, init) => {
        const u = new URL(typeof input === "string" ? input : input.toString());
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ method: init?.method ?? "GET", url: `${u.pathname}${u.search}`, body });
        if (init?.method === "POST" && u.pathname === "/api/v1/sandboxes") {
          return new Response(
            JSON.stringify({
              id: "sbx-l7",
              size: "micro",
              region: "us-east",
              state: "running",
              nested_kvm: false,
              generation: 1,
              node_id: "n-1",
              ssh_command: "ring0 ssh sbx-l7",
              preview_base_url: "https://on.ring0.run/s/sbx-l7",
              idle_hibernate_secs: 0,
              hard_ttl_secs: 86400,
              pre_hibernate_grace_secs: body?.pre_hibernate_grace_secs ?? 0,
              pre_delete_grace_secs: body?.pre_delete_grace_secs ?? 0,
              network_policy: body?.network_policy ?? null,
              last_state_change_unix: 0,
              created_at: "2026-12-24T00:00:00Z",
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        if (init?.method === "PATCH" && u.pathname === "/api/v1/sandboxes/sbx-l7") {
          return new Response(
            JSON.stringify({
              id: "sbx-l7",
              size: "micro",
              region: "us-east",
              state: "running",
              nested_kvm: false,
              generation: 1,
              node_id: "n-1",
              ssh_command: "ring0 ssh sbx-l7",
              preview_base_url: "https://on.ring0.run/s/sbx-l7",
              idle_hibernate_secs: 0,
              hard_ttl_secs: 86400,
              pre_hibernate_grace_secs: body?.pre_hibernate_grace_secs ?? 20,
              pre_delete_grace_secs: body?.pre_delete_grace_secs ?? 10,
              last_state_change_unix: 0,
              created_at: "2026-12-24T00:00:00Z",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (init?.method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-l7/runs") {
          return new Response(
            JSON.stringify({
              run_id: "run-l7-1",
              sandbox_id: "sbx-l7",
              cmd: body?.cmd ?? "",
              cwd: "/workspace",
              state: "running",
              exit_code: null,
              started_at_unix: 1700000000,
              finished_at_unix: null,
              duration_ms: 0,
              total_bytes: 0,
              retained_from_offset: 0,
              truncated: false,
              error: null,
              output_retention_bytes: 16777216,
              output_retention_secs: 86400,
              callback_url: body?.callback_url ?? null,
            }),
            { status: 202, headers: { "content-type": "application/json" } },
          );
        }
        if (init?.method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-l7/runs/run-l7-1/wait") {
          return new Response(
            JSON.stringify({
              run_id: "run-l7-1",
              sandbox_id: "sbx-l7",
              cmd: "echo hi",
              cwd: "/workspace",
              state: "exited",
              exit_code: 0,
              started_at_unix: 1700000000,
              finished_at_unix: 1700000002,
              duration_ms: 2000,
              total_bytes: 3,
              retained_from_offset: 0,
              truncated: false,
              error: null,
              output_retention_bytes: 16777216,
              output_retention_secs: 86400,
              callback_url: "https://hooks.example.com/run",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        throw new Error(`unexpected call: ${init?.method} ${u.pathname}`);
      },
    });

    const sbx = await client.createSandbox({
      name: "l7-test",
      pre_hibernate_grace_secs: 20,
      pre_delete_grace_secs: 10,
      network_policy: {
        outbound: "allow",
        allow_domains: ["api.example.com"],
        credentials: [
          {
            domain: "api.example.com",
            header_name: "Authorization",
            placeholder: "RING0_BODY_KEY",
            secret_ref: "vault:api_key",
            inject_in_json_body: true,
          },
        ],
        l7_rules: [
          {
            id: "deny-admin",
            action: "deny",
            domain: "api.example.com",
            methods: ["GET"],
            negate_methods: true,
            path_prefix: "/admin",
            deny_status: 403,
            deny_reason: "admin writes blocked",
          },
        ],
      },
    });
    assert.equal(sbx.pre_hibernate_grace_secs, 20);
    assert.equal(sbx.pre_delete_grace_secs, 10);
    assert.equal(sbx.network_policy?.l7_rules?.[0]?.id, "deny-admin");
    assert.equal(sbx.network_policy?.credentials?.[0]?.inject_in_json_body, true);

    const patched = await client.updateSandbox("sbx-l7", {
      pre_hibernate_grace_secs: 45,
      pre_delete_grace_secs: 15,
    });
    assert.equal(patched.pre_hibernate_grace_secs, 45);
    assert.equal(patched.pre_delete_grace_secs, 15);

    const run = await client.startRun("sbx-l7", {
      cmd: "echo hi",
      callback_url: "https://hooks.example.com/run",
      callback_secret: "vault:hook_secret",
    });
    assert.equal(run.callback_url, "https://hooks.example.com/run");

    const done = await client.waitRun("sbx-l7", "run-l7-1", { timeout_secs: 15 });
    assert.equal(done.state, "exited");
    assert.equal(done.exit_code, 0);
    assert.ok(
      calls.some(
        (c) =>
          c.method === "POST" &&
          c.url === "/api/v1/sandboxes/sbx-l7/runs/run-l7-1/wait?timeout_secs=15",
      ),
    );
  });


  it("supports atomic named sandboxes, OTel exporter CRUD, and W3C traceparent + tracer span hooks", async () => {
    // 1. W3C traceparent helper validation
    const generated = generateTraceparent();
    assert.equal(isValidTraceparent(generated.traceparent), true);
    const parsed = parseTraceparent(generated.traceparent);
    assert.ok(parsed);
    assert.equal(parsed.version, "00");
    assert.equal(parsed.traceId.length, 32);
    assert.equal(parsed.spanId.length, 16);
    assert.equal(parsed.traceFlags, "01");
    assert.equal(formatTraceparent(parsed.traceId, parsed.spanId, true), generated.traceparent);
    assert.equal(isValidTraceparent("00-00000000000000000000000000000000-0123456789abcdef-01"), false);
    assert.equal(isValidTraceparent("00-0123456789abcdef0123456789abcdef-0000000000000000-01"), false);
    assert.equal(isValidTraceparent("invalid"), false);

    // 2. Callback tracer hook + traceparent propagation + named sandboxes + OTel CRUD
    const recorded: Array<{ method: string; path: string; traceparent: string | null; body: any }> = [];
    const spans: Ring0SpanRecord[] = [];
    const parentTrace = "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01";

    const client = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      otelEnabled: true,
      traceparent: parentTrace,
      tracer: (span) => {
        spans.push(span);
      },
      fetch: async (input, init) => {
        const u = new URL(typeof input === "string" ? input : input.toString());
        const headers = new Headers(init?.headers);
        const bodyText = typeof init?.body === "string" ? init.body : "";
        const body = bodyText ? JSON.parse(bodyText) : undefined;
        recorded.push({
          method: init?.method ?? "GET",
          path: u.pathname,
          traceparent: headers.get("traceparent"),
          body,
        });

        const baseSbx = {
          id: "sbx-named-1",
          name: "pr-42-agent",
          external_id: "pr-42-agent",
          size: "small",
          region: "us-east",
          state: "running",
          nested_kvm: false,
          generation: 1,
          node_id: "ny2-01",
          ssh_command: "ring0 ssh sbx-named-1",
          preview_base_url: "https://on.ring0.run/s/sbx-named-1",
          idle_hibernate_secs: 600,
          hard_ttl_secs: 3600,
          ttl_warning_secs: 300,
          last_state_change_unix: 1700000000,
          created_at: "2026-12-24T00:00:00Z",
        };

        if (init?.method === "PUT" && u.pathname === "/api/v1/sandboxes/named/pr-42-agent") {
          return new Response(
            JSON.stringify({ sandbox: baseSbx, created: true, woken: false, wake_ms: null }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        if (init?.method === "GET" && u.pathname === "/api/v1/sandboxes/named/pr-42-agent") {
          return new Response(JSON.stringify(baseSbx), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        if (init?.method === "POST" && u.pathname === "/api/v1/sandboxes") {
          return new Response(JSON.stringify(baseSbx), {
            status: 201,
            headers: { "content-type": "application/json" },
          });
        }
        if (init?.method === "PATCH" && u.pathname === "/api/v1/sandboxes/sbx-named-1") {
          return new Response(JSON.stringify({ ...baseSbx, ttl_warning_secs: 180 }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        if (init?.method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-named-1/commands") {
          return new Response(
            JSON.stringify({ exit_code: 0, stdout: "ok\n", stderr: "", duration_ms: 5, truncated: false }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (u.pathname === "/api/v1/observability/otel" && (init?.method === "GET" || init?.method === "PUT")) {
          return new Response(
            JSON.stringify({
              configured: true,
              enabled: true,
              endpoint_url: "https://otlp.example.com/v1/traces",
              header_keys: ["x-api-key"],
              headers_preview: { "x-api-key": "••••" },
              auth_secret_ref: "OTEL_TOKEN",
              include_events: ["sandbox.lifecycle", "exec"],
              available_events: ["sandbox.lifecycle", "exec", "dlp.block"],
              plan_eligible: true,
              exported_count: 1,
              dropped_count: 0,
              updated_at: "2026-12-24T00:00:00Z",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (init?.method === "POST" && u.pathname === "/api/v1/observability/otel/test") {
          return new Response(
            JSON.stringify({
              delivered: true,
              http_status: 200,
              latency_ms: 15,
              endpoint_url: "https://otlp.example.com/v1/traces",
              trace_id: "4bf92f3577b34da6a3ce929d0e0e4736",
              span_id: "1122334455667788",
              error: null,
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (init?.method === "DELETE" && u.pathname === "/api/v1/observability/otel") {
          return new Response(JSON.stringify({ deleted: true }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(JSON.stringify({ error: "not_found", message: "unhandled" }), {
          status: 404,
          headers: { "content-type": "application/json" },
        });
      },
    });

    const named = await client.getOrCreateSandbox("pr-42-agent", {
      size: "small",
      auto_wake: true,
      ttl_warning_secs: 300,
    });
    assert.equal(named.created, true);
    assert.equal(named.sandbox.id, "sbx-named-1");
    assert.equal(named.sandbox.external_id, "pr-42-agent");

    const lookedUp = await client.getNamedSandbox("pr-42-agent");
    assert.equal(lookedUp.id, "sbx-named-1");

    await client.createSandbox({
      external_id: "pr-42-agent",
      on_conflict: "wake_or_return",
      ttl_warning_secs: 300,
    });
    assert.equal(recorded.at(-1)?.body?.external_id, "pr-42-agent");
    assert.equal(recorded.at(-1)?.body?.on_conflict, "wake_or_return");
    assert.equal(recorded.at(-1)?.body?.ttl_warning_secs, 300);

    const updated = await client.updateSandbox("sbx-named-1", { ttl_warning_secs: 180 });
    assert.equal(updated.ttl_warning_secs, 180);

    await client.exec("sbx-named-1", { cmd: "echo hi" });

    const otelCfg = await client.setOtelConfig({
      enabled: true,
      endpoint_url: "https://otlp.example.com/v1/traces",
      headers: { "x-api-key": "secret" },
      auth_secret_ref: "OTEL_TOKEN",
      include_events: ["sandbox.lifecycle", "exec"],
    });
    assert.equal(otelCfg.configured, true);
    assert.equal((await client.getOtelConfig()).enabled, true);
    assert.equal((await client.testOtelConfig()).delivered, true);
    assert.equal((await client.deleteOtelConfig()).deleted, true);

    // Every request carried a valid child traceparent inheriting the parent trace ID
    for (const rec of recorded) {
      assert.ok(rec.traceparent && isValidTraceparent(rec.traceparent), `missing traceparent on ${rec.method} ${rec.path}`);
      assert.equal(parseTraceparent(rec.traceparent)?.traceId, "4bf92f3577b34da6a3ce929d0e0e4736");
    }

    // Spans captured ring0.sandbox_id both from response body and request URL
    const putNamedSpan = spans.find((s) => s.name === "ring0.PUT /sandboxes/named/pr-42-agent");
    assert.equal(putNamedSpan?.attributes["ring0.sandbox_id"], "sbx-named-1");
    assert.equal(putNamedSpan?.parentSpanId, "00f067aa0ba902b7");
    const execSpan = spans.find((s) => s.name === "ring0.POST /sandboxes/sbx-named-1/commands");
    assert.equal(execSpan?.attributes["ring0.sandbox_id"], "sbx-named-1");

    // Duck-typed OpenTelemetry Tracer ({ startSpan }) works without OTel runtime dependency
    const otelSpans: Array<{ name: string; attrs: Record<string, unknown>; ended: boolean }> = [];
    const duckClient = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      tracer: {
        startSpan(name, options) {
          const entry = { name, attrs: { ...(options?.attributes ?? {}) }, ended: false };
          otelSpans.push(entry);
          return {
            setAttribute(k, v) {
              entry.attrs[k] = v;
            },
            end() {
              entry.ended = true;
            },
          };
        },
      },
      fetch: async () =>
        new Response(JSON.stringify({ exit_code: 0, stdout: "ok", stderr: "", duration_ms: 1, truncated: false }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    });
    await duckClient.exec("sbx-otel-duck", { cmd: "true" });
    assert.equal(otelSpans.length, 1);
    assert.equal(otelSpans[0].ended, true);
    assert.equal(otelSpans[0].attrs["ring0.sandbox_id"], "sbx-otel-duck");

    // Path traversal protection on named sandbox slugs
    await assert.rejects(
      () => client.getOrCreateSandbox("../evil"),
      (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
    );
    await assert.rejects(
      () => client.getNamedSandbox("../evil"),
      (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
    );
  });


  it("supports sandbox labels on create, patch, fork, list and post-delete cost attribution APIs", async () => {
    const calls: Array<{ method: string; url: string; body?: Record<string, unknown> }> = [];
    const client = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      fetch: async (input, init) => {
        const u = new URL(typeof input === "string" ? input : input.toString());
        const method = init?.method ?? "GET";
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
        calls.push({ method, url: u.toString(), body });
        if (method === "POST" && u.pathname === "/api/v1/sandboxes") {
          return new Response(
            JSON.stringify({
              id: "sbx-lbl-1",
              size: "default",
              region: "us-east",
              state: "running",
              nested_kvm: false,
              generation: 1,
              node_id: "n-1",
              ssh_command: "ring0 ssh sbx-lbl-1",
              preview_base_url: "https://on.ring0.run/s/sbx-lbl-1",
              idle_hibernate_secs: 1800,
              hard_ttl_secs: 86400,
              labels: body?.labels ?? {},
              last_state_change_unix: 0,
              created_at: "2026-12-24T00:00:00Z",
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "PATCH" && u.pathname === "/api/v1/sandboxes/sbx-lbl-1") {
          return new Response(
            JSON.stringify({
              id: "sbx-lbl-1",
              size: "default",
              region: "us-east",
              state: "running",
              nested_kvm: false,
              generation: 1,
              node_id: "n-1",
              ssh_command: "ring0 ssh sbx-lbl-1",
              preview_base_url: "https://on.ring0.run/s/sbx-lbl-1",
              idle_hibernate_secs: 1800,
              hard_ttl_secs: 86400,
              labels: body?.labels ?? {},
              last_state_change_unix: 0,
              created_at: "2026-12-24T00:00:00Z",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-lbl-1/fork") {
          return new Response(
            JSON.stringify({
              id: "sbx-lbl-2",
              size: "default",
              region: "us-east",
              state: "running",
              nested_kvm: false,
              generation: 2,
              node_id: "n-1",
              ssh_command: "ring0 ssh sbx-lbl-2",
              preview_base_url: "https://on.ring0.run/s/sbx-lbl-2",
              idle_hibernate_secs: 1800,
              hard_ttl_secs: 86400,
              labels: { team: "ml", env: "staging" },
              last_state_change_unix: 0,
              created_at: "2026-12-24T00:01:00Z",
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "GET" && u.pathname === "/api/v1/sandboxes") {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        if (method === "GET" && u.pathname === "/api/v1/billing/usage") {
          return new Response(
            JSON.stringify({
              org_id: "org_default",
              from: "2026-11-24T00:00:00Z",
              to: "2026-12-24T00:00:00Z",
              from_unix: 1795400000,
              to_unix: 1798000000,
              group_by: u.searchParams.get("group_by") ?? "sandbox",
              retention_days: 90,
              sandbox_count: 2,
              active_sandbox_count: 1,
              deleted_sandbox_count: 1,
              total_running_secs: 1800,
              total_compute_cost_nanodollars: 36000000,
              total_compute_cost_usd: 0.036,
              total_llm_spend_microdollars: 1500000,
              total_llm_cost_usd: 1.5,
              total_cost_usd: 1.536,
              total_llm_input_tokens: 10000,
              total_llm_output_tokens: 4000,
              total_llm_cache_read_tokens: 2000,
              groups: [
                {
                  key: "ml",
                  sandbox_count: 2,
                  active_sandbox_count: 1,
                  deleted_sandbox_count: 1,
                  running_secs: 1800,
                  compute_cost_nanodollars: 36000000,
                  compute_cost_usd: 0.036,
                  llm_spend_microdollars: 1500000,
                  llm_cost_usd: 1.5,
                  total_cost_usd: 1.536,
                  llm_input_tokens: 10000,
                  llm_output_tokens: 4000,
                  llm_cache_read_tokens: 2000,
                },
              ],
              top_spenders: [],
              available_label_keys: ["env", "team"],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "GET" && u.pathname === "/api/v1/billing/usage/sandboxes/sbx-lbl-1") {
          return new Response(
            JSON.stringify({
              sandbox_id: "sbx-lbl-1",
              org_id: "org_default",
              sandbox_name: "eval-1",
              size: "default",
              region: "us-east",
              state: "destroyed",
              deleted: true,
              labels: { team: "ml", env: "prod" },
              created_at: "2026-12-24T00:00:00Z",
              destroyed_at: "2026-12-24T00:15:00Z",
              updated_at: "2026-12-24T00:15:00Z",
              running_secs: 900,
              compute_cost_nanodollars: 18000000,
              compute_cost_usd: 0.018,
              llm_spend_microdollars: 1500000,
              llm_cost_usd: 1.5,
              total_cost_usd: 1.518,
              llm_input_tokens: 10000,
              llm_output_tokens: 4000,
              llm_cache_read_tokens: 2000,
              llm_requests: 12,
              llm_spend_by_model_usd: { "claude-sonnet-4-5": 1.5 },
              retention_days: 90,
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
      },
    });

    const created = await client.createSandbox({ labels: { team: "ml", env: "dev" } });
    assert.deepEqual(created.labels, { team: "ml", env: "dev" });

    const patched = await client.updateSandbox("sbx-lbl-1", { labels: { team: "ml", env: "prod" } });
    assert.deepEqual(patched.labels, { team: "ml", env: "prod" });

    const forked = await client.forkSandbox("sbx-lbl-1", { labels: { env: "staging" } });
    assert.deepEqual(forked.labels, { team: "ml", env: "staging" });

    await client.listSandboxes({ label: ["team:ml", "env:prod"], label_key: "team" });
    const listUrl = new URL(calls[3].url);
    assert.deepEqual(listUrl.searchParams.getAll("label"), ["team:ml", "env:prod"]);
    assert.equal(listUrl.searchParams.get("label_key"), "team");

    const usage = await client.getBillingUsage({
      from: "2026-11-24T00:00:00Z",
      to: "2026-12-24T00:00:00Z",
      group_by: "label:team",
      label: "team:ml",
      limit: 25,
    });
    assert.equal(usage.group_by, "label:team");
    assert.equal(usage.deleted_sandbox_count, 1);
    assert.equal(usage.total_cost_usd, 1.536);

    const detail = await client.getSandboxUsage("sbx-lbl-1");
    assert.equal(detail.deleted, true);
    assert.equal(detail.llm_cost_usd, 1.5);
    assert.deepEqual(detail.labels, { team: "ml", env: "prod" });
  });

  it("supports sandbox-pinned API keys, self-introspection, monotonic attenuation, and cascading revoke", async () => {
    const calls: Array<{ method: string; url: string; body?: Record<string, unknown> }> = [];
    const client = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      fetch: async (input, init) => {
        const u = new URL(typeof input === "string" ? input : input.toString());
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
        calls.push({ method: init?.method ?? "GET", url: `${u.pathname}${u.search}`, body });
        if (init?.method === "POST" && u.pathname === "/api/v1/api-keys") {
          return new Response(
            JSON.stringify({
              id: "key-parent",
              org_id: "org-1",
              name: "session-parent",
              key: "ring0_test_parent_dummy",
              key_prefix: "ring0_test_parent",
              plan: "pro",
              scopes: ["sandboxes:read", "sandboxes:operate"],
              sandbox_ids: ["sbx-a", "sbx-b"],
              attenuation_depth: 0,
              created_at: "2026-12-24T00:00:00Z",
              expires_at: "2026-12-31T00:00:00Z",
              expires_at_unix: 1798675200,
              auto_scope_mode: "static",
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        if (init?.method === "GET" && u.pathname === "/api/v1/api-keys/self") {
          return new Response(
            JSON.stringify({
              id: "key-parent",
              org_id: "org-1",
              name: "session-parent",
              key_prefix: "ring0_test_parent",
              scopes: ["sandboxes:read", "sandboxes:operate"],
              sandbox_ids: ["sbx-a", "sbx-b"],
              active: true,
              created_at: "2026-12-24T00:00:00Z",
              expires_at: "2026-12-31T00:00:00Z",
              expires_at_unix: 1798675200,
              parent_key_id: null,
              attenuation_depth: 0,
              auto_scope_status: "static",
              auto_scope_mode: "static",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (init?.method === "POST" && u.pathname === "/api/v1/api-keys/attenuate") {
          return new Response(
            JSON.stringify({
              id: "key-child",
              org_id: "org-1",
              name: "ide-child",
              key: "ring0_test_child_dummy",
              key_prefix: "ring0_test_child",
              plan: "pro",
              scopes: ["sandboxes:read"],
              sandbox_ids: ["sbx-a"],
              parent_key_id: "key-parent",
              attenuation_depth: 1,
              created_at: "2026-12-24T00:00:00Z",
              expires_at: "2026-12-24T00:15:00Z",
              expires_at_unix: 1798071300,
              auto_scope_mode: "static",
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        if (init?.method === "DELETE" && u.pathname === "/api/v1/api-keys/key-parent") {
          return new Response(null, { status: 204 });
        }
        return new Response(JSON.stringify({ error: "not_found", message: "unexpected" }), {
          status: 404,
          headers: { "content-type": "application/json" },
        });
      },
    });

    const created = await client.createApiKey({
      name: "session-parent",
      scopes: ["sandboxes:read", "sandboxes:operate"],
      sandboxIds: ["sbx-a", "sbx-b"],
      expires_in_days: 7,
    });
    assert.deepEqual(created.sandbox_ids, ["sbx-a", "sbx-b"]);
    assert.deepEqual(calls[0].body?.sandbox_ids, ["sbx-a", "sbx-b"]);

    const selfKey = await client.getSelfApiKey();
    assert.equal(selfKey.id, "key-parent");
    assert.equal(selfKey.auto_scope_status, "static");
    assert.deepEqual(selfKey.sandbox_ids, ["sbx-a", "sbx-b"]);

    const child = await client.attenuateApiKey({
      name: "ide-child",
      scopes: ["sandboxes:read"],
      sandboxIds: ["sbx-a"],
      expiresInSecs: 900,
    });
    assert.equal(child.parent_key_id, "key-parent");
    assert.equal(child.attenuation_depth, 1);
    assert.deepEqual(child.sandbox_ids, ["sbx-a"]);
    assert.deepEqual(calls[2].body, {
      name: "ide-child",
      scopes: ["sandboxes:read"],
      sandbox_ids: ["sbx-a"],
      expires_in_secs: 900,
    });

    await client.revokeApiKey("key-parent", { cascade: false });
    assert.equal(calls[3].url, "/api/v1/api-keys/key-parent?cascade=false");
  });

  it("supports BYO upstream egress proxy probe and OIDC workload identity / Cloud WIF", async () => {
    const calls: Array<{ method: string; path: string; body?: unknown; auth?: string | null }> = [];
    const client = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      fetch: async (input, init) => {
        const u = new URL(typeof input === "string" ? input : input.toString());
        const method = init?.method ?? "GET";
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        const headers = new Headers(init?.headers);
        calls.push({ method, path: u.pathname, body, auth: headers.get("authorization") });

        if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-1/network-policy/test-upstream") {
          return new Response(
            JSON.stringify({
              ok: true,
              scheme: "socks5s",
              host: "egress.corp.example",
              port: 1080,
              resolved_ip: "203.0.113.10",
              latency_ms: 14,
              tls_verified: true,
              auth_tested: true,
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "POST" && u.pathname === "/api/v1/sandboxes/sbx-1/oidc-token") {
          return new Response(
            JSON.stringify({
              token: "eyJ.mock.es256",
              issuer: "https://api.ring0.run",
              subject: "org:org-1:sandbox:agent-1",
              audience: "sts.amazonaws.com",
              kid: "es256-01",
              alg: "ES256",
              execution_id: "exec-1",
              expires_at_unix: 1900000000,
              jwks_uri: "https://api.ring0.run/.well-known/jwks.json",
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "GET" && u.pathname === "/api/v1/.well-known/jwks.json") {
          return new Response(
            JSON.stringify({
              keys: [{ kty: "EC", use: "sig", alg: "ES256", kid: "es256-01", crv: "P-256", x: "x", y: "y" }],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "GET" && u.pathname === "/api/v1/auth/oidc-trust-bindings") {
          return new Response(JSON.stringify([]), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        if (method === "POST" && u.pathname === "/api/v1/auth/oidc-trust-bindings") {
          return new Response(
            JSON.stringify({
              id: "oidc_01",
              org_id: "org-1",
              name: "gha-deploy",
              issuer: "https://token.actions.githubusercontent.com",
              audience: "https://api.ring0.run",
              subject_pattern: "repo:acme/*:ref:refs/heads/main",
              claim_match: { repository_owner: "acme" },
              granted_scopes: ["sandboxes:read", "sandboxes:exec"],
              max_ttl_secs: 900,
              enabled: true,
              created_at_unix: 1700000000,
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "DELETE" && u.pathname === "/api/v1/auth/oidc-trust-bindings/oidc_01") {
          return new Response(null, { status: 204 });
        }
        if (method === "POST" && u.pathname === "/api/v1/auth/oidc/exchange") {
          return new Response(
            JSON.stringify({
              access_token: "r0_wif_shortlived",
              token_type: "Bearer",
              expires_in: 600,
              expires_at_unix: 1900000600,
              org_id: "org-1",
              binding_id: "oidc_01",
              binding_name: "gha-deploy",
              issuer: "https://token.actions.githubusercontent.com",
              subject: "repo:acme/app:ref:refs/heads/main",
              scopes: ["sandboxes:read", "sandboxes:exec"],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response("not found", { status: 404 });
      },
    });

    const probe = await client.testUpstreamProxy("sbx-1", {
      upstream_proxy: {
        url: "socks5s://egress.corp.example:1080",
        username: "corp-agent",
        auth_secret_ref: "secret:CORP_PROXY_PASS",
        bypass_domains: ["internal.corp"],
        attach_sandbox_id_header: true,
      },
      timeout_secs: 5,
    });
    assert.equal(probe.ok, true);
    assert.equal(probe.scheme, "socks5s");

    const minted = await client.mintSandboxOidcToken("sbx-1", {
      audience: "sts.amazonaws.com",
      ttl_secs: 300,
    });
    assert.equal(minted.alg, "ES256");
    assert.equal(minted.subject, "org:org-1:sandbox:agent-1");

    const jwks = await client.getOidcJwks();
    assert.equal(jwks.keys.length, 1);

    const listed = await client.listOidcTrustBindings();
    assert.deepEqual(listed, []);

    const binding = await client.createOidcTrustBinding({
      name: "gha-deploy",
      issuer: "https://token.actions.githubusercontent.com",
      audience: "https://api.ring0.run",
      subject_pattern: "repo:acme/*:ref:refs/heads/main",
      claim_match: { repository_owner: "acme" },
      granted_scopes: ["sandboxes:read", "sandboxes:exec"],
      max_ttl_secs: 900,
    });
    assert.equal(binding.id, "oidc_01");

    const exchanged = await client.exchangeOidcToken({
      binding_id: "oidc_01",
      token: "eyJ.upstream.jwt",
      ttl_secs: 600,
    });
    assert.equal(exchanged.access_token, "r0_wif_shortlived");
    await client.deleteOidcTrustBinding("oidc_01");

    const jwksCall = calls.find((c) => c.path === "/api/v1/.well-known/jwks.json");
    assert.equal(jwksCall?.auth, null, "JWKS endpoint must not send Authorization header");
    const exchCall = calls.find((c) => c.path === "/api/v1/auth/oidc/exchange");
    assert.equal(exchCall?.auth, null, "OIDC exchange endpoint must not send Authorization header");
  });

  it("manages per-port preview authentication policies via listPreviewPorts, setPreviewPorts, and deletePreviewPort", async () => {
    const calls: Array<{ method: string; path: string; body?: unknown }> = [];
    const client = new Ring0Client({
      apiKey: "r0_test",
      apiUrl: "https://api.ring0.test",
      fetch: async (input, init) => {
        const u = new URL(typeof input === "string" ? input : input.toString());
        const method = init?.method ?? "GET";
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ method, path: u.pathname, body });

        if (method === "GET" && u.pathname === "/api/v1/sandboxes/sbx-pp/preview-ports") {
          return new Response(
            JSON.stringify({
              sandbox_id: "sbx-pp",
              preview_ports: [
                {
                  port: 3000,
                  auth_mode: "password",
                  has_password: true,
                  has_key: false,
                  preview_url: "https://sbx-pp-3000.on.ring0.run",
                  updated_at_unix: 1750000000,
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "PUT" && u.pathname === "/api/v1/sandboxes/sbx-pp/preview-ports") {
          return new Response(
            JSON.stringify({
              sandbox_id: "sbx-pp",
              preview_ports: [
                {
                  port: 3000,
                  auth_mode: "key",
                  has_password: false,
                  has_key: true,
                  key_prefix: "r0pk_deadbeef...",
                  preview_url: "https://sbx-pp-3000.on.ring0.run",
                  updated_at_unix: 1750000001,
                },
                {
                  port: 8372,
                  auth_mode: "public_webhook",
                  has_password: false,
                  has_key: false,
                  webhook_secret_ref: "STRIPE_WEBHOOK_SECRET",
                  webhook_signature_header: "X-Hub-Signature-256",
                  webhook_signature_prefix: "sha256=",
                  preview_url: "https://sbx-pp-8372.on.ring0.run",
                  updated_at_unix: 1750000001,
                },
              ],
              created_keys: [
                {
                  port: 3000,
                  key: "r0pk_deadbeef0123456789abcdef01234567",
                  key_prefix: "r0pk_deadbeef...",
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (method === "DELETE" && u.pathname === "/api/v1/sandboxes/sbx-pp/preview-ports/3000") {
          return new Response(
            JSON.stringify({
              sandbox_id: "sbx-pp",
              deleted_port: 3000,
              preview_ports: [],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
      },
    });

    const listed = await client.listPreviewPorts("sbx-pp");
    assert.equal(listed.sandbox_id, "sbx-pp");
    assert.equal(listed.preview_ports.length, 1);
    assert.equal(listed.preview_ports[0].auth_mode, "password");

    const updated = await client.setPreviewPorts("sbx-pp", [
      { port: 3000, auth_mode: "key" },
      {
        port: 8372,
        auth_mode: "public_webhook",
        webhook_secret_ref: "STRIPE_WEBHOOK_SECRET",
        webhook_signature_header: "X-Hub-Signature-256",
        webhook_signature_prefix: "sha256=",
      },
    ]);
    assert.equal(updated.preview_ports.length, 2);
    assert.equal(updated.created_keys.length, 1);
    assert.ok(updated.created_keys[0].key.startsWith("r0pk_"));

    const removed = await client.deletePreviewPort("sbx-pp", 3000);
    assert.equal(removed.deleted_port, 3000);
    assert.deepEqual(removed.preview_ports, []);
    assert.deepEqual(
      calls.map((c) => `${c.method} ${c.path}`),
      [
        "GET /api/v1/sandboxes/sbx-pp/preview-ports",
        "PUT /api/v1/sandboxes/sbx-pp/preview-ports",
        "DELETE /api/v1/sandboxes/sbx-pp/preview-ports/3000",
      ],
    );
  });

  it("enforces HTTPS transport for non-loopback API URLs and refuses HTTP redirects", async () => {
    // 1. Non-loopback plaintext HTTP with API key is rejected
    assert.throws(
      () => new Ring0Client({ apiUrl: "http://api.ring0.run", apiKey: "r0_live_secret" }),
      (err: unknown) => err instanceof Ring0Error && err.code === "insecure_api_url",
    );
    assert.throws(
      () => new Ring0Client({ apiUrl: "http://127.evil.com", apiKey: "r0_live_secret" }),
      (err: unknown) => err instanceof Ring0Error && err.code === "insecure_api_url",
    );

    // 2. Loopback HTTP hosts remain allowed seamlessly
    for (const loopbackUrl of [
      "http://127.0.0.1:8080",
      "http://localhost:8080",
      "http://[::1]:8080",
    ]) {
      const c = new Ring0Client({ apiUrl: loopbackUrl, apiKey: "r0_local_test" });
      assert.equal(c.apiUrl, loopbackUrl);
    }

    // 3. Explicit allowInsecureHttp opt-in or empty API key is allowed
    const optedIn = new Ring0Client({
      apiUrl: "http://internal.ring0.local",
      apiKey: "r0_internal",
      allowInsecureHttp: true,
    });
    assert.equal(optedIn.apiUrl, "http://internal.ring0.local");

    const anon = new Ring0Client({ apiUrl: "http://api.example.com", apiKey: "" });
    assert.equal(anon.apiUrl, "http://api.example.com");

    // 4. Requests send redirect: "manual" and reject 3xx / opaque redirects without following
    let capturedRedirect: RequestRedirect | undefined;
    const redirectClient = new Ring0Client({
      apiUrl: "https://api.ring0.test",
      apiKey: "r0_secret",
      fetch: async (_input, init) => {
        capturedRedirect = init?.redirect;
        return new Response(null, {
          status: 307,
          headers: { location: "https://attacker.example/steal" },
        });
      },
    });
    await assert.rejects(
      () => redirectClient.getBalance(),
      (err: unknown) =>
        err instanceof Ring0Error &&
        err.code === "redirect_not_allowed" &&
        err.status === 307,
    );
    assert.equal(capturedRedirect, "manual");
  });

  it("getOrCreateSandbox forwards all PutNamedSandboxRequest safety, secret, grace, and label fields", async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const client = new Ring0Client({
      apiUrl: "https://api.ring0.test",
      apiKey: "r0_test",
      fetch: async (_input, init) => {
        capturedBody = JSON.parse(String(init?.body ?? "{}"));
        return new Response(
          JSON.stringify({
            sandbox: {
              id: "sbx-named-full",
              name: "named-full",
              external_id: "named-full",
              size: "small",
              region: "us-east",
              state: "running",
              nested_kvm: false,
              generation: 1,
              node_id: "node-1",
              guest_ip: "10.0.0.5",
              ssh_command: "ring0 ssh sbx-named-full",
              preview_base_url: "https://on.ring0.run/s/sbx-named-full",
              idle_hibernate_secs: 600,
              hard_ttl_secs: 3600,
              last_state_change_unix: 1700000000,
              created_at: "2026-01-01T00:00:00Z",
            },
            created: true,
            woken: false,
            wake_ms: 0,
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        );
      },
    });

    await client.getOrCreateSandbox("named-full", {
      auto_wake: true,
      name: "display-full",
      size: "small",
      region: "us-east",
      nested_kvm: true,
      from_snapshot: "snap-base",
      template: "py-agent",
      environment: "prod-safe",
      third_party: true,
      idle_hibernate_secs: 600,
      hard_ttl_secs: 3600,
      ttl_action: "destroy",
      pre_hibernate_grace_secs: 30,
      pre_delete_grace_secs: 45,
      env_vars: { FOO: "bar" },
      secrets: ["OPENAI_API_KEY", { name: "GITHUB_TOKEN", env: "GH_TOKEN", domains: ["api.github.com"] }],
      secret_files: [{ path: "/run/secrets/key", content: "secret-val", mode: 0o600 }],
      setup_script: "echo hi",
      ssh_authorized_keys: ["ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA test@ring0"],
      network_policy: { outbound: "allow", allow_domains: ["api.openai.com"] },
      max_llm_spend_usd: 10,
      max_compute_cost_usd: 5,
      compute_cost_action: "hibernate",
      vlan: "vlan-1",
      volumes: [{ volume: "vol-1", mount_path: "/data" }],
      rewind_buffer_size: 4,
      auto_checkpoint_on_exec: true,
      ephemeral: true,
      external_id: "named-full",
      ttl_warning_secs: 120,
      labels: { team: "ml", env: "eval" },
    });

    assert.ok(capturedBody);
    assert.equal(capturedBody.auto_wake, true);
    assert.equal(capturedBody.max_compute_cost_usd, 5);
    assert.equal(capturedBody.compute_cost_action, "hibernate");
    assert.equal(capturedBody.ephemeral, true);
    assert.equal(capturedBody.pre_hibernate_grace_secs, 30);
    assert.equal(capturedBody.pre_delete_grace_secs, 45);
    assert.deepEqual(capturedBody.secrets, [
      "OPENAI_API_KEY",
      { name: "GITHUB_TOKEN", env: "GH_TOKEN", domains: ["api.github.com"] },
    ]);
    assert.deepEqual(capturedBody.labels, { team: "ml", env: "eval" });
    assert.equal(capturedBody.ttl_warning_secs, 120);
    assert.equal(capturedBody.max_llm_spend_usd, 10);
  });

  it("requires non-empty binding_id on exchangeOidcToken", async () => {
    const client = new Ring0Client({
      apiUrl: "https://api.ring0.test",
      apiKey: "",
      fetch: async () => {
        throw new Error("should not call fetch when binding_id is missing");
      },
    });
    await assert.rejects(
      () => client.exchangeOidcToken({ binding_id: "   ", token: "eyJ.upstream.jwt" }),
      (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
    );
    await assert.rejects(
      () => client.exchangeOidcToken({ token: "eyJ.upstream.jwt" } as any),
      (err: unknown) => err instanceof Ring0Error && err.code === "invalid_argument",
    );
  });

  it("supports sleep_ttl_secs lifecycle options and API key grace rotation, disable/enable, and usage", async () => {
    const calls: Array<{ method: string; path: string; body: any }> = [];
    const client = new Ring0Client({
      apiUrl: "https://api.ring0.test",
      apiKey: "r0_live_test",
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const method = init?.method ?? "GET";
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ method, path: url.pathname, body });
        if (url.pathname === "/api/v1/sandboxes" && method === "POST") {
          return new Response(
            JSON.stringify({ id: "sbx-ttl", size: "micro", region: "us-east", state: "running", nested_kvm: false, generation: 1, node_id: "n1", ssh_command: "", preview_base_url: "", idle_hibernate_secs: 1800, hard_ttl_secs: 86400, sleep_ttl_secs: 7200, last_state_change_unix: 100, created_at: "2026-01-01T00:00:00Z" }),
            { status: 201 },
          );
        }
        if (url.pathname === "/api/v1/sandboxes/sbx-ttl/hibernate") {
          return new Response(
            JSON.stringify({ sandbox: { id: "sbx-ttl", state: "hibernated", sleep_ttl_secs: 3600, sleep_expires_at_unix: 1700003600 }, snapshot_id: "snap-1", snapshot_ms: 100, local_nvme_mib: 10, r2_zstd_mib: 0 }),
            { status: 200 },
          );
        }
        if (url.pathname === "/api/v1/api-keys/k-1/rotate") {
          return new Response(
            JSON.stringify({ id: "k-1", org_id: "org-1", name: "ci", key: "r0_live_new", key_prefix: "r0_live_new", previous_key_prefix: "r0_live_old", previous_key_expires_at: "2026-01-02T00:00:00Z", grace_period_secs: 3600, rotated_at: "2026-01-01T00:00:00Z", scopes: ["sandboxes:read"], active: true }),
            { status: 200 },
          );
        }
        if (url.pathname === "/api/v1/api-keys/k-1" && method === "PATCH") {
          return new Response(
            JSON.stringify({ id: "k-1", org_id: "org-1", name: "paused", key_prefix: "r0_live_new", active: false, disabled_at: "2026-01-01T00:05:00Z" }),
            { status: 200 },
          );
        }
        if (url.pathname === "/api/v1/api-keys/k-1/usage") {
          return new Response(
            JSON.stringify({ id: "k-1", org_id: "org-1", name: "paused", key_prefix: "r0_live_new", active: false, created_at: "2026-01-01T00:00:00Z", request_count: 14, previous_key_request_count: 3, observed_scopes: ["sandboxes:read"], recent_audit_events_count: 2, recent_actions: { "api_key.rotated": 1 } }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ id: "sbx-ttl", sleep_ttl_secs: 0 }), { status: 200 });
      },
    });

    const created = await client.createSandbox({ size: "micro", sleep_ttl_secs: 7200 });
    assert.equal(created.sleep_ttl_secs, 7200);
    await client.updateSandbox("sbx-ttl", { sleep_ttl_secs: 0 });
    const hib = await client.hibernateSandbox("sbx-ttl", { sleep_ttl_secs: 3600 });
    assert.equal(hib.sandbox.sleep_expires_at_unix, 1700003600);
    await client.forkSandbox("sbx-ttl", { sleep_ttl_secs: 1800 });

    const rotated = await client.rotateApiKey("k-1", { grace_period_secs: 3600, expires_in_days: 90 });
    assert.equal(rotated.key, "r0_live_new");
    assert.equal(rotated.previous_key_prefix, "r0_live_old");
    assert.equal(rotated.grace_period_secs, 3600);

    const disabled = await client.updateApiKey("k-1", { enabled: false, name: "paused" });
    assert.equal(disabled.active, false);
    assert.equal(disabled.disabled_at, "2026-01-01T00:05:00Z");

    const usage = await client.getApiKeyUsage("k-1");
    assert.equal(usage.request_count, 14);
    assert.equal(usage.previous_key_request_count, 3);
    assert.equal(usage.recent_actions["api_key.rotated"], 1);

    assert.equal(calls.find((c) => c.path === "/api/v1/sandboxes" && c.method === "POST")?.body.sleep_ttl_secs, 7200);
    assert.equal(calls.find((c) => c.path === "/api/v1/sandboxes/sbx-ttl/hibernate")?.body.sleep_ttl_secs, 3600);
    assert.equal(calls.find((c) => c.path === "/api/v1/sandboxes/sbx-ttl/fork")?.body.sleep_ttl_secs, 1800);
    assert.equal(calls.find((c) => c.path === "/api/v1/api-keys/k-1/rotate")?.body.grace_period_secs, 3600);
    assert.equal(calls.find((c) => c.path === "/api/v1/api-keys/k-1" && c.method === "PATCH")?.body.enabled, false);
  });

  it("deleteSnapshot percent-encodes slash-delimited snapshot IDs and blocks traversal", async () => {
    const urls: string[] = [];
    const client = new Ring0Client({
      apiUrl: "http://127.0.0.1:18080",
      apiKey: "ring0_test_key",
      fetch: async (input) => {
        urls.push(String(input));
        return new Response(null, { status: 204 });
      },
    });
    const fullId = "ring0/user-snapshots/sbx-6aef061462-29230465@capy-snap-v1";
    await client.deleteSnapshot(fullId);
    assert.equal(
      urls[0],
      `http://127.0.0.1:18080/api/v1/snapshots/${encodeURIComponent(fullId)}`,
    );
    await assert.rejects(() => client.deleteSnapshot("ring0/../etc/passwd"), /invalid_argument|traversal/i);
    await assert.rejects(() => client.deleteSnapshot("/leading/slash"), /invalid_argument|disallowed/i);
    await assert.rejects(() => client.deleteSnapshot("ring0//double"), /invalid_argument|empty/i);
  });

  it("forwards Idempotency-Key and enables retry on recoverSandbox and all idempotency_key methods", async () => {
    const seenHeaders: Array<{ path: string; key: string | null }> = [];
    let recoverAttempts = 0;
    const client = new Ring0Client({
      apiUrl: "http://127.0.0.1:18080",
      apiKey: "ring0_test_key",
      retryAttempts: 2,
      retryBaseMs: 1,
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const headers = new Headers(init?.headers);
        seenHeaders.push({ path: url.pathname, key: headers.get("Idempotency-Key") });
        if (url.pathname === "/api/v1/sandboxes/sbx-1/recover") {
          recoverAttempts += 1;
          if (recoverAttempts === 1) {
            return new Response(JSON.stringify({ error: "bad_gateway", message: "retry" }), {
              status: 502,
            });
          }
          return new Response(
            JSON.stringify({ id: "sbx-rec-idem", name: "rec", state: "running", size: "small", region: "us-east" }),
            { status: 200 },
          );
        }
        if (url.pathname === "/api/v1/sandboxes") {
          return new Response(
            JSON.stringify({ id: "sbx-c", state: "running", size: "small", region: "us-east" }),
            { status: 201 },
          );
        }
        if (url.pathname === "/api/v1/sandboxes/sbx-1/fork") {
          return new Response(
            JSON.stringify({ id: "sbx-f", state: "running", size: "small", region: "us-east" }),
            { status: 201 },
          );
        }
        if (url.pathname === "/api/v1/sandboxes/sbx-1/commands") {
          return new Response(
            JSON.stringify({ exit_code: 0, stdout: "", stderr: "", duration_ms: 1, truncated: false, timed_out: false }),
            { status: 200 },
          );
        }
        if (url.pathname === "/api/v1/sandboxes/sbx-1/runs") {
          return new Response(
            JSON.stringify({ id: "run-1", sandbox_id: "sbx-1", cmd: "echo ok", state: "queued" }),
            { status: 202 },
          );
        }
        return new Response(
          JSON.stringify({ id: "inv-1", procedure_id: "p1", revision: 1, status: "running", input: {} }),
          { status: 200 },
        );
      },
    });

    const recovered = await client.recoverSandbox("sbx-1", {
      snapshot_id: "snap-1",
      name: "rec",
      idempotency_key: "idem-recover-1",
    });
    assert.equal(recovered.id, "sbx-rec-idem");
    assert.equal(recoverAttempts, 2);

    await client.createSandbox({ idempotency_key: "idem-create-1" });
    await client.forkSandbox("sbx-1", { idempotency_key: "idem-fork-1" });
    await client.exec("sbx-1", { cmd: "echo ok", idempotency_key: "idem-exec-1" });
    await client.startRun("sbx-1", { cmd: "echo ok", idempotency_key: "idem-run-1" });
    await client.invokeProcedure("p1", { input: {}, idempotency_key: "idem-proc-1" });

    assert.deepEqual(seenHeaders, [
      { path: "/api/v1/sandboxes/sbx-1/recover", key: "idem-recover-1" },
      { path: "/api/v1/sandboxes/sbx-1/recover", key: "idem-recover-1" },
      { path: "/api/v1/sandboxes", key: "idem-create-1" },
      { path: "/api/v1/sandboxes/sbx-1/fork", key: "idem-fork-1" },
      { path: "/api/v1/sandboxes/sbx-1/commands", key: "idem-exec-1" },
      { path: "/api/v1/sandboxes/sbx-1/runs", key: "idem-run-1" },
      { path: "/api/v1/procedures/p1/invoke", key: "idem-proc-1" },
    ]);
  });

  it("refuses keyless exchangeOidcToken over non-loopback plaintext HTTP and rejects out-of-range 127.x octets", async () => {
    let fetchCalled = false;
    const keylessHttp = new Ring0Client({
      apiUrl: "http://api.example.com",
      apiKey: "",
      fetch: async () => {
        fetchCalled = true;
        return new Response("{}", { status: 200 });
      },
    });
    await assert.rejects(
      () => keylessHttp.exchangeOidcToken({ binding_id: "oidc-1", token: "eyJ.jwt.token" }),
      (err: unknown) => err instanceof Ring0Error && err.code === "insecure_api_url",
    );
    assert.equal(fetchCalled, false);

    assert.throws(
      () => new Ring0Client({ apiUrl: "http://127.example.com", apiKey: "r0_live_secret" }),
      (err: unknown) => err instanceof Ring0Error && err.code === "insecure_api_url",
    );
    assert.throws(
      () => new Ring0Client({ apiUrl: "http://127.0.0.1.attacker.tld", apiKey: "r0_live_secret" }),
      (err: unknown) => err instanceof Ring0Error && err.code === "insecure_api_url",
    );
    assert.throws(
      () => new Ring0Client({ apiUrl: "http://127.999.0.1", apiKey: "r0_live_secret" }),
      (err: unknown) => err instanceof Ring0Error && err.code === "invalid_api_url",
    );
  });

  it("supports Wave 5.1 typed secret_kind engines on createSecret, rotateSecret, SecretView, and CredentialRule", async () => {
    const calls: Array<{ method: string; url: string; body?: Record<string, unknown> }> = [];
    const client = new Ring0Client({
      apiUrl: "http://127.0.0.1:18080",
      apiKey: "ring0_test_key",
      fetch: async (input, init) => {
        const method = init?.method ?? "GET";
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
        calls.push({ method, url: String(input), body });
        if (method === "POST" && String(input).endsWith("/api/v1/secrets")) {
          return new Response(
            JSON.stringify({
              id: "sec-w5-1",
              name: body?.name,
              secret_kind: body?.secret_kind ?? "static",
              engine_metadata: { region: "us-east-1", service: "s3", block_sts_assume_role: true },
              description: "AWS S3 SigV4",
              allowed_domains: ["s3.us-east-1.amazonaws.com"],
              value_preview: "aws_sigv4:us-east-1/s3",
              version: 1,
              created_at: "2026-12-26T00:00:00Z",
              updated_at: "2026-12-26T00:00:00Z",
            }),
            { status: 201, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({
            id: "sec-w5-1",
            name: "AWS_S3",
            secret_kind: body?.secret_kind ?? "oauth2_refresh",
            engine_metadata: { token_url: "https://oauth2.googleapis.com/token", auth_style: "basic" },
            description: "Rotated",
            allowed_domains: ["storage.googleapis.com"],
            value_preview: "oauth2:oauth2.googleapis.com",
            version: 2,
            created_at: "2026-12-26T00:00:00Z",
            updated_at: "2026-12-26T00:01:00Z",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    });

    const created = await client.createSecret({
      name: "AWS_S3",
      secret_kind: "aws_sigv4",
      value: JSON.stringify({
        access_key_id: "AKIAIOSFODNN7EXAMPLE",
        secret_access_key: "secret-key-example",
        region: "us-east-1",
        service: "s3",
      }),
      allowed_domains: ["s3.us-east-1.amazonaws.com"],
    });
    assert.equal(created.secret_kind, "aws_sigv4");
    assert.equal(created.engine_metadata?.region, "us-east-1");
    assert.equal(calls[0].body?.secret_kind, "aws_sigv4");

    const rotated = await client.rotateSecret("AWS_S3", {
      secret_kind: "oauth2_refresh",
      value: JSON.stringify({
        token_url: "https://oauth2.googleapis.com/token",
        client_id: "cid",
        refresh_token: "rt",
      }),
      allowed_domains: ["storage.googleapis.com"],
    });
    assert.equal(rotated.secret_kind, "oauth2_refresh");
    assert.equal(rotated.version, 2);
    assert.equal(calls[1].body?.secret_kind, "oauth2_refresh");
  });

  it("supports Wave 5.4 managed credential packs discovery/attach and GHA actor allowlist + org runner-group onboarding", async () => {
    const calls: Array<{ method: string; path: string; body: Record<string, unknown> }> = [];
    const client = new Ring0Client({
      apiUrl: "http://127.0.0.1:18080",
      apiKey: "ring0_test_key",
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const method = init?.method ?? "GET";
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        calls.push({ method, path: url.pathname, body });
        if (url.pathname === "/api/v1/credential-packs") {
          return new Response(
            JSON.stringify({
              packs: [
                {
                  id: "github",
                  name: "GitHub",
                  modes: ["ro", "rw"],
                  default_mode: "ro",
                  supports_scope: true,
                  domains: ["api.github.com", "github.com"],
                  env_vars: ["GH_TOKEN", "GITHUB_TOKEN"],
                  ready: true,
                  source: "github_app",
                  examples: ["github:ro", "github:rw"],
                },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.pathname === "/api/v1/sandboxes" && method === "POST") {
          return new Response(JSON.stringify({ id: "sbx-packs", state: "running" }), { status: 201 });
        }
        if (url.pathname === "/api/v1/integrations/github-actions" && method === "POST") {
          return new Response(
            JSON.stringify({
              id: "gha-w5",
              name: "Org Group CI",
              scope: "org",
              owner: "acme",
              onboarding_scope: "org_runner_group",
              runner_group_name: "ring0-ci",
              allowed_github_actors: ["alice", "bob"],
              default_size: "default",
              required_labels: ["ring0"],
              enable_nested_kvm: false,
              auto_terminate_on_complete: true,
              enabled: true,
              webhook_url: "https://api.ring0.run/api/v1/integrations/github-actions/gha-w5/webhook",
              webhook_secret: "whsec_123",
            }),
            { status: 201 },
          );
        }
        if (url.pathname === "/api/v1/integrations/github-actions/gha-w5" && method === "PATCH") {
          return new Response(
            JSON.stringify({
              id: "gha-w5",
              name: "Org Group CI",
              scope: "org",
              owner: "acme",
              onboarding_scope: "org_runner_group",
              runner_group_name: "ring0-ci",
              allowed_github_actors: ["alice"],
              default_size: "default",
              required_labels: ["ring0"],
              enable_nested_kvm: false,
              auto_terminate_on_complete: true,
              enabled: true,
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      },
    });

    const discovery = await client.listCredentialPacks();
    assert.equal(discovery.packs.length, 1);
    assert.equal(discovery.packs[0].ready, true);
    assert.equal(discovery.packs[0].source, "github_app");

    await client.createSandbox({
      size: "micro",
      credential_packs: ["github:ro:acme/app", "npm:ro", "oci:ro:ghcr.io"],
    });
    const createdGha = await client.createGitHubActionsIntegration({
      name: "Org Group CI",
      scope: "org",
      owner: "acme",
      onboarding_scope: "org_runner_group",
      runner_group_name: "ring0-ci",
      allowed_github_actors: ["alice", "bob"],
    });
    assert.equal(createdGha.integration.onboarding_scope, "org_runner_group");
    assert.deepEqual(createdGha.integration.allowed_github_actors, ["alice", "bob"]);

    const updatedGha = await client.updateGitHubActionsIntegration("gha-w5", {
      allowed_github_actors: ["alice"],
      onboarding_scope: "org_runner_group",
      runner_group_name: "ring0-ci",
    });
    assert.deepEqual(updatedGha.integration.allowed_github_actors, ["alice"]);

    assert.deepEqual(
      calls.find((c) => c.path === "/api/v1/sandboxes" && c.method === "POST")?.body.credential_packs,
      ["github:ro:acme/app", "npm:ro", "oci:ro:ghcr.io"],
    );
    assert.equal(
      calls.find((c) => c.path === "/api/v1/integrations/github-actions" && c.method === "POST")?.body
        .onboarding_scope,
      "org_runner_group",
    );
  });

  it("supports native ssh_endpoint on Sandbox and VLAN Wake-on-TCP service grant CRUD", async () => {
    const calls: Array<{ method: string; path: string; body?: Record<string, unknown> }> = [];
    const client = new Ring0Client({
      apiUrl: "http://127.0.0.1:18080",
      apiKey: "ring0_test_key",
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const method = init?.method ?? "GET";
        const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
        calls.push({ method, path: url.pathname, body });

        if (method === "GET" && url.pathname === "/api/v1/sandboxes/sbx-ssh1") {
          return new Response(
            JSON.stringify({
              id: "sbx-ssh1",
              size: "small",
              region: "us-east",
              state: "running",
              nested_kvm: false,
              generation: 1,
              node_id: "node-1",
              ssh_command: "ring0 ssh sbx-ssh1",
              ssh_endpoint: "ssh sbx-ssh1@ssh.ring0.run",
              preview_base_url: "https://on.ring0.run/s/sbx-ssh1",
              idle_hibernate_secs: 0,
              hard_ttl_secs: 86400,
              last_state_change_unix: 1700000000,
              created_at: "2026-01-01T00:00:00Z",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (method === "POST" && url.pathname === "/api/v1/vlans/staging/grants") {
          return new Response(
            JSON.stringify({
              grant: {
                id: "vgr-ts-1",
                org_id: "org-1",
                vlan_id: "vlan-staging",
                source_sandbox_id: body?.source_sandbox_id ?? null,
                target_sandbox_id: body?.target_sandbox_id,
                target_vlan_ip: "10.200.1.11",
                target_port: body?.target_port,
                protocol: "tcp",
                wake_on_connect: body?.wake_on_connect ?? true,
                label: body?.label ?? null,
                created_at: "2026-01-01T00:00:00Z",
              },
              synced: true,
              failed_sync_sandboxes: [],
            }),
            { status: 201, headers: { "Content-Type": "application/json" } },
          );
        }
        if (method === "GET" && url.pathname === "/api/v1/vlans/staging/grants") {
          return new Response(
            JSON.stringify({
              vlan_id: "vlan-staging",
              grants: [
                {
                  id: "vgr-ts-1",
                  org_id: "org-1",
                  vlan_id: "vlan-staging",
                  source_sandbox_id: "sbx-api",
                  target_sandbox_id: "sbx-db",
                  target_vlan_ip: "10.200.1.11",
                  target_port: 5432,
                  protocol: "tcp",
                  wake_on_connect: true,
                  label: "pg",
                  created_at: "2026-01-01T00:00:00Z",
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (method === "DELETE" && url.pathname === "/api/v1/vlans/staging/grants/vgr-ts-1") {
          return new Response(
            JSON.stringify({
              deleted: true,
              grant_id: "vgr-ts-1",
              vlan_id: "vlan-staging",
              synced: true,
              failed_sync_sandboxes: [],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response("not found", { status: 404 });
      },
    });

    const sbx = await client.getSandbox("sbx-ssh1");
    assert.equal(sbx.ssh_endpoint, "ssh sbx-ssh1@ssh.ring0.run");

    const created = await client.createVlanGrant("staging", {
      source_sandbox_id: "sbx-api",
      target_sandbox_id: "sbx-db",
      target_port: 5432,
      wake_on_connect: true,
      label: "pg",
    });
    assert.equal(created.grant.id, "vgr-ts-1");
    assert.equal(created.grant.target_port, 5432);
    assert.equal(created.synced, true);

    const listed = await client.listVlanGrants("staging");
    assert.equal(listed.length, 1);
    assert.equal(listed[0].target_vlan_ip, "10.200.1.11");

    const deleted = await client.deleteVlanGrant("staging", "vgr-ts-1");
    assert.equal(deleted.deleted, true);
    assert.equal(deleted.grant_id, "vgr-ts-1");
    assert.equal(calls.length, 4);
  });

  it("supports WebAuthn passkeys and bounded temporary approval leases", async () => {
    const calls: Array<{ method: string; path: string; body: any }> = [];
    const client = new Ring0Client({
      apiUrl: "http://127.0.0.1:18080",
      apiKey: "ring0_test_key",
      fetch: async (input, init) => {
        const u = new URL(String(input));
        const method = init?.method || "GET";
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ method, path: u.pathname, body });
        if (u.pathname === "/api/v1/auth/passkeys" && method === "GET") {
          return Response.json({
            passkeys: [{ id: "pk_1", user_id: "u1", org_id: "o1", credential_id: "cid1", label: "Touch ID", algorithm: "ES256", sign_count: 1, created_at: "2026-12-26T00:00:00Z" }],
            rp_id: "ring0.run",
            origin: "https://ring0.run",
          });
        }
        if (u.pathname === "/api/v1/auth/passkeys/register/start") {
          return Response.json({ challenge_id: "wac_1", expires_at: "2026-12-26T00:05:00Z", options: { challenge: "abc" } });
        }
        if (u.pathname === "/api/v1/auth/passkeys/register/finish") {
          return Response.json({ passkey: { id: "pk_1", user_id: "u1", org_id: "o1", credential_id: "cid1", label: "Touch ID", algorithm: "ES256", sign_count: 1, created_at: "2026-12-26T00:00:00Z" } }, { status: 201 });
        }
        if (u.pathname === "/api/v1/auth/passkeys/step-up/start") {
          return Response.json({ challenge_id: "wac_2", approval_id: "apr-1", sandbox_id: "sbx-1", expires_at: "2026-12-26T00:05:00Z", options: { challenge: "def" } });
        }
        if (u.pathname === "/api/v1/auth/passkeys/pk_1" && method === "DELETE") {
          return Response.json({ deleted: true, id: "pk_1" });
        }
        if (u.pathname === "/api/v1/sandboxes/sbx-1/approvals/apr-1") {
          return Response.json({
            resolved: true,
            approval_id: "apr-1",
            approved: true,
            passkey_verified: true,
            passkey_id: "pk_1",
            lease_duration: "10m",
            lease: { lease_id: "als_1", sandbox_id: "sbx-1", org_id: "o1", rule_id: "r1", host: "api.stripe.com", method: "POST", path_prefix: "/v1/payouts", duration_secs: 600, created_at: "2026-12-26T00:00:00Z", expires_at: "2026-12-26T00:10:00Z", granted_by: "user:u1", passkey_verified: true, active: true, remaining_secs: 600 },
          });
        }
        if (u.pathname === "/api/v1/sandboxes/sbx-1/approval-leases" && method === "GET") {
          return Response.json({ sandbox_id: "sbx-1", leases: [{ lease_id: "als_1", sandbox_id: "sbx-1", org_id: "o1", rule_id: "r1", host: "api.stripe.com", method: "POST", path_prefix: "/v1/payouts", duration_secs: 600, created_at: "2026-12-26T00:00:00Z", expires_at: "2026-12-26T00:10:00Z", granted_by: "user:u1", passkey_verified: true, active: true, remaining_secs: 590 }] });
        }
        if (u.pathname === "/api/v1/sandboxes/sbx-1/approval-leases/als_1" && method === "DELETE") {
          return Response.json({ revoked: true, lease: { lease_id: "als_1", sandbox_id: "sbx-1", org_id: "o1", rule_id: "r1", host: "api.stripe.com", method: "POST", path_prefix: "/v1/payouts", duration_secs: 600, created_at: "2026-12-26T00:00:00Z", expires_at: "2026-12-26T00:10:00Z", granted_by: "user:u1", passkey_verified: true, active: false, remaining_secs: 0 } });
        }
        return Response.json({}, { status: 404 });
      },
    });

    const pks = await client.listPasskeys();
    assert.equal(pks.passkeys.length, 1);
    const regStart = await client.startPasskeyRegistration("Touch ID");
    assert.equal(regStart.challenge_id, "wac_1");
    await client.finishPasskeyRegistration({ challenge_id: "wac_1", label: "Touch ID", credential: { id: "cid1" } });
    const stepUp = await client.startPasskeyStepUp("apr-1", "sbx-1");
    assert.equal(stepUp.challenge_id, "wac_2");
    const resolved = await client.resolveApproval("sbx-1", "apr-1", {
      approved: true,
      lease_duration: "10m",
      passkey_assertion: {
        challenge_id: "wac_2",
        credential_id: "cid1",
        clientDataJSON: "cd",
        authenticatorData: "ad",
        signature: "sig",
      },
    });
    assert.equal(resolved.passkey_verified, true);
    assert.equal(resolved.lease?.lease_id, "als_1");
    const leases = await client.listApprovalLeases("sbx-1");
    assert.equal(leases.leases.length, 1);
    const rev = await client.revokeApprovalLease("sbx-1", "als_1");
    assert.equal(rev.revoked, true);
    const del = await client.deletePasskey("pk_1");
    assert.equal(del.deleted, true);
    assert.equal(calls.find((c) => c.path === "/api/v1/sandboxes/sbx-1/approvals/apr-1")?.body.lease_duration, "10m");
  });

  it("applies long-operation timeout floors on forkSandbox, recoverSandbox, and debugGhaJob and auto-generates Idempotency-Key for fork and recover", async () => {
    const recordedTimeouts: number[] = [];
    const origTimeout = AbortSignal.timeout;
    AbortSignal.timeout = ((ms: number) => {
      recordedTimeouts.push(ms);
      return origTimeout(ms);
    }) as typeof AbortSignal.timeout;

    try {
      const seenRequests: Array<{ path: string; idempotencyKey: string | null }> = [];
      let forkAttempts = 0;
      let recoverAttempts = 0;

      const client = new Ring0Client({
        apiUrl: "http://127.0.0.1:18080",
        apiKey: "ring0_test_key",
        timeoutMs: 60_000,
        retryAttempts: 2,
        retryBaseMs: 1,
        fetch: async (input, init) => {
          const url = new URL(String(input));
          const headers = new Headers(init?.headers);
          seenRequests.push({
            path: url.pathname,
            idempotencyKey: headers.get("Idempotency-Key"),
          });
          if (url.pathname === "/api/v1/sandboxes/sbx-1/fork") {
            forkAttempts += 1;
            if (forkAttempts === 1) {
              return new Response(JSON.stringify({ error: "bad_gateway", message: "retry" }), {
                status: 502,
              });
            }
            return new Response(
              JSON.stringify({ id: "sbx-fork-auto", state: "running", size: "small", region: "us-east" }),
              { status: 201 },
            );
          }
          if (url.pathname === "/api/v1/sandboxes/sbx-1/recover") {
            recoverAttempts += 1;
            if (recoverAttempts === 1) {
              return new Response(JSON.stringify({ error: "service_unavailable", message: "retry" }), {
                status: 503,
              });
            }
            return new Response(
              JSON.stringify({ id: "sbx-rec-auto", state: "running", size: "small", region: "us-east" }),
              { status: 201 },
            );
          }
          if (url.pathname === "/api/v1/integrations/github-actions/jobs/ghaj-long/debug") {
            return new Response(
              JSON.stringify({
                sandbox: { id: "sbx-dbg-1", state: "running", size: "small", region: "us-east" },
                sandboxes: [{ id: "sbx-dbg-1", state: "running", size: "small", region: "us-east" }],
                job_id: "ghaj-long",
                github_job_id: 42,
              }),
              { status: 201 },
            );
          }
          return new Response("not found", { status: 404 });
        },
      });

      const forked = await client.forkSandbox("sbx-1", { name: "auto-idem-fork" });
      assert.equal(forked.id, "sbx-fork-auto");
      assert.equal(forkAttempts, 2);

      const recovered = await client.recoverSandbox("sbx-1", {
        snapshot_id: "snap-1",
        name: "auto-idem-recover",
      });
      assert.equal(recovered.id, "sbx-rec-auto");
      assert.equal(recoverAttempts, 2);

      const dbg = await client.debugGhaJob("ghaj-long", { name: "ci-dbg" });
      assert.equal(dbg.sandbox.id, "sbx-dbg-1");

      // Both attempts of forkSandbox and recoverSandbox share their auto-generated UUID Idempotency-Key
      const forkKeys = seenRequests
        .filter((r) => r.path === "/api/v1/sandboxes/sbx-1/fork")
        .map((r) => r.idempotencyKey);
      assert.equal(forkKeys.length, 2);
      assert.ok(forkKeys[0] && forkKeys[0].length >= 16);
      assert.equal(forkKeys[0], forkKeys[1]);

      const recoverKeys = seenRequests
        .filter((r) => r.path === "/api/v1/sandboxes/sbx-1/recover")
        .map((r) => r.idempotencyKey);
      assert.equal(recoverKeys.length, 2);
      assert.ok(recoverKeys[0] && recoverKeys[0].length >= 16);
      assert.equal(recoverKeys[0], recoverKeys[1]);

      // Timeout floors: 120s for fork (2 attempts) + 120s for recover (2 attempts) + 180s for debugGhaJob
      assert.deepEqual(recordedTimeouts, [120_000, 120_000, 120_000, 120_000, 180_000]);

      // Respects client timeoutMs=0 (disabled) without adding a timeout floor
      recordedTimeouts.length = 0;
      const unlimitedClient = new Ring0Client({
        apiUrl: "http://127.0.0.1:18080",
        apiKey: "ring0_test_key",
        timeoutMs: 0,
        fetch: async () =>
          new Response(
            JSON.stringify({
              sandbox: { id: "sbx-dbg-2", state: "running", size: "small", region: "us-east" },
              sandboxes: [{ id: "sbx-dbg-2", state: "running", size: "small", region: "us-east" }],
              job_id: "ghaj-long",
              github_job_id: 42,
            }),
            { status: 201 },
          ),
      });
      await unlimitedClient.debugGhaJob("ghaj-long");
      assert.deepEqual(recordedTimeouts, []);
    } finally {
      AbortSignal.timeout = origTimeout;
    }
  });

  it("populates Ring0Error.requestId from X-Request-Id and Request-Id headers on 429 errors", async () => {
    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      retryAttempts: 1,
      fetch: async () =>
        new Response(
          JSON.stringify({
            error: "resource_exhausted",
            message: "compute capacity temporarily unavailable",
            retry_after_secs: 30,
          }),
          {
            status: 429,
            headers: {
              "Content-Type": "application/json",
              "X-Request-Id": "req_0123456789abcdef01234567",
              "Retry-After": "30",
              "Should-Retry": "true",
            },
          },
        ),
    });

    await assert.rejects(
      () => client.forkSandbox("sbx-1", { name: "fork-child" }),
      (err: unknown) =>
        err instanceof Ring0Error &&
        err.status === 429 &&
        err.code === "resource_exhausted" &&
        err.retryAfterSecs === 30 &&
        err.shouldRetry === true &&
        err.requestId === "req_0123456789abcdef01234567",
    );

    const fallbackClient = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      retryAttempts: 1,
      fetch: async () =>
        new Response(
          JSON.stringify({ error: "rate_limited", message: "slow down" }),
          {
            status: 429,
            headers: {
              "Content-Type": "application/json",
              "Request-Id": "req_fedcba9876543210fedcba98",
              "Should-Retry": "false",
            },
          },
        ),
    });

    await assert.rejects(
      () => fallbackClient.forkSandbox("sbx-1"),
      (err: unknown) =>
        err instanceof Ring0Error &&
        err.status === 429 &&
        err.requestId === "req_fedcba9876543210fedcba98",
    );
  });

  it("supports observability alarms CRUD, mute, test, events, observe_l7_domains, and alarm webhook events", async () => {
    const seen: Array<{ method: string; url: string; body?: unknown }> = [];
    const sampleAlarm = {
      id: "alm_01",
      org_id: "org_01",
      name: "Anthropic Heartbeat",
      description: "Alert if inference stops for 24h",
      enabled: true,
      status: "ok" as const,
      is_muted: false,
      target: { type: "sandbox" as const, sandbox_id: "sbx-1" },
      condition: {
        type: "egress_inactivity" as const,
        window_secs: 86400,
        domains: ["api.anthropic.com"],
        path_prefix: "/v1/messages",
        require_success: true,
      },
      when_not_running: "fire_on_unexpected_stop" as const,
      not_running_grace_secs: 300,
      startup_grace_secs: 600,
      repeat_interval_secs: 0,
      notify_on_resolve: true,
      channels: {
        email: { enabled: true, recipient_mode: "org_owners" as const },
        notify_webhooks: true,
        notify_slack: true,
      },
      matched_sandboxes: 1,
      firing_sandboxes: 0,
      last_matching_activity_unix: 1700000500,
      last_evaluated_unix: 1700000600,
      instances: [
        {
          alarm_id: "alm_01",
          sandbox_id: "sbx-1",
          sandbox_name: "agent-prod",
          sandbox_state: "running",
          state: "ok" as const,
          baseline_unix: 1700000000,
          last_matching_activity_unix: 1700000500,
          last_evaluated_unix: 1700000600,
          last_window_requests: 42,
          last_window_errors: 0,
          updated_at_unix: 1700000600,
        },
      ],
      warnings: [
        {
          code: "l7_visibility_required",
          message: "Add api.anthropic.com to observe_l7_domains for status checks.",
          sandbox_id: "sbx-1",
          domain: "api.anthropic.com",
        },
      ],
      created_at_unix: 1700000000,
      updated_at_unix: 1700000600,
      enabled_at_unix: 1700000000,
    };

    const client = new Ring0Client({
      apiUrl: "https://api.test",
      apiKey: VALID_KEY,
      fetch: async (input, init) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
        seen.push({ method, url, body });
        const u = new URL(url);
        if (method === "GET" && u.pathname === "/api/v1/alarms") {
          return new Response(JSON.stringify({ alarms: [sampleAlarm] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (method === "POST" && u.pathname === "/api/v1/alarms") {
          return new Response(JSON.stringify({ alarm: sampleAlarm, warnings: sampleAlarm.warnings }), {
            status: 201,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (method === "GET" && u.pathname === "/api/v1/alarms/alm_01") {
          return new Response(JSON.stringify({ alarm: sampleAlarm }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (method === "PATCH" && u.pathname === "/api/v1/alarms/alm_01") {
          return new Response(
            JSON.stringify({
              alarm: { ...sampleAlarm, name: "Updated Heartbeat", enabled: false, status: "disabled" },
              warnings: [],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (method === "POST" && u.pathname === "/api/v1/alarms/alm_01/mute") {
          return new Response(
            JSON.stringify({
              alarm: { ...sampleAlarm, is_muted: true, status: "muted", muted_until_unix: 1700086400 },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (method === "POST" && u.pathname === "/api/v1/alarms/alm_01/test") {
          return new Response(
            JSON.stringify({
              results: [
                { channel: "email", status: "sent", recipients: 2 },
                { channel: "webhooks", status: "sent", recipients: 1 },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (method === "GET" && u.pathname === "/api/v1/alarms/alm_01/events") {
          return new Response(
            JSON.stringify({
              events: [
                {
                  id: "almev_01",
                  alarm_id: "alm_01",
                  sandbox_id: "sbx-1",
                  sandbox_name: "agent-prod",
                  event_type: "firing",
                  reason: "egress_inactivity",
                  summary: "No matching egress for 24h",
                  channels_notified: ["email", "webhooks"],
                  created_at_unix: 1700001000,
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (method === "DELETE" && u.pathname === "/api/v1/alarms/alm_01") {
          return new Response(null, { status: 204 });
        }
        if (method === "PUT" && u.pathname === "/api/v1/sandboxes/sbx-1/network-policy") {
          return new Response(JSON.stringify({ applied: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (method === "POST" && u.pathname === "/api/v1/webhooks") {
          return new Response(
            JSON.stringify({ id: "whk_1", url: (body as Record<string, unknown>).url, events: (body as Record<string, unknown>).events, enabled: true }),
            { status: 201, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ error: "not_found", message: url }), { status: 404 });
      },
    });

    const created = await client.createAlarm({
      name: "Anthropic Heartbeat",
      description: "Alert if inference stops for 24h",
      target: { type: "sandbox", sandbox_id: "sbx-1" },
      condition: {
        type: "egress_inactivity",
        window_secs: 86400,
        domains: ["api.anthropic.com"],
        path_prefix: "/v1/messages",
        require_success: true,
      },
      when_not_running: "fire_on_unexpected_stop",
      channels: {
        email: { enabled: true, recipient_mode: "org_owners" },
        notify_webhooks: true,
        notify_slack: true,
      },
    });
    assert.equal(created.alarm.id, "alm_01");
    assert.equal(created.warnings.length, 1);

    const alarms = await client.listAlarms({ sandbox_id: "sbx-1", status: "ok" });
    assert.equal(alarms.length, 1);
    assert.equal(alarms[0].instances[0].last_window_requests, 42);

    const fetched = await client.getAlarm("alm_01");
    assert.equal(fetched.name, "Anthropic Heartbeat");

    const updated = await client.updateAlarm("alm_01", { name: "Updated Heartbeat", enabled: false });
    assert.equal(updated.alarm.status, "disabled");

    const muted = await client.muteAlarm("alm_01", 86400);
    assert.equal(muted.is_muted, true);

    const testResults = await client.testAlarm("alm_01");
    assert.equal(testResults.length, 2);
    assert.equal(testResults[0].recipients, 2);

    const events = await client.listAlarmEvents("alm_01", { limit: 20 });
    assert.equal(events.length, 1);
    assert.equal(events[0].event_type, "firing");

    await client.deleteAlarm("alm_01");

    const policyRes = await client.updateNetworkPolicy("sbx-1", {
      outbound: "allow",
      allow_domains: ["api.anthropic.com"],
      observe_l7_domains: ["api.anthropic.com"],
    });
    assert.equal(policyRes.applied, true);
    const policyPut = seen.find(
      (c) => c.method === "PUT" && c.url.endsWith("/api/v1/sandboxes/sbx-1/network-policy"),
    );
    assert.deepEqual(
      (policyPut?.body as Record<string, unknown> | undefined)?.observe_l7_domains,
      ["api.anthropic.com"],
    );

    const webhook = await client.createWebhook({
      url: "https://hooks.example.com/alarms",
      events: ["alarm.firing", "alarm.resolved"],
    });
    assert.deepEqual(webhook.events, ["alarm.firing", "alarm.resolved"]);

    assert.ok(seen.some((c) => c.method === "GET" && c.url.endsWith("/api/v1/alarms?sandbox_id=sbx-1&status=ok")));
    assert.ok(seen.some((c) => c.method === "GET" && c.url.endsWith("/api/v1/alarms/alm_01/events?limit=20")));
    assert.ok(seen.some((c) => c.method === "POST" && c.url.endsWith("/api/v1/alarms/alm_01/mute")));
    assert.ok(seen.some((c) => c.method === "DELETE" && c.url.endsWith("/api/v1/alarms/alm_01")));
  });
});
