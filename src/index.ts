/**
 * @ring0/sdk: Zero-dependency TypeScript client for the ring0.run Control Plane API (/api/v1).
 * Built on Node 20+ native fetch.
 */

export const DEFAULT_API_URL = "https://api.ring0.run";
export const DEFAULT_EDGE_URL = "https://on.ring0.run";

/** Command timeout the API applies when `ExecRequest.timeout_secs` is omitted or 0. */
const SERVER_DEFAULT_EXEC_TIMEOUT_SECS = 60;

export type SandboxSize = "micro" | "small" | "default" | "large" | "xlarge";
export type SandboxState = "creating" | "running" | "hibernated" | "stopped" | "error";
export type OutboundMode = "open" | "deny" | "allow" | "learn";
export type InboundMode = "ring0-only" | "open";
export type ForkMode = "live_ram_and_disk" | "disk_only";
export type WakeReason = "clean_hibernate" | "crash_rollback" | "live_fork";
export type ScreenshotFormat = "png" | "webp";
export type DesktopRecordTarget = "desktop" | "browser";
export type SandboxMetricsRange = "1h" | "24h" | "7d";
export type GitHubActionsScope = "repo" | "org";
export type ApiKeyAutoScopeMode = "static" | "learning" | "locked";
export type SandboxConflictPolicy = "error" | "return_existing" | "wake_or_return";
export type SecretKind =
  | "static"
  | "aws_sigv4"
  | "oauth2_refresh"
  | "oci_registry"
  | "mtls_client";

export interface CredentialRule {
  domain: string;
  methods?: string[];
  path_prefix?: string;
  header_name: string;
  placeholder: string;
  secret_ref: string;
  forward_url?: string;
  attach_oidc_token?: boolean;
  /** Substitute placeholder inside bounded JSON request bodies (Content-Length capped at 1 MiB). */
  inject_in_json_body?: boolean;
  /** Typed host-side credential engine kind (defaults to static or vault secret kind). */
  secret_kind?: SecretKind;
}

export type L7RuleAction = "allow" | "deny";

export interface L7Rule {
  id?: string;
  action: L7RuleAction;
  domain: string;
  methods?: string[];
  negate_methods?: boolean;
  path_prefix?: string;
  path_regex?: string;
  query_match?: Record<string, string>;
  header_match?: Record<string, string>;
  deny_status?: number;
  deny_reason?: string;
}

export interface BudgetRule {
  id: string;
  domain: string;
  methods?: string[];
  path_prefix?: string;
  max_requests: number;
  window_secs: number;
}

export type ApprovalLeaseDuration = "single" | "10m" | "1h" | "6h";

export interface ApprovalRule {
  id: string;
  domain: string;
  methods?: string[];
  path_prefix?: string;
  webhook_url?: string;
  timeout_secs?: number;
  hibernate_after_secs?: number;
  require_passkey?: boolean;
  allowed_lease_durations?: ApprovalLeaseDuration[];
}

export interface PasskeyAssertion {
  challenge_id: string;
  credential_id: string;
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
  userHandle?: string | null;
}

export interface UserPasskey {
  id: string;
  user_id: string;
  org_id: string;
  credential_id: string;
  label: string;
  algorithm: "ES256" | "EdDSA" | "RS256" | string;
  sign_count: number;
  created_at: string;
  last_used_at?: string | null;
}

export interface ListPasskeysResponse {
  passkeys: UserPasskey[];
  rp_id: string;
  origin: string;
}

export interface PasskeyRegistrationStartResponse {
  challenge_id: string;
  expires_at: string;
  options: Record<string, unknown>;
}

export interface PasskeyStepUpStartResponse {
  challenge_id: string;
  approval_id: string;
  sandbox_id?: string | null;
  expires_at: string;
  options: Record<string, unknown>;
}

export interface ApprovalLease {
  lease_id: string;
  sandbox_id: string;
  org_id: string;
  rule_id: string;
  host: string;
  method: string;
  path_prefix: string;
  duration_secs: number;
  created_at: string;
  expires_at: string;
  granted_by: string;
  passkey_verified: boolean;
  passkey_id?: string | null;
  approval_id?: string | null;
  revoked_at?: string | null;
  revoked_by?: string | null;
  active: boolean;
  remaining_secs: number;
}

export interface GitPushRule {
  id?: string;
  domain: string;
  repo_prefix?: string;
  allow_ref_prefixes?: string[];
  protected_refs?: string[];
  require_approval_on_protected?: boolean;
  require_approval_on_delete?: boolean;
  approval_timeout_secs?: number;
  approval_hibernate_after_secs?: number;
  approval_webhook_url?: string;
}

export interface PostgresProxyRule {
  id?: string;
  host_alias?: string;
  listen_port?: number;
  upstream_host: string;
  upstream_port?: number;
  upstream_database?: string;
  upstream_user?: string;
  upstream_password?: string;
  upstream_tls?: boolean;
  dummy_user?: string;
  dummy_password?: string;
  mode?: "read_only" | "approve_writes" | "approve_destructive" | string;
  approval_timeout_secs?: number;
  approval_hibernate_after_secs?: number;
  approval_webhook_url?: string;
}

export interface SshProxyRule {
  id?: string;
  host_alias?: string;
  listen_port?: number;
  upstream_host: string;
  upstream_port?: number;
  upstream_user?: string;
  credential_value?: string;
  dummy_user?: string;
  upstream_host_key_sha256?: string;
  allow_commands?: string[];
  allow_ref_prefixes?: string[];
  protected_refs?: string[];
  require_approval_on_protected?: boolean;
  require_approval_on_delete?: boolean;
  require_approval_on_unknown_cmd?: boolean;
  approval_timeout_secs?: number;
  approval_hibernate_after_secs?: number;
  approval_webhook_url?: string;
}

export interface RedisProxyRule {
  id?: string;
  host_alias?: string;
  listen_port?: number;
  upstream_host: string;
  upstream_port?: number;
  upstream_username?: string;
  upstream_password?: string;
  upstream_tls?: boolean;
  upstream_db?: number;
  dummy_password?: string;
  mode?: "read_only" | "approve_writes" | "approve_destructive" | string;
  allow_key_prefixes?: string[];
  approval_timeout_secs?: number;
  approval_hibernate_after_secs?: number;
  approval_webhook_url?: string;
}

export interface MySqlProxyRule {
  id?: string;
  host_alias?: string;
  listen_port?: number;
  upstream_host: string;
  upstream_port?: number;
  upstream_database?: string;
  upstream_user: string;
  upstream_password: string;
  upstream_tls?: boolean;
  dummy_user?: string;
  dummy_password?: string;
  mode?: "read_only" | "approve_writes" | "approve_destructive" | string;
  approval_timeout_secs?: number;
  approval_hibernate_after_secs?: number;
  approval_webhook_url?: string;
}

export interface MongoProxyRule {
  id?: string;
  host_alias?: string;
  listen_port?: number;
  upstream_host: string;
  upstream_port?: number;
  upstream_database?: string;
  auth_source?: string;
  upstream_user: string;
  upstream_password: string;
  upstream_tls?: boolean;
  dummy_user?: string;
  dummy_password?: string;
  mode?: "read_only" | "approve_writes" | "approve_destructive" | string;
  approval_timeout_secs?: number;
  approval_hibernate_after_secs?: number;
  approval_webhook_url?: string;
}

export interface KafkaProxyRule {
  id?: string;
  host_alias?: string;
  listen_port?: number;
  upstream_host: string;
  upstream_port?: number;
  sasl_mechanism?: "PLAIN" | "SCRAM-SHA-256" | "SCRAM-SHA-512" | "NONE" | string;
  sasl_username?: string;
  sasl_password?: string;
  upstream_tls?: boolean;
  dummy_username?: string;
  dummy_password?: string;
  mode?: "read_only" | "approve_writes" | "approve_destructive" | string;
  allow_topics?: string[];
  approval_timeout_secs?: number;
  approval_hibernate_after_secs?: number;
  approval_webhook_url?: string;
}

export interface DoomLoopGuard {
  enabled?: boolean;
  max_spend_usd?: number;
  max_input_tokens?: number;
  max_output_tokens?: number;
  max_repeated_errors?: number;
  max_stalled_turns?: number;
  action?: "hibernate" | "approval_hold" | "block" | string;
  webhook_url?: string;
  freeze_debug_artifact?: boolean;
  llm_domains?: string[];
}

export interface LlmModelUsage {
  model: string;
  turns: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  estimated_spend_usd: number;
}

export interface DoomLoopStatus {
  enabled: boolean;
  triggered: boolean;
  triggered_reason?: string | null;
  triggered_at_unix?: number | null;
  estimated_spend_usd: number;
  group_estimated_spend_usd?: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_cache_read_tokens?: number;
  consecutive_error_count: number;
  stalled_turns: number;
  turn_seq: number;
  action: string;
  handled_at_unix?: number | null;
  by_model?: LlmModelUsage[];
}

export interface EgressDlpPolicy {
  enabled?: boolean;
  action?: "approval_hold" | "block" | string;
  approval_timeout_secs?: number;
  approval_hibernate_after_secs?: number;
  detect_pii?: boolean;
  canaries?: string[];
  exempt_domains?: string[];
  content_shingles?: number[];
  source_volume_ids?: string[];
}

export interface DlpStatus {
  enabled: boolean;
  indexed_shingles: number;
  canary_count: number;
  tier1_blocks: number;
  tier2_blocks: number;
  approval_holds: number;
  last_blocked_reason?: string | null;
  last_blocked_unix?: number | null;
}

export interface EgressVcrPolicy {
  mode?: "off" | "record" | "replay" | string;
  cassette_id?: string;
  domains?: string[];
  on_miss?: "fail" | "passthrough" | "record" | string;
  ignore_headers?: string[];
  max_entries?: number;
  max_body_bytes?: number;
}

export interface VcrStatus {
  mode: string;
  cassette_id: string;
  loaded_entries: number;
  recorded_entries: number;
  replay_hits: number;
  replay_misses: number;
}

export interface VcrEntry {
  seq: number;
  match_key: string;
  method: string;
  host: string;
  path: string;
  query?: string;
  request_body_sha256?: string;
  status_code: number;
  status_reason?: string;
  response_headers?: Array<[string, string]>;
  response_body_b64?: string;
  recorded_at_unix?: number;
  latency_ms?: number;
}

export interface UpstreamProxyConfig {
  url: string;
  username?: string;
  password?: string;
  auth_secret_ref?: string | null;
  bypass_domains?: string[];
  attach_sandbox_id_header?: boolean;
}

export interface TestUpstreamProxyRequest {
  upstream_proxy?: UpstreamProxyConfig;
  timeout_secs?: number;
}

export interface TestUpstreamProxyResponse {
  ok: boolean;
  scheme: string;
  host: string;
  port: number;
  resolved_ip: string;
  latency_ms: number;
  tls_verified: boolean;
  auth_tested: boolean;
}

export interface MintSandboxOidcTokenRequest {
  audience: string;
  ttl_secs?: number;
  grant_id?: string;
}

export interface MintSandboxOidcTokenResponse {
  token: string;
  issuer: string;
  subject: string;
  audience: string;
  kid: string;
  alg: string;
  execution_id: string;
  expires_at_unix: number;
  jwks_uri: string;
}

export interface OidcPublicJwk {
  kty: string;
  use?: string;
  alg?: string;
  kid: string;
  crv?: string;
  x?: string;
  y?: string;
  n?: string;
  e?: string;
}

export interface OidcJwksResponse {
  keys: OidcPublicJwk[];
}

export interface OidcTrustBinding {
  id: string;
  org_id: string;
  name: string;
  issuer: string;
  audience: string;
  jwks_uri?: string | null;
  subject_pattern?: string | null;
  claim_match: Record<string, string>;
  granted_scopes: string[];
  max_ttl_secs: number;
  enabled: boolean;
  created_at_unix: number;
  last_used_at_unix?: number | null;
}

export interface CreateOidcTrustBindingRequest {
  name: string;
  issuer: string;
  audience: string;
  jwks_uri?: string;
  subject_pattern?: string;
  claim_match?: Record<string, string>;
  granted_scopes: string[];
  max_ttl_secs?: number;
}

export interface OidcTokenExchangeRequest {
  binding_id: string;
  token: string;
  ttl_secs?: number;
}

export interface OidcTokenExchangeResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  expires_at_unix: number;
  org_id: string;
  binding_id: string;
  binding_name: string;
  issuer: string;
  subject: string;
  scopes: string[];
}

export interface NetworkPolicy {
  outbound?: OutboundMode;
  inbound?: InboundMode;
  allow_domains?: string[];
  observe_l7_domains?: string[];
  credentials?: CredentialRule[];
  l7_rules?: L7Rule[];
  budgets?: BudgetRule[];
  approvals?: ApprovalRule[];
  git_rules?: GitPushRule[];
  postgres_rules?: PostgresProxyRule[];
  ssh_rules?: SshProxyRule[];
  redis_rules?: RedisProxyRule[];
  mysql_rules?: MySqlProxyRule[];
  mongo_rules?: MongoProxyRule[];
  kafka_rules?: KafkaProxyRule[];
  budget_group_id?: string | null;
  learn_window_secs?: number | null;
  learn_started_unix?: number | null;
  learn_until_unix?: number | null;
  auto_locked_unix?: number | null;
  observed_domains?: string[];
  doom_loop_guard?: DoomLoopGuard | null;
  vcr?: EgressVcrPolicy | null;
  dlp?: EgressDlpPolicy | null;
  upstream_proxy?: UpstreamProxyConfig | null;
}

export interface ObservedDomainEntry {
  domain: string;
  hits: number;
  first_seen_unix: number;
  last_seen_unix: number;
  via_dns: boolean;
  via_tls: boolean;
}

export interface BlockedDomainEntry {
  domain: string;
  hits: number;
  last_blocked_unix: number;
  reason: string;
}

export interface NetworkPolicyObservationResponse {
  sandbox_id: string;
  outbound: OutboundMode | string;
  auto_locked: boolean;
  learn_window_secs?: number | null;
  learn_started_unix?: number | null;
  learn_until_unix?: number | null;
  auto_locked_unix?: number | null;
  allow_domains: string[];
  observed_domains: ObservedDomainEntry[];
  blocked_domains: BlockedDomainEntry[];
  suggested_wildcards: string[];
  recent_egress_trace?: ReceiptEgressTraceEntry[];
  doom_loop_status?: DoomLoopStatus | null;
  vcr_status?: VcrStatus | null;
  dlp_status?: DlpStatus | null;
}

export interface LockNetworkPolicyRequest {
  allow_domains?: string[];
  include_domains?: string[];
  allow_empty?: boolean;
}

export interface LockNetworkPolicyResponse {
  sandbox_id: string;
  outbound: OutboundMode | string;
  allow_domains: string[];
  auto_locked_unix?: number | null;
}

export interface AllowNetworkPolicyDomainResponse {
  sandbox_id: string;
  outbound: OutboundMode | string;
  auto_locked?: boolean;
  learn_window_secs?: number | null;
  learn_started_unix?: number | null;
  learn_until_unix?: number | null;
  auto_locked_unix?: number | null;
  domain: string;
  allow_domains: string[];
  observed_domains?: ObservedDomainEntry[];
  blocked_domains?: BlockedDomainEntry[];
  suggested_wildcards?: string[];
  consolidated_count?: number;
}

export interface RelearnNetworkPolicyRequest {
  window_secs?: number;
  keep_allow_domains?: boolean;
}

export interface RelearnNetworkPolicyResponse {
  sandbox_id: string;
  outbound: OutboundMode | string;
  learn_window_secs?: number | null;
  allow_domains: string[];
}

export interface VolumeMountSpec {
  volume: string;
  revision?: string;
  mount_path: string;
  read_only?: boolean;
}

export interface SandboxAttachedVolume {
  volume_id: string;
  volume_slug: string;
  revision: string;
  mount_path: string;
  read_only: boolean;
  volume_index: number;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
}

export interface WsTicketResponse {
  ticket: string;
  expires_in_secs: number;
  ws_url: string;
}

export interface SecretFileSpec {
  path: string;
  content?: string;
  content_base64?: string;
  mode?: number;
}

export interface SecretFileView {
  path: string;
  mode: number;
  /** Always `true`: secret file contents are never returned after write. */
  redacted: boolean;
}

export type TtlAction = "stop" | "hibernate" | "destroy";

export type RunState =
  | "running"
  | "exited"
  | "cancelled"
  | "timed_out"
  | "failed"
  | "host_lost";

export interface SandboxSecretAttachObject {
  /** Vault secret name in the active organization. */
  name: string;
  /** Optional guest environment variable name (defaults to secret name with hyphens replaced by underscores). */
  env?: string;
  /** Optional outbound HTTP header name (omitted matches standard authentication headers). */
  header?: string;
  /** Optional subset of the vault secret's allowed_domains (broadening is rejected by the API). */
  domains?: string[];
}

export type SandboxSecretAttachSpec = string | SandboxSecretAttachObject;

export interface CreateSandboxRequest {
  name?: string;
  size?: SandboxSize;
  region?: string;
  nested_kvm?: boolean;
  from_snapshot?: string;
  template?: string;
  environment?: string;
  third_party?: boolean;
  idle_hibernate_secs?: number;
  hard_ttl_secs?: number;
  ttl_action?: TtlAction;
  pre_hibernate_grace_secs?: number;
  pre_delete_grace_secs?: number;
  env_vars?: Record<string, string>;
  /** Optional org vault secrets to attach server-side with random 256-bit guest placeholders. */
  secrets?: SandboxSecretAttachSpec[];
  /** Optional one-flag managed credential packs (e.g. `["github:ro", "npm:ro", "oci:ro"]`). */
  credential_packs?: string[];
  secret_files?: SecretFileSpec[];
  setup_script?: string;
  ssh_authorized_keys?: string[];
  network_policy?: NetworkPolicy;
  max_llm_spend_usd?: number;
  max_compute_cost_usd?: number;
  compute_cost_action?: "hibernate" | "stop";
  vlan?: string;
  volumes?: VolumeMountSpec[];
  rewind_buffer_size?: number;
  auto_checkpoint_on_exec?: boolean;
  /** Zero-retention ephemeral mode: auto-destroys on stop or idle timeout and skips persistent storage quotas. */
  ephemeral?: boolean;
  /** Optional per-org unique sandbox slug ([a-zA-Z0-9._-]{1,64}) for idempotent named lookup. */
  external_id?: string;
  /** Conflict policy when external_id already exists in the org. */
  on_conflict?: SandboxConflictPolicy;
  /** Optional advance warning lead time in seconds before hard_ttl_secs or idle_hibernate_secs triggers a webhook. */
  ttl_warning_secs?: number;
  /** Optional opt-in auto-delete retention timer in seconds while hibernated (60 to 31536000; 0 clears to indefinite). */
  sleep_ttl_secs?: number;
  /** Optional indexed key-value labels (up to 32 entries) for filtering and cost attribution. */
  labels?: Record<string, string>;
  /** Caller-generated idempotency key (sent via `Idempotency-Key` header; 24h retention). */
  idempotency_key?: string;
}

export interface PutNamedSandboxRequest extends Omit<CreateSandboxRequest, "on_conflict" | "idempotency_key"> {
  /** Automatically hot-wake an existing hibernated sandbox (default: true). */
  auto_wake?: boolean;
}

export interface NamedSandboxResult {
  sandbox: Sandbox;
  created: boolean;
  woken: boolean;
  wake_ms: number;
}

export interface OtelExporterConfig {
  configured: boolean;
  enabled: boolean;
  endpoint_url: string;
  header_keys: string[];
  headers_preview: Record<string, string>;
  auth_secret_ref?: string | null;
  include_events: string[];
  available_events: string[];
  plan_eligible: boolean;
  exported_count: number;
  dropped_count: number;
  last_exported_at?: string | null;
  last_error?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface SetOtelConfigRequest {
  enabled: boolean;
  endpoint_url: string;
  headers?: Record<string, string>;
  auth_secret_ref?: string | null;
  include_events?: string[];
}

export interface DeleteOtelConfigResponse {
  deleted: boolean;
}

export interface OtelTestResult {
  delivered: boolean;
  endpoint_url: string;
  http_status?: number | null;
  latency_ms: number;
  trace_id: string;
  span_id: string;
  error?: string | null;
}

export interface ParsedTraceparent {
  version: "00";
  traceId: string;
  spanId: string;
  traceFlags: string;
}

export interface Ring0SpanRecord {
  name: string;
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  traceparent: string;
  startTimeMs: number;
  endTimeMs: number;
  attributes: Record<string, string | number | boolean>;
  status: "ok" | "error";
  error?: string;
}

export interface Ring0OtelSpanLike {
  setAttribute?(key: string, value: string | number | boolean): unknown;
  setStatus?(status: { code: number; message?: string }): unknown;
  recordException?(err: unknown): unknown;
  spanContext?(): { traceId: string; spanId: string; traceFlags?: number };
  end?(): void;
}

export interface Ring0OtelTracerLike {
  startSpan?(
    name: string,
    options?: { attributes?: Record<string, string | number | boolean> },
  ): Ring0OtelSpanLike;
  onSpan?(span: Ring0SpanRecord): void;
}

export type Ring0TracerHook = Ring0OtelTracerLike | ((span: Ring0SpanRecord) => void);

export interface UpdateSandboxRequest {
  name?: string;
  idle_hibernate_secs?: number;
  hard_ttl_secs?: number;
  ttl_action?: TtlAction;
  max_compute_cost_usd?: number | null;
  compute_cost_action?: "hibernate" | "stop";
  pre_hibernate_grace_secs?: number;
  pre_delete_grace_secs?: number;
  ttl_warning_secs?: number;
  /** Updated opt-in auto-delete retention timer in seconds while hibernated (0 clears to indefinite; 60 to 31536000). */
  sleep_ttl_secs?: number;
  /** Replaces the sandbox key-value labels when provided (pass `{}` to clear all labels). */
  labels?: Record<string, string>;
}

export interface KeepAwakeLease {
  sandbox_id: string;
  active: boolean;
  keep_awake_until_unix?: number | null;
  remaining_secs: number;
  duration_secs?: number;
}

export interface SandboxTimelineEvent {
  id: string;
  org_id?: string;
  sandbox_id: string;
  event_type: string;
  state: string;
  reason?: string | null;
  cost_nanodollars: number;
  cost_usd: number;
  billed_running_secs: number;
  details?: Record<string, unknown>;
  ts_unix: number;
  created_at: string;
}

export interface SandboxTimelineQuery {
  since?: number;
  until?: number;
  limit?: number;
  cursor?: string;
}

export interface SandboxTimelineResponse {
  sandbox_id: string;
  termination_reason?: string | null;
  boot_failure_tail?: string | null;
  events: SandboxTimelineEvent[];
  total: number;
  limit: number;
  has_more: boolean;
  next_cursor?: string | null;
}

export interface DocsAskRequest {
  query: string;
  limit?: number;
}

export interface DocsAskResultItem {
  title: string;
  section: string;
  score: number;
  snippet: string;
  canonical_url: string;
  markdown_url: string;
  source: string;
}

export interface DocsAskResponse {
  query: string;
  answer: string;
  results: DocsAskResultItem[];
  index_sections: number;
  llms_full_url: string;
}

export interface ResizeSandboxRequest {
  size: SandboxSize;
}

export interface ResizeSandboxResponse {
  sandbox: Sandbox;
  previous_size: SandboxSize;
  size: SandboxSize;
  vcpus: number;
  memory_mib: number;
  disk_gib: number;
  resized_live: boolean;
  restarted: boolean;
  disk_expanded: boolean;
  detail: string;
}

export interface ListSandboxesOptions {
  /** Filter sandboxes by lifecycle state (creating, running, hibernated, stopped, error). */
  state?: SandboxState | string;
  /** Filter sandboxes by compute size tier (micro, small, default, large, xlarge). */
  size?: SandboxSize | string;
  /** Filter sandboxes by case-insensitive substring match against sandbox name (max 128 chars). */
  name?: string;
  /** Filter sandboxes by exact `key:value` label match (single string or array of `key:value` strings). */
  label?: string | string[];
  /** Convenience map of key-value label filters (converted to repeated `label=key:value` query params). */
  labels?: Record<string, string>;
  /** Filter sandboxes carrying this label key (combined with `label_value` for exact match). */
  label_key?: string;
  /** Exact label value paired with `label_key`. */
  label_value?: string;
  /** Maximum number of matching sandboxes to return (1 to 500). */
  limit?: number;
  /** Number of matching sandboxes to skip before returning results. */
  offset?: number;
}

export interface RecoverSandboxRequest {
  snapshot_id: string;
  name?: string;
  idempotency_key?: string;
}

export interface Sandbox {
  id: string;
  name?: string;
  size: SandboxSize;
  region: string;
  state: SandboxState;
  nested_kvm: boolean;
  generation: number;
  node_id: string;
  guest_ip?: string;
  ssh_command: string;
  ssh_endpoint?: string;
  preview_base_url: string;
  idle_hibernate_secs: number;
  hard_ttl_secs: number;
  ttl_action?: TtlAction;
  pre_hibernate_grace_secs?: number;
  pre_delete_grace_secs?: number;
  cost_usd?: number;
  network_policy?: NetworkPolicy | null;
  vlan_id?: string | null;
  vlan_slug?: string | null;
  vlan_ip?: string | null;
  internal_dns?: string | null;
  attached_volumes?: SandboxAttachedVolume[];
  rewind_buffer_size?: number;
  auto_checkpoint_on_exec?: boolean;
  doom_loop_status?: DoomLoopStatus | null;
  deletion_protection?: boolean;
  max_compute_cost_usd?: number | null;
  compute_cost_action?: "hibernate" | "stop" | null;
  keep_awake_until_unix?: number | null;
  termination_reason?: string | null;
  boot_failure_tail?: string | null;
  ephemeral?: boolean;
  external_id?: string | null;
  ttl_warning_secs?: number | null;
  sleep_ttl_secs?: number | null;
  sleep_expires_at_unix?: number | null;
  labels?: Record<string, string>;
  preview_ports?: PreviewPortView[];
  last_state_change_unix: number;
  created_at: string;
}

export interface ProcessMetric {
  pid: number;
  name: string;
  cpu_pct: number;
  ram_mb: number;
}

export interface SandboxMetricPoint {
  ts: number;
  cpu_pct: number;
  ram_used_mib: number;
  ram_total_mib: number;
  disk_used_gib: number;
  disk_total_gib: number;
  io_read_kbps: number;
  io_write_kbps: number;
}

export interface SandboxMetricSample {
  sampled_at: number;
  cpu_pct: number;
  ram_used_mib: number;
  ram_total_mib: number;
  disk_used_gib: number;
  disk_total_gib: number;
  io_read_kbps: number;
  io_write_kbps: number;
  top_processes: ProcessMetric[];
}

export interface SandboxMetricsQuery {
  range?: SandboxMetricsRange;
}

export interface SandboxMetricsResponse {
  sandbox_id: string;
  range: SandboxMetricsRange;
  points: SandboxMetricPoint[];
  top_processes: ProcessMetric[];
  latest: SandboxMetricSample | null;
}

export type RightSizingRecommendation =
  | "downsize"
  | "optimal"
  | "upsize"
  | "insufficient_data";

export interface ResourceTelemetrySummary {
  sample_count: number;
  sample_duration_secs: number;
  avg_cpu_pct: number;
  p95_cpu_pct: number;
  peak_cpu_pct: number;
  avg_ram_mib: number;
  p95_ram_mib: number;
  peak_ram_mib: number;
  ram_total_mib: number;
  p95_ram_pct: number;
  peak_ram_pct: number;
  oom_kills: number;
  first_sampled_at?: number | null;
  last_sampled_at?: number | null;
}

export interface RightSizingTierSpec {
  size: SandboxSize;
  vcpus: number;
  memory_mib: number;
  disk_gib: number;
  hourly_usd: number;
  monthly_usd: number;
}

export interface RightSizingResizeAction {
  method: string;
  path: string;
  target_size: SandboxSize;
  cli_command: string;
}

export interface RightSizingAdvice {
  target_kind: string;
  target_id: string;
  range?: string | null;
  recommendation: RightSizingRecommendation;
  confidence: string;
  current_size: SandboxSize;
  recommended_size: SandboxSize;
  current_spec: RightSizingTierSpec;
  recommended_spec: RightSizingTierSpec;
  plan_allows_recommended: boolean;
  min_samples_required: number;
  telemetry: ResourceTelemetrySummary;
  estimated_hourly_savings_usd: number;
  estimated_monthly_savings_usd: number;
  estimated_hourly_cost_delta_usd: number;
  estimated_monthly_cost_delta_usd: number;
  savings_pct: number;
  vcpu_delta: number;
  memory_mib_delta: number;
  per_job_estimated_savings_usd?: number | null;
  reasons: string[];
  resize_action?: RightSizingResizeAction | null;
  gha_label_hint?: string | null;
}

export interface DebugGhaJobRequest {
  name?: string;
  size?: SandboxSize;
  ttl_secs?: number;
  network_policy?: NetworkPolicy;
  include_snapshot?: boolean;
  race_count?: number;
}

export interface GhaJobVerificationInfo {
  repo_full_name: string;
  github_job_id: number;
  github_run_id?: number | null;
  head_sha?: string | null;
  head_branch?: string | null;
  github_html_url?: string | null;
  rerun_failed_jobs_api_path?: string | null;
  rerun_failed_jobs_cli_hint?: string | null;
  poll_job_api_path: string;
}

export interface DebugGhaJobResponse {
  sandbox: Sandbox;
  sandboxes: Sandbox[];
  job_id: string;
  github_job_id: number;
  github_run_id?: number | null;
  repo_full_name: string;
  head_sha?: string | null;
  head_branch?: string | null;
  workflow_name?: string | null;
  job_name?: string | null;
  size: SandboxSize;
  ttl_secs: number;
  race_count: number;
  secret_free: boolean;
  snapshot_used?: string | null;
  debug_artifact_id?: string | null;
  debug_receipt_id?: string | null;
  debug_metadata_path: string;
  repro_script_path: string;
  ssh_command?: string | null;
  verification: GhaJobVerificationInfo;
}

export interface HibernateRequest {
  archive?: boolean;
  upload_to_r2?: boolean;
  /** Optional override for hibernated retention auto-delete timer in seconds (0 clears to indefinite). */
  sleep_ttl_secs?: number;
}

export interface HibernateResponse {
  sandbox: Sandbox;
  snapshot_id: string;
  snapshot_ms: number;
  local_nvme_mib: number;
  r2_zstd_mib: number;
}

export interface WakeRequest {
  reason?: WakeReason;
  reboot?: boolean;
}

export interface WakeResponse {
  sandbox: Sandbox;
  wake_ms: number;
  generation: number;
  rebooted?: boolean;
}

export interface ForkRequest {
  name?: string;
  mode?: ForkMode;
  network_policy?: NetworkPolicy;
  from_checkpoint_id?: string;
  /** Zero-retention ephemeral mode for the forked child (default: false; promotes ephemeral source when false). */
  ephemeral?: boolean;
  /** Optional auto-delete retention timer in seconds while hibernated (0 clears to indefinite; omit to inherit from source). */
  sleep_ttl_secs?: number;
  /** Optional key-value label overrides merged onto inherited source sandbox labels. */
  labels?: Record<string, string>;
  /** Caller-generated idempotency key (sent via `Idempotency-Key` header; 24h retention). */
  idempotency_key?: string;
}

export interface StopRequest {
  take_final_snapshot?: boolean;
}

export interface StopResponse {
  sandbox: Sandbox;
  snapshot_id: string;
  destroyed?: boolean;
}

export interface ExecRequest {
  cmd: string;
  cwd?: string;
  env?: Record<string, string>;
  timeout_secs?: number;
  stdin?: string;
  max_output_bytes?: number;
  /** Caller-generated idempotency key (sent via `Idempotency-Key` header; 24h retention). */
  idempotency_key?: string;
}

export interface StartRunRequest {
  cmd: string;
  cwd?: string;
  env?: Record<string, string>;
  timeout_secs?: number;
  max_output_bytes?: number;
  freeze_on_failure?: boolean;
  freeze_ttl_hours?: number;
  /** Optional HTTPS webhook URL invoked when the run exits (`run.completed` / `run.failed`). */
  callback_url?: string;
  /** Optional HMAC signing secret or `vault:<name>` reference for `callback_url`. */
  callback_secret?: string;
  /** Caller-generated idempotency key (sent via `Idempotency-Key` header; 24h retention). */
  idempotency_key?: string;
}

export interface WaitRunOptions {
  /** Maximum seconds to block waiting for run completion (1..=120, default 30). */
  timeout_secs?: number;
}

export interface RunStatus {
  run_id: string;
  sandbox_id: string;
  cmd: string;
  cwd: string;
  state: RunState;
  exit_code: number | null;
  started_at_unix: number;
  finished_at_unix: number | null;
  duration_ms: number;
  total_bytes: number;
  retained_from_offset: number;
  truncated: boolean;
  error: string | null;
  output_retention_bytes: number;
  output_retention_secs: number;
  idempotency_retention_secs?: number;
  freeze_on_failure?: boolean;
  freeze_ttl_hours?: number;
  debug_receipt_id?: string | null;
  debug_artifact_id?: string | null;
  callback_url?: string | null;
}

export interface RunOutputChunk {
  offset: number;
  end_offset: number;
  stream: "stdout" | "stderr";
  data: string;
  data_base64: string;
}

export interface RunOutputGap {
  from_offset: number;
  to_offset: number;
  missing_bytes: number;
  reason: string;
}

export interface ReadRunOutputOptions {
  offset?: number;
  limit?: number;
  wait_ms?: number;
}

export interface ReadRunOutputResponse {
  run: RunStatus;
  chunks: RunOutputChunk[];
  requested_offset: number;
  next_offset: number;
  retained_from_offset: number;
  gap: RunOutputGap | null;
  done: boolean;
}

export interface PreviewTokenRequest {
  port?: number;
  ttl_secs?: number;
}

export interface PreviewTokenResponse {
  sandbox_id: string;
  port: number;
  token: string;
  url: string;
  expires_at_unix: number;
}

export type PreviewPortAuthMode = "private" | "password" | "key" | "public_webhook";

export interface PreviewPortPolicyInput {
  port: number;
  auth_mode: PreviewPortAuthMode;
  password?: string;
  key?: string;
  rotate_key?: boolean;
  webhook_signature_header?: string;
  webhook_signature_prefix?: string;
  webhook_secret_ref?: string;
  label?: string;
}

export interface PreviewPortView {
  port: number;
  auth_mode: PreviewPortAuthMode;
  has_password: boolean;
  has_key: boolean;
  key_prefix?: string;
  webhook_signature_header?: string;
  webhook_signature_prefix?: string;
  webhook_secret_ref?: string;
  label?: string;
  preview_url: string;
  updated_at_unix: number;
}

export interface CreatedPreviewPortKey {
  port: number;
  key: string;
  key_prefix: string;
}

export interface PreviewPortsResponse {
  sandbox_id: string;
  preview_ports: PreviewPortView[];
}

export interface SetPreviewPortsResponse {
  sandbox_id: string;
  preview_ports: PreviewPortView[];
  created_keys: CreatedPreviewPortKey[];
}

export interface DeletePreviewPortResponse {
  sandbox_id: string;
  deleted_port: number;
  preview_ports: PreviewPortView[];
}

export interface ExecResponse {
  exit_code: number;
  stdout: string;
  stderr: string;
  duration_ms: number;
  truncated: boolean;
  /**
   * True when the command ran past `timeout_secs` and was killed. `exit_code` is then 124 and
   * `stdout`/`stderr` hold the output written before the kill.
   */
  timed_out: boolean;
}

export interface ReadFileOptions {
  max_bytes?: number;
  raw?: boolean;
}

export interface ReadFileResponse {
  path: string;
  mode: number;
  size_bytes: number;
  content_base64: string;
  content_utf8: string | null;
}

export interface WriteFileRequest {
  path: string;
  content?: string | Uint8Array | ArrayBuffer;
  content_base64?: string;
  mode?: number;
}

export interface WriteFileOptions {
  content_base64?: string;
  mode?: number;
}

export interface WriteFileResponse {
  path: string;
  bytes_written: number;
}

export interface UpdateNetworkPolicyResponse {
  applied: boolean;
}

export interface PendingApproval {
  approval_id: string;
  sandbox_id: string;
  sandbox_name?: string | null;
  rule_id: string;
  method: string;
  domain: string;
  path: string;
  created_unix: number;
  hibernate_after_secs?: number;
  hibernated?: boolean;
  require_passkey?: boolean;
  allowed_lease_durations?: ApprovalLeaseDuration[];
}

export interface ResolveApprovalRequest {
  approved: boolean;
  reason?: string;
  lease_duration?: ApprovalLeaseDuration;
  passkey_assertion?: PasskeyAssertion;
}

export interface ResolveApprovalResponse {
  resolved: boolean;
  approval_id: string;
  approved: boolean;
  woke_sandbox?: boolean;
  wake_ms?: number;
  passkey_verified?: boolean;
  passkey_id?: string;
  lease_duration?: ApprovalLeaseDuration | string;
  lease?: ApprovalLease;
}

export interface BrowserStartRequest {
  width?: number;
  height?: number;
  fps?: number;
  profile_dir?: string;
  url?: string;
}

export interface BrowserStartResponse {
  sandbox_id: string;
  websocket_port: number;
  cdp_port: number;
  display: string;
  profile_dir?: string;
  browser_url?: string;
}

export interface BrowserStopResponse {
  stopped: boolean;
}

export interface DesktopRecordStartRequest {
  target?: DesktopRecordTarget;
  fps?: number;
  output_path?: string;
}

export interface DesktopRecordStartResponse {
  sandbox_id: string;
  recording: boolean;
  target: DesktopRecordTarget;
  display: string;
  output_path: string;
  fps: number;
  width: number;
  height: number;
  started_unix: number;
}

export interface DesktopRecordStopResponse {
  sandbox_id: string;
  stopped: boolean;
  target: DesktopRecordTarget;
  output_path: string;
  size_bytes: number;
  duration_ms: number;
}

export interface DesktopRecordStatusResponse {
  sandbox_id: string;
  recording: boolean;
  target: DesktopRecordTarget;
  display: string;
  output_path: string;
  fps: number;
  started_unix: number;
  duration_ms: number;
  size_bytes: number;
}

export interface DesktopStartRequest {
  width?: number;
  height?: number;
  fps?: number;
}

export interface DesktopStartResponse {
  sandbox_id: string;
  websocket_port: number;
  display: string;
  viewer_url: string;
}

export interface DesktopStopResponse {
  stopped: boolean;
}

export interface DesktopScreenshotOptions {
  format?: ScreenshotFormat;
  raw?: boolean;
}

export interface DesktopScreenshotResponse {
  format: string;
  duration_ms: number;
  bytes: number;
  image_base64: string;
}

export type DesktopInputTarget = "desktop" | "browser";

export type DesktopModifier =
  | "ctrl"
  | "alt"
  | "shift"
  | "super"
  | "cmd"
  | (string & {});

export type DesktopInputAction =
  | { action: "mouse_move"; x: number; y: number; target?: DesktopInputTarget }
  | {
      action: "mouse_click";
      x: number;
      y: number;
      button?: number;
      count?: number;
      modifiers?: DesktopModifier[];
      target?: DesktopInputTarget;
    }
  | {
      action: "double_click";
      x: number;
      y: number;
      button?: number;
      modifiers?: DesktopModifier[];
      target?: DesktopInputTarget;
    }
  | {
      action: "mouse_down";
      x?: number;
      y?: number;
      button?: number;
      target?: DesktopInputTarget;
    }
  | {
      action: "mouse_up";
      x?: number;
      y?: number;
      button?: number;
      target?: DesktopInputTarget;
    }
  | {
      action: "mouse_drag";
      x: number;
      y: number;
      end_x: number;
      end_y: number;
      button?: number;
      steps?: number;
      modifiers?: DesktopModifier[];
      target?: DesktopInputTarget;
    }
  | { action: "type_text"; text: string; target?: DesktopInputTarget }
  | { action: "key_press"; key: string; target?: DesktopInputTarget }
  | { action: "key_down"; key: string; target?: DesktopInputTarget }
  | { action: "key_up"; key: string; target?: DesktopInputTarget }
  | {
      action: "scroll";
      x: number;
      y: number;
      delta_y?: number;
      delta_x?: number;
      modifiers?: DesktopModifier[];
      target?: DesktopInputTarget;
    };

export interface DesktopMouseClickOptions {
  x: number;
  y: number;
  button?: number;
  count?: number;
  modifiers?: DesktopModifier[];
  target?: DesktopInputTarget;
}

export interface DesktopDoubleClickOptions {
  x: number;
  y: number;
  button?: number;
  modifiers?: DesktopModifier[];
  target?: DesktopInputTarget;
}

export interface DesktopMouseHoldOptions {
  x?: number;
  y?: number;
  button?: number;
  target?: DesktopInputTarget;
}

export interface DesktopMouseDragOptions {
  x: number;
  y: number;
  endX?: number;
  endY?: number;
  end_x?: number;
  end_y?: number;
  button?: number;
  steps?: number;
  modifiers?: DesktopModifier[];
  target?: DesktopInputTarget;
}

export interface DesktopKeyHoldOptions {
  target?: DesktopInputTarget;
}

export interface DesktopScrollOptions {
  x: number;
  y: number;
  deltaY?: number;
  deltaX?: number;
  delta_y?: number;
  delta_x?: number;
  modifiers?: DesktopModifier[];
  target?: DesktopInputTarget;
}

export interface DesktopInputResponse {
  duration_ms: number;
  held_buttons?: number[];
  held_keys?: string[];
}

export interface CreateSnapshotRequest {
  label?: string;
  archive?: boolean;
  upload_to_r2?: boolean;
}

export interface SnapshotRecord {
  snapshot_id: string;
  sandbox_id: string;
  label: string;
  delta_mib: number;
  uploaded_to_r2: boolean;
  created_at: string;
}

export interface CreateScheduleRequest {
  interval_secs: number;
  cmd: string;
  rehibernate_after?: boolean;
}

export interface ScheduleRecord {
  id: string;
  sandbox_id: string;
  interval_secs: number;
  cmd: string;
  rehibernate_after: boolean;
  enabled: boolean;
  created_at: string;
  last_run_unix: number | null;
  next_run_unix: number;
  last_exit_code: number | null;
  last_output: string | null;
  run_count: number;
}

export interface SandboxUsage {
  sandbox_id: string;
  name: string | null;
  size: SandboxSize;
  state: SandboxState;
  running_secs: number;
  cost_usd: number;
  rate_usd_per_hr: number;
  labels?: Record<string, string>;
}

export interface BillingUsageOptions {
  /** Inclusive start timestamp (RFC 3339, YYYY-MM-DD, or unix seconds). Defaults to 30 days before `to`. */
  from?: string | number;
  /** Inclusive end timestamp (RFC 3339, YYYY-MM-DD, or unix seconds). Defaults to now. */
  to?: string | number;
  /** Aggregation dimension: `sandbox` (default), `size`, or `label:<key>`. */
  group_by?: string;
  /** Exact `key:value` label filter (single string or repeatable array). */
  label?: string | string[];
  /** Convenience map of exact key-value label filters. */
  labels?: Record<string, string>;
  /** Filter records carrying this label key (optionally paired with `label_value`). */
  label_key?: string;
  /** Exact label value paired with `label_key`. */
  label_value?: string;
  /** Restrict report to one sandbox ID (active or deleted). */
  sandbox_id?: string;
  /** Include destroyed sandboxes in totals and breakdowns (default: true). */
  include_deleted?: boolean;
  /** Maximum number of grouped rows to return (1 to 500; default: 50). */
  limit?: number;
}

export interface SandboxUsageDetail {
  sandbox_id: string;
  org_id: string;
  sandbox_name?: string | null;
  size: SandboxSize;
  region: string;
  state: SandboxState | "destroyed" | string;
  deleted: boolean;
  labels: Record<string, string>;
  created_at: string;
  destroyed_at?: string | null;
  updated_at: string;
  running_secs: number;
  compute_cost_nanodollars: number;
  compute_cost_usd: number;
  llm_spend_microdollars: number;
  llm_cost_usd: number;
  total_cost_usd: number;
  llm_input_tokens: number;
  llm_output_tokens: number;
  llm_cache_read_tokens: number;
  llm_requests: number;
  llm_spend_by_model_usd: Record<string, number>;
  retention_days: number;
}

export interface BillingUsageGroupRow {
  key: string;
  sandbox_count: number;
  active_sandbox_count: number;
  deleted_sandbox_count: number;
  running_secs: number;
  compute_cost_nanodollars: number;
  compute_cost_usd: number;
  llm_spend_microdollars: number;
  llm_cost_usd: number;
  total_cost_usd: number;
  llm_input_tokens: number;
  llm_output_tokens: number;
  llm_cache_read_tokens: number;
  sandbox_id?: string | null;
  sandbox_name?: string | null;
  size?: SandboxSize | null;
  state?: string | null;
  deleted?: boolean | null;
  labels?: Record<string, string> | null;
  created_at?: string | null;
  destroyed_at?: string | null;
}

export interface BillingUsageReport {
  org_id: string;
  from: string;
  to: string;
  from_unix: number;
  to_unix: number;
  group_by: string;
  retention_days: number;
  sandbox_count: number;
  active_sandbox_count: number;
  deleted_sandbox_count: number;
  total_running_secs: number;
  total_compute_cost_nanodollars: number;
  total_compute_cost_usd: number;
  total_llm_spend_microdollars: number;
  total_llm_cost_usd: number;
  total_cost_usd: number;
  total_llm_input_tokens: number;
  total_llm_output_tokens: number;
  total_llm_cache_read_tokens: number;
  groups: BillingUsageGroupRow[];
  top_spenders: SandboxUsageDetail[];
  available_label_keys: string[];
}

export interface LedgerEntry {
  timestamp_unix: number;
  sandbox_id: string;
  size: SandboxSize;
  running_secs: number;
  cost_usd: number;
  reason: string;
}

export type SubscriptionPlan = "indie" | "pro" | "scale";
/** The legacy value "free" identifies accounts without a subscription. */
export type PlanTier = "free" | SubscriptionPlan;

export interface PlanView {
  id: SubscriptionPlan;
  name: string;
  monthly_price_usd: number;
  included_credits_usd: number;
  credits_recurring: boolean;
  max_concurrent_sandboxes: number;
  max_stored_sandboxes: number;
  max_active_vcpus?: number | null;
  max_active_ram_mib?: number | null;
  max_size: SandboxSize;
  allow_xlarge: boolean;
  allowed_sizes: SandboxSize[];
  max_manual_snapshots: number;
  max_snapshot_storage_mib: number;
  max_volumes: number;
  max_volume_size_gib: number;
  max_volume_total_gib: number;
  max_rewind_checkpoints: number;
  max_forensic_storage_mib: number;
  max_debug_artifacts: number;
  max_debug_artifact_ttl_hours: number;
  max_vcr_cassettes: number;
  max_vcr_storage_mib: number;
  max_custom_templates: number;
  max_custom_warm_pool_vms: number;
  max_sleeping_storage_mib: number;
  audit_retention_days: number;
  idle_cleanup_days?: number | null;
  shared_slack_support?: boolean;
}

export interface BillingPlansResponse {
  current_plan: PlanTier;
  plans: PlanView[];
}

export interface BalanceSummary {
  org_id?: string;
  billing_org_id?: string | null;
  billing_org_name?: string | null;
  plan_tier?: PlanTier;
  max_concurrent_sandboxes?: number;
  max_stored_sandboxes?: number;
  max_active_vcpus?: number | null;
  max_active_ram_mib?: number | null;
  active_vcpus?: number;
  active_ram_mib?: number;
  stored_sandboxes?: number;
  forensic_storage_mib?: number;
  vcr_storage_mib?: number;
  sleeping_storage_mib?: number;
  active_debug_artifacts?: number;
  vcr_cassettes_count?: number;
  allow_xlarge?: boolean;
  starting_credits_usd: number;
  granted_credits_usd?: number;
  total_credits_usd?: number;
  spent_usd: number;
  settled_spent_usd: number;
  accrued_unsettled_usd: number;
  remaining_credits_usd: number;
  running_sandboxes: number;
  hibernated_sandboxes: number;
  stopped_sandboxes: number;
  current_burn_rate_usd_per_hr: number;
  total_running_secs: number;
  free_active_secs_this_week?: number;
  free_weekly_limit_secs?: number | null;
  per_sandbox: SandboxUsage[];
  recent_entries: LedgerEntry[];
}

export interface NodeInfo {
  node_id: string;
  region: string;
  total_threads: number;
  allocated_vcpus: number;
  total_ram_mib: number;
  allocated_ram_mib: number;
  zfs_free_gib: number;
  running_sandboxes: number;
  hibernated_sandboxes: number;
  demo_running_sandboxes?: number;
  warm_pool_ready?: number;
  grpc_endpoint: string;
}

export interface SecretView {
  id: string;
  name: string;
  secret_kind?: SecretKind;
  engine_metadata?: Record<string, unknown>;
  description: string;
  allowed_domains: string[];
  value_preview: string;
  version: number;
  last_used_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SecretsListResponse {
  secrets: SecretView[];
}

export interface CreateSecretRequest {
  name: string;
  value: string;
  secret_kind?: SecretKind;
  description?: string;
  allowed_domains?: string[];
}

export interface RotateSecretRequest {
  value?: string;
  secret_kind?: SecretKind;
  description?: string;
  allowed_domains?: string[];
}

export interface ApprovalsListResponse {
  approvals: PendingApproval[];
}

export interface UpsertEnvironmentRequest {
  name?: string;
  repos?: string[];
  env_vars?: Record<string, string>;
  secret_files?: SecretFileSpec[];
  setup_script?: string;
  safe_for_third_parties?: boolean;
  network_policy?: NetworkPolicy;
}

export interface EnvironmentView {
  name: string;
  repos: string[];
  env_vars: Record<string, string>;
  secret_files: SecretFileView[];
  setup_script: string;
  safe_for_third_parties: boolean;
  network_policy?: NetworkPolicy;
  created_at: string;
  updated_at: string;
}

export interface SshKeyView {
  id: string;
  name: string;
  key_type: string;
  fingerprint: string;
  public_key_preview: string;
  created_at: string;
}

export interface SshKeysListResponse {
  ssh_keys: SshKeyView[];
}

export interface AddSshKeyRequest {
  name: string;
  public_key: string;
}

export type WebhookEvent =
  | "ready"
  | "hibernated"
  | "woken"
  | "forked"
  | "resized"
  | "stopped"
  | "destroyed"
  | "approval_required"
  | "doom_loop_triggered"
  | "run.completed"
  | "run.failed"
  | "idle_warning"
  | "ttl_expiring"
  | "alarm.firing"
  | "alarm.resolved";

export interface WebhookView {
  id: string;
  url: string;
  events: Array<WebhookEvent | (string & {})>;
  enabled: boolean;
  secret?: string;
  secret_prefix?: string;
  created_at?: string;
  last_delivery_at?: string | null;
  last_status_code?: number | null;
}

export interface CreateWebhookRequest {
  url: string;
  events: Array<WebhookEvent | (string & {})>;
  enabled?: boolean;
}

export interface WebhookTestResult {
  webhook_id: string;
  delivered: boolean;
  http_status: number | null;
  latency_ms: number;
  error: string | null;
}

export type AlarmStatus = "ok" | "firing" | "pending_grace" | "paused" | "muted" | "disabled";

export type AlarmInstanceState = "pending_grace" | "ok" | "firing" | "paused";

export type AlarmEventType = "firing" | "resolved" | "muted" | "test" | "target_destroyed";

export type AlarmWhenNotRunning = "pause" | "fire_on_unexpected_stop" | "fire";

export type AlarmEmailRecipientMode =
  | "org_owners"
  | "org_admins"
  | "all_members"
  | "selected_members";

export type AlarmTarget =
  | { type: "sandbox"; sandbox_id: string }
  | { type: "labels"; match_labels: Record<string, string> }
  | { type: "org"; exclude_ephemeral?: boolean };

export type AlarmCondition =
  | {
      type: "egress_inactivity";
      window_secs?: number;
      domains?: string[];
      path_prefix?: string | null;
      require_success?: boolean;
    }
  | {
      type: "egress_error_spike";
      window_secs?: number;
      min_requests?: number;
      error_rate_pct?: number;
      domains?: string[];
      path_prefix?: string | null;
    };

export interface AlarmEmailConfig {
  enabled?: boolean;
  recipient_mode?: AlarmEmailRecipientMode;
  member_user_ids?: string[];
}

export interface AlarmChannels {
  email?: AlarmEmailConfig;
  notify_webhooks?: boolean;
  notify_slack?: boolean;
}

export interface AlarmInput {
  name: string;
  description?: string;
  enabled?: boolean;
  target: AlarmTarget;
  condition: AlarmCondition;
  when_not_running?: AlarmWhenNotRunning;
  not_running_grace_secs?: number;
  startup_grace_secs?: number;
  repeat_interval_secs?: number;
  notify_on_resolve?: boolean;
  channels?: AlarmChannels;
}

export type AlarmUpdateInput = Partial<AlarmInput>;

export interface AlarmWarning {
  code: string;
  message: string;
  sandbox_id?: string;
  domain?: string;
}

export interface AlarmInstanceView {
  alarm_id: string;
  sandbox_id: string;
  sandbox_name?: string;
  sandbox_state?: string;
  state: AlarmInstanceState;
  baseline_unix: number;
  last_matching_activity_unix?: number;
  last_error_unix?: number;
  firing_since_unix?: number;
  last_notified_unix?: number;
  not_running_since_unix?: number;
  last_reason?: string;
  last_evaluated_unix: number;
  last_error_rate_pct?: number;
  last_window_requests: number;
  last_window_errors: number;
  updated_at_unix: number;
}

export interface AlarmEventView {
  id: string;
  alarm_id: string;
  sandbox_id?: string;
  sandbox_name?: string;
  event_type: AlarmEventType;
  reason: string;
  summary: string;
  outage_duration_secs?: number;
  channels_notified: string[];
  created_at_unix: number;
}

export interface AlarmView {
  id: string;
  org_id: string;
  name: string;
  description: string;
  enabled: boolean;
  status: AlarmStatus;
  is_muted: boolean;
  muted_until_unix?: number;
  disabled_reason?: string;
  target: AlarmTarget;
  condition: AlarmCondition;
  when_not_running: AlarmWhenNotRunning;
  not_running_grace_secs: number;
  startup_grace_secs: number;
  repeat_interval_secs: number;
  notify_on_resolve: boolean;
  channels: AlarmChannels;
  matched_sandboxes: number;
  firing_sandboxes: number;
  last_matching_activity_unix?: number;
  last_evaluated_unix?: number;
  instances: AlarmInstanceView[];
  warnings: AlarmWarning[];
  created_at_unix: number;
  updated_at_unix: number;
  enabled_at_unix: number;
}

export interface AlarmChannelTestResult {
  channel: string;
  status: string;
  recipients: number;
  detail?: string;
}

export interface AlarmMutationResponse {
  alarm: AlarmView;
  warnings: AlarmWarning[];
}

export interface ListAlarmsOptions {
  sandbox_id?: string;
  status?: AlarmStatus | string;
}

export interface ListAlarmEventsOptions {
  limit?: number;
}

export interface ApiKeyView {
  id: string;
  org_id?: string;
  name: string;
  key_prefix: string;
  key?: string;
  plan?: string;
  scopes?: string[];
  sandbox_ids?: string[] | null;
  parent_key_id?: string | null;
  attenuation_depth?: number;
  is_admin?: boolean;
  active?: boolean;
  created_at?: string;
  expires_at?: string | null;
  expires_at_unix?: number | null;
  revoked_at?: string | null;
  disabled_at?: string | null;
  rotated_at?: string | null;
  previous_key_prefix?: string | null;
  previous_key_expires_at?: string | null;
  request_count?: number;
  previous_key_request_count?: number;
  previous_key_last_used_at?: string | null;
  last_used_at?: string | null;
  auto_scope_mode?: ApiKeyAutoScopeMode;
  auto_scope_window_days?: number | null;
  auto_scope_started_at?: string | null;
  auto_scope_lock_at?: string | null;
  auto_scope_locked_at?: string | null;
  observed_scopes?: string[];
  auto_scope_initial_scopes?: string[];
  last_denied_scope?: string | null;
  last_denied_at?: string | null;
}

export interface ApiKeySelfView {
  id: string;
  org_id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  sandbox_ids?: string[] | null;
  active: boolean;
  created_at: string;
  expires_at?: string | null;
  expires_at_unix?: number | null;
  parent_key_id?: string | null;
  attenuation_depth: number;
  auto_scope_status: ApiKeyAutoScopeMode;
  auto_scope_mode?: ApiKeyAutoScopeMode;
  auto_scope_window_days?: number | null;
  auto_scope_started_at?: string | null;
  auto_scope_lock_at?: string | null;
  auto_scope_locked_at?: string | null;
  observed_scopes?: string[];
}

export interface CreateApiKeyRequest {
  name: string;
  scopes?: string[];
  sandbox_ids?: string[];
  sandboxIds?: string[];
  org_id?: string;
  plan?: string;
  expires_in_days?: number;
  auto_scope_days?: number;
  include_admin_scopes?: boolean;
}

export type AttenuateTtlPreset = "15m" | "1h" | "24h";

export interface AttenuateApiKeyRequest {
  name?: string;
  scopes?: string[];
  sandbox_ids?: string[];
  sandboxIds?: string[];
  expires_in_secs?: number;
  expiresInSecs?: number;
  expires_in_days?: number;
  expiresInDays?: number;
  max_ttl_secs?: number;
  maxTtlSecs?: number;
  ttl_preset?: AttenuateTtlPreset;
  ttlPreset?: AttenuateTtlPreset;
}

export interface UpdateApiKeyScopesRequest {
  scopes?: string[];
  add_scopes?: string[];
  remove_scopes?: string[];
}

export interface RotateApiKeyRequest {
  /** Overlap window in seconds during which the previous secret remains valid (0 = immediate cutover, up to 604800; default 86400). */
  grace_period_secs?: number;
  /** Optional updated expiration in days from now (preserves existing expiration if omitted). */
  expires_in_days?: number;
}

export interface ApiKeyRotatedView {
  id: string;
  org_id: string;
  name: string;
  key: string;
  key_prefix: string;
  previous_key_prefix?: string | null;
  previous_key_expires_at?: string | null;
  grace_period_secs: number;
  rotated_at: string;
  scopes: string[];
  sandbox_ids?: string[] | null;
  active: boolean;
  expires_at?: string | null;
}

export interface UpdateApiKeyRequest {
  /** Set false to immediately pause the key and its attenuated children, or true to re-enable. */
  enabled?: boolean;
  /** Optional updated display label. */
  name?: string;
}

export interface ApiKeyUsageView {
  id: string;
  org_id: string;
  name: string;
  key_prefix: string;
  active: boolean;
  created_at: string;
  expires_at?: string | null;
  revoked_at?: string | null;
  disabled_at?: string | null;
  rotated_at?: string | null;
  previous_key_prefix?: string | null;
  previous_key_expires_at?: string | null;
  request_count: number;
  previous_key_request_count: number;
  last_used_at?: string | null;
  previous_key_last_used_at?: string | null;
  observed_scopes: string[];
  last_denied_scope?: string | null;
  last_denied_at?: string | null;
  recent_audit_events_count: number;
  recent_actions: Record<string, number>;
}

export interface OrgSummaryView {
  id: string;
  slug: string;
  name: string;
  role: string;
  is_primary: boolean;
  is_active: boolean;
  plan_tier: string;
  billing_org_id?: string | null;
  auto_attach_default_vlan: boolean;
  running_sandboxes: number;
  total_sandboxes: number;
  current_burn_rate_usd_per_hr: number;
  created_at?: string;
}

export interface OrgsListResponse {
  active_org_id: string;
  orgs: OrgSummaryView[];
}

export interface CreateOrgRequest {
  name: string;
}

export interface UpdateOrgRequest {
  name?: string;
  auto_attach_default_vlan?: boolean;
}

export interface DeleteOrgResponse {
  deleted: boolean;
  org_id: string;
  active_org_id: string;
}

export interface SetActiveOrgResponse {
  active_org_id: string;
  org: OrgSummaryView | null;
  orgs: OrgSummaryView[];
}

export interface VlanMemberView {
  sandbox_id: string;
  name?: string | null;
  state: SandboxState | string;
  vlan_ip: string;
  internal_dns: string;
}

export interface VlanTailscaleConfigView {
  enabled: boolean;
  hostname: string;
  auth_key_preview: string;
  advertise_vlan_routes: boolean;
  accept_tailnet_routes: boolean;
  allowed_tailnet_cidrs: string[];
  node_id?: string | null;
  updated_at: string;
}

export interface VlanTailscaleStatus {
  vlan_id: string;
  state: string;
  tailscale_ip?: string | null;
  hostname?: string | null;
  advertise_vlan_routes: boolean;
  accept_tailnet_routes: boolean;
  allowed_tailnet_cidrs: string[];
  advertised_routes: string[];
  peer_count: number;
  last_error?: string | null;
  tailscaled_available: boolean;
}

export interface ConfigureVlanTailscaleRequest {
  auth_key?: string;
  hostname?: string;
  advertise_vlan_routes?: boolean;
  accept_tailnet_routes?: boolean;
  allowed_tailnet_cidrs?: string[];
}

export interface VlanTailscaleResponse {
  vlan_id: string;
  vlan_slug: string;
  vlan_cidr: string;
  vni: number;
  configured: boolean;
  config?: VlanTailscaleConfigView | null;
  status?: VlanTailscaleStatus | null;
  failed_sync_sandbox_ids?: string[];
}

export interface DisconnectVlanTailscaleResponse {
  disconnected: boolean;
  vlan_id: string;
  vlan_slug: string;
  status?: VlanTailscaleStatus | null;
  failed_sync_sandbox_ids?: string[];
}

export interface VlanView {
  id: string;
  org_id: string;
  slug: string;
  name: string;
  cidr: string;
  vni?: number;
  is_default: boolean;
  tailscale?: VlanTailscaleConfigView | null;
  member_count: number;
  running_count: number;
  members: VlanMemberView[];
  created_at: string;
  updated_at: string;
}

export interface CreateVlanRequest {
  name: string;
  slug?: string;
}

export interface DeleteVlanResponse {
  deleted: boolean;
  vlan_id: string;
  slug: string;
}

export interface VlanServiceGrant {
  id: string;
  org_id: string;
  vlan_id: string;
  source_sandbox_id?: string | null;
  target_sandbox_id: string;
  target_vlan_ip?: string | null;
  target_port: number;
  protocol: "tcp" | string;
  wake_on_connect: boolean;
  label?: string | null;
  created_at: string;
}

export interface CreateVlanServiceGrantRequest {
  source_sandbox_id?: string;
  target_sandbox_id: string;
  target_port: number;
  protocol?: "tcp";
  wake_on_connect?: boolean;
  label?: string;
}

export interface VlanServiceGrantsListResponse {
  vlan_id: string;
  grants: VlanServiceGrant[];
}

export interface CreateVlanServiceGrantResponse {
  grant: VlanServiceGrant;
  synced: boolean;
  failed_sync_sandboxes?: string[];
}

export interface DeleteVlanServiceGrantResponse {
  deleted: boolean;
  grant_id: string;
  vlan_id: string;
  synced: boolean;
  failed_sync_sandboxes?: string[];
}

export interface DsseSignature {
  keyid: string;
  sig: string;
}

export interface DsseEnvelope {
  payloadType: string;
  payload: string;
  signatures: DsseSignature[];
}

export interface ReceiptDomainObservation {
  domain: string;
  hits: number;
  via_dns: boolean;
  via_tls: boolean;
}

export interface ReceiptBlockedDomain {
  domain: string;
  count: number;
}

export interface ReceiptApprovalRecord {
  approval_id: string;
  decision: string;
  actor: string;
  reason: string;
  decided_at: string;
}

export interface ReceiptEgressSummary {
  outbound_mode: string;
  raw_ip_egress_blocked: boolean;
  observation_source?: string;
  allowed_domains: string[];
  observed_domains: ReceiptDomainObservation[];
  blocked_domains: ReceiptBlockedDomain[];
  credential_rules_count: number;
  budget_rules_count: number;
  approval_rules_count: number;
  egress_bytes_total?: number | null;
}

export interface ReceiptCallerClaims {
  workspace_diff_sha256?: string | null;
}

export interface ReceiptEgressTraceEntry {
  ts_unix: number;
  proto: string;
  action: string;
  domain: string;
  method?: string;
  path?: string;
  status_code?: number;
  duration_ms?: number;
  rule_id?: string;
}

export interface ReceiptDebugArtifact {
  artifact_id: string;
  node_id: string;
  includes_ram: boolean;
  size_mib: number;
  failure_reason?: string;
  exit_code?: number | null;
  expires_at_unix: number;
  console_url: string;
  debug_cli: string;
  recent_egress_trace?: ReceiptEgressTraceEntry[];
}

export interface ReceiptProcedureMetadata {
  procedure_id: string;
  procedure_slug: string;
  revision: number;
  invocation_id: string;
  phase: string;
  manifest_sha256?: string;
  artifact_sha256?: string | null;
  input_sha256?: string | null;
  plan_hash?: string | null;
  idempotency_key?: string | null;
  authority_grant_id?: string | null;
  authority_source_id?: string | null;
  authority_source_version?: number | null;
  authority_facts_commitment?: string | null;
  authority_operation_sha256?: string | null;
  authority_attempt_epoch?: number | null;
  authority_dispatch_status?: string | null;
  authority_upstream_status?: number | null;
  authority_request_sha256?: string | null;
}

export interface ExecutionReceiptPayload {
  schema_version: string;
  receipt_id: string;
  issuer: string;
  issued_at: string;
  trigger: string;
  org_id: string;
  sandbox_id: string;
  sandbox_name?: string | null;
  node_id: string;
  size: string;
  generation: number;
  state_at_issue: string;
  base_snapshot?: string | null;
  started_at: string;
  ended_at: string;
  active_secs: number;
  compute_cost_usd: number;
  egress: ReceiptEgressSummary;
  approvals: ReceiptApprovalRecord[];
  workspace_diff_sha256?: string | null;
  caller_claims?: ReceiptCallerClaims | null;
  parent_receipt_id?: string | null;
  debug_artifact?: ReceiptDebugArtifact | null;
  debug_artifact_refused_reason?: string | null;
  llm_spend_usd?: number | null;
  llm_input_tokens?: number | null;
  llm_output_tokens?: number | null;
  llm_cache_read_tokens?: number | null;
  procedure?: ReceiptProcedureMetadata | null;
}

export interface SignedExecutionReceipt {
  id: string;
  org_id: string;
  sandbox_id: string;
  trigger: string;
  key_id: string;
  payload_sha256: string;
  issued_at: string;
  envelope: DsseEnvelope;
  receipt: ExecutionReceiptPayload;
}

export interface IssueReceiptRequest {
  workspace_diff_sha256?: string;
}

export interface VerifyReceiptResponse {
  valid: boolean;
  key_id: string;
  payload_sha256: string;
  receipt: ExecutionReceiptPayload;
}

export interface ReceiptJwk {
  kty: string;
  crv: string;
  use?: string;
  alg?: string;
  kid: string;
  x: string;
}

export interface ReceiptJwksResponse {
  keys: ReceiptJwk[];
}

export interface RaceRecord {
  id: string;
  org_id: string;
  source_sandbox_id: string;
  name?: string | null;
  status: "running" | "promoted" | "cancelled" | "budget_exceeded" | string;
  budget_group_id: string;
  max_compute_cost_usd?: number | null;
  max_llm_spend_usd?: number | null;
  branch_ids: string[];
  winner_sandbox_id?: string | null;
  winner_receipt_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RaceView {
  race: RaceRecord;
  branches: Sandbox[];
  total_compute_cost_usd: number;
}

export interface StartRaceRequest {
  count: number;
  name?: string;
  mode?: ForkMode;
  labels?: string[];
  sandbox_labels?: Record<string, string>;
  max_compute_cost_usd?: number;
  max_llm_spend_usd?: number;
  budgets?: BudgetRule[];
  network_policy?: NetworkPolicy;
  from_checkpoint_id?: string;
}

export interface RaceBranchDiff {
  sandbox_id: string;
  name?: string | null;
  state: string;
  diff_source?: string;
  diff_sha256?: string | null;
  guest_reported_diff_sha256?: string | null;
  status_short: string;
  diff_text: string;
  truncated: boolean;
}

export interface RaceDiffsResponse {
  race_id: string;
  path: string;
  diffs: RaceBranchDiff[];
}

export interface PromoteRaceRequest {
  winner_sandbox_id: string;
  workspace_diff_sha256?: string;
  keep_losers?: boolean;
}

export interface PromoteRaceResponse {
  race: RaceRecord;
  winner: Sandbox;
  receipt?: SignedExecutionReceipt | null;
  reaped_sandbox_ids: string[];
  failed_reap_sandbox_ids?: string[];
}

export interface CancelRaceOptions {
  keep_branches?: boolean;
  purge?: boolean;
}

export interface CancelRaceResponse {
  race?: RaceRecord | null;
  race_id?: string;
  deleted?: boolean;
  purged?: boolean;
  previous_status?: string;
  reaped_sandbox_ids?: string[];
  failed_reap_sandbox_ids?: string[];
}

export interface StackMemberRecord {
  service_name: string;
  sandbox_id: string;
  node_id?: string;
}

export interface StackRecord {
  id: string;
  org_id: string;
  name: string;
  vlan_id: string;
  node_id: string;
  parent_stack_id?: string | null;
  members: StackMemberRecord[];
  created_at: string;
  updated_at: string;
}

export interface StackMemberView {
  service_name: string;
  internal_hostname: string;
  sandbox_id: string;
  node_id?: string;
  sandbox?: Sandbox | null;
}

export interface StackView {
  stack: StackRecord;
  node_ids?: string[];
  multi_host?: boolean;
  vlan?: VlanView | null;
  members: StackMemberView[];
  hibernated_sandbox_ids?: string[];
  woke_sandbox_ids?: string[];
}

export interface CreateStackServiceSpec {
  name: string;
  size?: SandboxSize;
  region?: string;
  nested_kvm?: boolean;
  from_snapshot?: string;
  env?: Record<string, string>;
  network_policy?: NetworkPolicy;
  volumes?: VolumeMountSpec[];
}

export interface CreateStackRequest {
  name: string;
  services: CreateStackServiceSpec[];
}

export interface ForkStackRequest {
  name?: string;
  mode?: ForkMode;
}

export interface DeleteStackResponse {
  deleted: boolean;
  stack_id: string;
  destroyed_sandbox_ids: string[];
}

export interface VolumeRevisionView {
  revision: string;
  source_sandbox_id?: string | null;
  created_at: string;
}

export interface VolumeView {
  id: string;
  org_id: string;
  name: string;
  slug: string;
  node_id: string;
  region: string;
  size_gib: number;
  latest_revision: string;
  revisions: VolumeRevisionView[];
  tainted?: boolean;
  dlp_action?: "approval_hold" | "block" | string;
  dlp_detect_pii?: boolean;
  dlp_exempt_domains?: string[];
  dlp_canary_count?: number;
  dlp_shingle_count?: number;
  attached_sandbox_ids?: string[];
  created_at: string;
  updated_at: string;
}

export interface CreateVolumeRequest {
  name: string;
  size_gib?: number;
  region?: string;
  tainted?: boolean;
  dlp_action?: "approval_hold" | "block" | string;
  dlp_detect_pii?: boolean;
  dlp_exempt_domains?: string[];
  dlp_canaries?: string[];
}

export interface UpdateVolumeRequest {
  tainted?: boolean;
  dlp_action?: "approval_hold" | "block" | string;
  dlp_detect_pii?: boolean;
  dlp_exempt_domains?: string[];
  dlp_canaries?: string[];
  reindex?: boolean;
}

export type TemplateBuildStatus = "pending" | "building" | "ready" | "failed" | string;
export type WarmPoolTier = "micro" | "small" | "default";

export interface TemplateVersionRecord {
  version: number;
  snapshot_id: string;
  r2_sandbox_id?: string | null;
  r2_snapshot_name?: string | null;
  delta_mib: number;
  created_at: string;
}

export interface TemplateRecord {
  id: string;
  org_id: string;
  slug: string;
  name: string;
  description: string;
  base_image: string;
  dockerfile: string;
  setup_script: string;
  env_vars: Record<string, string>;
  latest_version: number;
  latest_snapshot_id?: string | null;
  r2_sandbox_id?: string | null;
  r2_snapshot_name?: string | null;
  build_status: TemplateBuildStatus;
  build_log: string;
  build_error?: string | null;
  warm_pool_size: number;
  warm_pool_tier: WarmPoolTier | string;
  versions: TemplateVersionRecord[];
  created_at: string;
  updated_at: string;
}

export interface OfficialTemplateView {
  id: string;
  slug: string;
  name: string;
  description: string;
  base_image: string;
  official: boolean;
  is_default: boolean;
  default_size: SandboxSize;
  tags: string[];
}

export interface ListTemplatesResponse {
  templates: TemplateRecord[];
  official_templates: OfficialTemplateView[];
}

export interface GetTemplateResponse {
  template: TemplateRecord | OfficialTemplateView;
  official: boolean;
}

export interface CreateTemplateRequest {
  name: string;
  slug?: string;
  description?: string;
  base_image?: string;
  dockerfile?: string;
  setup_script?: string;
  env_vars?: Record<string, string>;
  warm_pool_size?: number;
  warm_pool_tier?: WarmPoolTier | string;
  build?: boolean;
  build_async?: boolean;
}

export interface UpdateTemplateRequest {
  description?: string;
  dockerfile?: string;
  setup_script?: string;
  env_vars?: Record<string, string>;
  warm_pool_size?: number;
  warm_pool_tier?: WarmPoolTier | string;
}

export interface BuildTemplateRequest {
  build_async?: boolean;
}

export interface DeleteTemplateResponse {
  deleted: boolean;
  template_id: string;
  slug: string;
}

export interface SlackApprovalIntegrationView {
  configured: boolean;
  enabled: boolean;
  channel_id: string;
  workspace_name: string;
  bot_token_preview: string;
  signing_secret_preview: string;
  last_notified_at?: string | null;
  last_error?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface SlackApprovalsResponse {
  integration: SlackApprovalIntegrationView;
  interact_url: string;
}

export interface ConfigureSlackApprovalsRequest {
  enabled?: boolean;
  channel_id?: string;
  workspace_name?: string;
  bot_token?: string;
  signing_secret?: string;
}

export interface DeleteSlackApprovalsResponse {
  deleted: boolean;
}

export interface TestSlackApprovalsResponse {
  ok: boolean;
  channel_id: string;
}

export interface EvalTaskInput {
  id?: string;
  name?: string;
  command: string;
  grade_command?: string;
  env?: Record<string, string>;
  timeout_secs?: number;
}

export interface CreateEvalRequest {
  name: string;
  tasks: EvalTaskInput[];
  max_concurrency?: number;
  timeout_secs?: number;
  template?: string;
  from_snapshot?: string;
  size?: SandboxSize;
  region?: string;
  volumes?: VolumeMountSpec[];
  cassette_id?: string;
  vcr_on_miss?: "fail" | "passthrough" | "record" | string;
  network_policy?: NetworkPolicy;
  max_llm_spend_usd?: number;
  freeze_on_failure?: boolean;
  labels?: Record<string, string>;
}

export interface EvalConfigRecord {
  size: SandboxSize;
  region: string;
  template?: string | null;
  from_snapshot?: string | null;
  volumes?: VolumeMountSpec[];
  cassette_id?: string | null;
  vcr_on_miss?: string | null;
  network_policy?: NetworkPolicy | null;
  max_llm_spend_usd?: number | null;
  max_concurrency: number;
  timeout_secs: number;
  freeze_on_failure: boolean;
  labels?: Record<string, string>;
}

export type EvalTaskStatus =
  | "queued"
  | "running"
  | "passed"
  | "failed"
  | "timed_out"
  | "error"
  | "cancelled"
  | string;

export interface EvalTaskResultRecord {
  id: string;
  name?: string | null;
  command: string;
  grade_command?: string | null;
  status: EvalTaskStatus;
  sandbox_id?: string | null;
  exit_code?: number | null;
  grade_exit_code?: number | null;
  duration_ms: number;
  stdout_tail: string;
  stderr_tail: string;
  compute_cost_usd: number;
  llm_spend_usd: number;
  receipt_id?: string | null;
  debug_artifact_id?: string | null;
  error?: string | null;
  started_at?: string | null;
  finished_at?: string | null;
}

export interface EvalSummaryRecord {
  total_tasks: number;
  completed_tasks: number;
  passed_tasks: number;
  failed_tasks: number;
  cancelled_tasks: number;
  pass_rate: number;
  total_compute_cost_usd: number;
  total_llm_spend_usd: number;
  total_duration_ms: number;
}

export interface EvalRunRecord {
  id: string;
  org_id: string;
  name: string;
  status: "running" | "completed" | "cancelled" | string;
  config: EvalConfigRecord;
  tasks: EvalTaskResultRecord[];
  summary: EvalSummaryRecord;
  created_at: string;
  updated_at: string;
  finished_at?: string | null;
}

export interface DeleteEvalResponse {
  deleted: boolean;
  eval_id: string;
}

// ---------------------------------------------------------------------------
// Procedures
// ---------------------------------------------------------------------------

export type ProcedureCapabilityKind = "read" | "write" | "outbox" | string;
export type ProcedureFixtureKind = "golden" | "mock_only" | "error_case" | string;
export type ProcedureMockPhase = "plan" | "execute" | "any" | string;
export type ProcedureStatus = "draft" | "pending_approval" | "active" | "disabled" | string;
export type ProcedureRevisionStatus =
  | "draft"
  | "simulated"
  | "pending_approval"
  | "changes_requested"
  | "approved"
  | "superseded"
  | string;
export type ProcedureInvocationStatus =
  | "running"
  | "awaiting_approval"
  | "completed"
  | "completed_with_warnings"
  | "rejected"
  | "denied"
  | "cancelled"
  | "expired"
  | "stale_plan"
  | "failed"
  | string;
export type ApproveProcedureAction = "approve" | "request_changes" | "rollback";

export interface ProcedureCapability {
  kind: ProcedureCapabilityKind;
  domain: string;
  methods: string[];
  path_prefix?: string;
  secret_ref?: string | null;
  header_name?: string | null;
  header_prefix?: string | null;
  target_name?: string | null;
  description?: string | null;
}

export interface ProcedureHttpMock {
  method: string;
  domain: string;
  path_prefix?: string;
  status_code: number;
  body?: unknown;
  phase?: ProcedureMockPhase | null;
}

export interface AuthorityFixtureGrant {
  source_id?: string | null;
  source_slug?: string | null;
  event_type?: string | null;
  facts?: Record<string, unknown>;
  expires_at?: number | null;
}

export interface ProcedureFixture {
  name: string;
  kind?: ProcedureFixtureKind;
  input: Record<string, unknown>;
  expected_status?: string | null;
  expected_decision?: string | null;
  http_mocks?: ProcedureHttpMock[];
  authority_grant?: AuthorityFixtureGrant | null;
}

export interface ProcedurePolicy {
  auto_approve_max?: number | null;
  policy_field?: string | null;
  daily_value_cap?: number | null;
  max_pending_approvals: number;
  rate_limit_per_hour: number;
  concurrency_limit: number;
  concurrency_key?: string | null;
  max_phase_duration_secs: number;
  approval_timeout_secs: number;
  require_approval_always: boolean;
  allowed_caller_key_ids: string[];
}

export interface ProcedurePolicyPatch {
  auto_approve_max?: number | null;
  policy_field?: string | null;
  daily_value_cap?: number | null;
  max_pending_approvals?: number;
  rate_limit_per_hour?: number;
  concurrency_limit?: number;
  concurrency_key?: string | null;
  max_phase_duration_secs?: number;
  approval_timeout_secs?: number;
  require_approval_always?: boolean;
  allowed_caller_key_ids?: string[];
}

export interface ProcedurePinnedTest {
  id?: string;
  name: string;
  input: Record<string, unknown>;
  expected_status: string;
  expected_decision?: string | null;
  simulate_decision?: string | null;
  simulate_drift?: boolean;
  created_at?: number;
  created_by?: string | null;
}

export interface ProcedureSingleSimResult {
  name: string;
  category: string;
  passed: boolean;
  status: string;
  plan?: Record<string, unknown> | null;
  output?: Record<string, unknown> | null;
  error?: string | null;
  traces: Array<Record<string, unknown>>;
  host_verified_facts: Array<string | Record<string, unknown>>;
  untrusted_claims: Array<string | Record<string, unknown>>;
  effects: Array<Record<string, unknown>>;
  duration_ms: number;
}

export interface ProcedureSimulationReport {
  passed: boolean;
  build_ok: boolean;
  static_checks_ok: boolean;
  static_issues: Array<string | Record<string, unknown>>;
  golden_passed: number;
  golden_total: number;
  adversarial_passed: number;
  adversarial_total: number;
  approval_branches_passed: number;
  approval_branches_total: number;
  pinned_passed: number;
  pinned_total: number;
  observed_capabilities: ProcedureCapability[];
  untested_capabilities: Array<ProcedureCapability | string>;
  cases: ProcedureSingleSimResult[];
  behavioral_diff: Array<string | Record<string, unknown>>;
  simulated_at: number;
}

export interface ProcedureRecord {
  id: string;
  org_id: string;
  slug: string;
  name: string;
  description: string;
  status: ProcedureStatus;
  active_revision?: number | null;
  latest_revision: number;
  policy: ProcedurePolicy;
  pinned_tests: ProcedurePinnedTest[];
  invocation_count: number;
  pending_approvals_count: number;
  created_at: number;
  updated_at: number;
}

export interface ProcedureRevisionRecord {
  id: string;
  procedure_id: string;
  revision: number;
  status: ProcedureRevisionStatus;
  summary: string;
  source_go: string;
  input_schema: Record<string, unknown>;
  output_schema: Record<string, unknown>;
  requested_capabilities: ProcedureCapability[];
  authorized_capabilities: ProcedureCapability[];
  fixtures: ProcedureFixture[];
  authority?: ProcedureAuthorityConfig | null;
  artifact_sha256?: string | null;
  manifest_sha256?: string | null;
  approved_artifact_sha256?: string | null;
  approved_manifest_sha256?: string | null;
  simulation?: ProcedureSimulationReport | null;
  review_note?: string | null;
  approved_by?: string | null;
  approved_at?: number | null;
  created_at: number;
  updated_at: number;
}

export interface ProcedureInvocationRecord {
  invocation_id: string;
  procedure_id: string;
  procedure_slug: string;
  org_id: string;
  revision: number;
  manifest_sha256?: string | null;
  caller_key_id?: string | null;
  idempotency_key?: string | null;
  input_sha256?: string | null;
  input: Record<string, unknown>;
  status: ProcedureInvocationStatus;
  plan?: Record<string, unknown> | null;
  plan_hash?: string | null;
  plan_summary?: string | null;
  policy_fields?: Record<string, unknown> | null;
  approval?: Record<string, unknown> | null;
  effects: Array<Record<string, unknown>>;
  outbox: Array<Record<string, unknown>>;
  output?: Record<string, unknown> | null;
  error_code?: string | null;
  error_message?: string | null;
  authority?: ProcedureInvocationAuthority | null;
  receipt_id?: string | null;
  plan_duration_ms?: number | null;
  execute_duration_ms?: number | null;
  created_at: number;
  updated_at: number;
  completed_at?: number | null;
}

export interface ListProceduresQuery {
  status?: string;
  limit?: number;
}

export interface ProcedureSimulationProgress {
  procedure_id: string;
  slug: string;
  revision: number;
  stage: string;
  message: string;
  completed: number;
  total: number;
  started_at: number;
  updated_at: number;
}

export interface ListProceduresResponse {
  procedures: ProcedureRecord[];
  active_simulations?: ProcedureSimulationProgress[];
}

export interface CreateProcedureRequest {
  slug: string;
  name: string;
  description: string;
  source_go: string;
  input_schema: Record<string, unknown>;
  output_schema: Record<string, unknown>;
  requested_capabilities?: ProcedureCapability[];
  fixtures?: ProcedureFixture[];
  policy?: ProcedurePolicyPatch;
  authority?: ProcedureAuthorityConfig;
}

export interface CreateProcedureResponse {
  procedure: ProcedureRecord;
  revision: ProcedureRevisionRecord;
}

export interface GetProcedureResponse {
  procedure: ProcedureRecord;
  revisions: ProcedureRevisionRecord[];
  active_simulation?: ProcedureSimulationProgress | null;
}

export interface CreateProcedureRevisionRequest {
  summary: string;
  source_go: string;
  input_schema?: Record<string, unknown>;
  output_schema?: Record<string, unknown>;
  requested_capabilities?: ProcedureCapability[];
  fixtures?: ProcedureFixture[];
  authority?: ProcedureAuthorityConfig;
}

export interface CreateProcedureRevisionResponse {
  procedure: ProcedureRecord;
  revision: ProcedureRevisionRecord;
}

export interface SimulateProcedureRequest {
  revision?: number;
  run_adversarial?: boolean;
}

export interface SimulateProcedureResponse {
  procedure: ProcedureRecord;
  revision: ProcedureRevisionRecord;
  simulation: ProcedureSimulationReport;
}

export interface SubmitProcedureRequest {
  revision?: number;
}

export interface SubmitProcedureResponse {
  procedure: ProcedureRecord;
  revision: ProcedureRevisionRecord;
  review_url: string;
}

export interface TestProcedureInputRequest {
  revision?: number;
  input: Record<string, unknown>;
  simulate_decision?: "approve" | "deny";
  simulate_drift?: boolean;
  simulate_outbox_failure?: boolean;
  fixtures_override?: ProcedureFixture[];
  authority_grant?: AuthorityFixtureGrant;
}

export interface TestProcedureInputResponse {
  simulation_run: ProcedureSingleSimResult;
}

export interface SaveProcedureTestCaseRequest {
  name: string;
  input: Record<string, unknown>;
  expected_status: string;
  expected_decision?: string;
  simulate_decision?: string;
  simulate_drift?: boolean;
}

export interface SaveProcedureTestCaseResponse {
  procedure: ProcedureRecord;
  test_case: ProcedurePinnedTest;
}

export interface ApproveProcedureRequest {
  action: ApproveProcedureAction;
  revision?: number;
  note?: string;
  authorized_capabilities?: ProcedureCapability[];
}

export interface ApproveProcedureResponse {
  procedure: ProcedureRecord;
  revision: ProcedureRevisionRecord;
}

export interface UpdateProcedurePolicyRequest extends ProcedurePolicyPatch {
  status?: "active" | "disabled";
}

export interface UpdateProcedurePolicyResponse {
  procedure: ProcedureRecord;
}

export interface InvokeProcedureRequest {
  input: Record<string, unknown>;
  revision?: number;
  /** Caller-generated idempotency key (sent via both `Idempotency-Key` header and `idempotency_key` body field). */
  idempotency_key?: string;
  /** Alias for `idempotency_key`. */
  idempotencyKey?: string;
  /** Optional single-use authority grant ID (`agrt_...`) required for authority-bound procedures. */
  grant_id?: string;
  /** Alias for `grant_id`. */
  grantId?: string;
}

export interface ListProcedureInvocationsQuery {
  status?: string;
  limit?: number;
}

export interface ListProcedureInvocationsResponse {
  invocations: ProcedureInvocationRecord[];
}

export interface DecideProcedureApprovalRequest {
  decision: "approve" | "deny";
  note?: string;
}

export interface ActOnProcedureInvocationRequest {
  action: "cancel" | "retry_outbox";
  note?: string;
}

interface ProcedureInvocationEnvelope {
  invocation: ProcedureInvocationRecord;
}

// ---------------------------------------------------------------------------
// Event-Bound Authority
// ---------------------------------------------------------------------------

export type AuthorityIngestMode = "stripe_v1" | "standard_webhooks" | "api_mint" | string;
export type AuthoritySourceStatus = "active" | "disabled" | string;
export type AuthorityGrantStatus =
  | "active"
  | "reserved"
  | "executing"
  | "dispatching"
  | "consumed"
  | "reconciliation_required"
  | "closed"
  | "revoked"
  | "expired"
  | string;
export type AuthorityFactValueType = "string" | "integer" | "boolean" | string;
export type AuthorityFactStringFormat = "id_token" | "text" | "enum" | string;
export type AuthorityFieldSource = "fact" | "plan" | "literal" | string;
export type AuthorityFieldValueType =
  | "string"
  | "integer"
  | "positive_integer"
  | "boolean"
  | string;
export type AuthorityOperationMethod = "POST" | "PUT" | "PATCH" | "DELETE" | string;
export type AuthorityOperationEncoding = "json" | "form" | "empty" | string;
export type ReconcileAuthorityGrantAction = "mark_consumed" | "close_without_effect";

export interface AuthorityFieldBinding {
  source: AuthorityFieldSource;
  fact?: string | null;
  plan_pointer?: string | null;
  literal?: string | number | boolean | null;
  value_type?: AuthorityFieldValueType | null;
  lte_fact?: string | null;
  eq_fact?: string | null;
  one_of?: string[];
}

export interface AuthorityOperationSpec {
  connection: string;
  method: AuthorityOperationMethod;
  origin: string;
  path_template: string;
  encoding: AuthorityOperationEncoding;
  fields?: Record<string, AuthorityFieldBinding>;
  static_headers?: Record<string, string>;
}

export interface ProcedureAuthorityConfig {
  require_grant: boolean;
  allowed_source_ids: string[];
  waive_human_approval?: boolean;
  operation?: AuthorityOperationSpec | null;
}

export interface CompiledAuthorityOperationPreview {
  connection: string;
  method: string;
  origin: string;
  exact_path: string;
  content_type: string;
  body_preview: string;
  body_preview_truncated?: boolean;
  body_bytes_len?: number;
  operation_sha256: string;
  static_headers?: Record<string, string>;
}

export interface ProcedureInvocationAuthority {
  grant_id: string;
  source_id: string;
  source_slug: string;
  source_version: number;
  attempt_epoch: number;
  facts_commitment_sha256: string;
  operation_sha256?: string | null;
  operation_preview?: CompiledAuthorityOperationPreview | null;
  dispatch_status?: string | null;
  upstream_status?: number | null;
  request_sha256?: string | null;
}

export interface AuthorityPinnedProcedure {
  procedure_id: string;
  manifest_sha256?: string | null;
}

export interface AuthorityFactExtractor {
  name: string;
  pointer: string;
  value_type: AuthorityFactValueType;
  required?: boolean;
  string_format?: AuthorityFactStringFormat | null;
  allowed_values?: string[];
  max_len?: number | null;
  min_int?: number | null;
  max_int?: number | null;
  agent_visible?: boolean;
  guest_visible?: boolean;
}

export interface AuthoritySourceView {
  id: string;
  org_id: string;
  slug: string;
  name: string;
  description: string;
  status: AuthoritySourceStatus;
  version: number;
  ingest_mode: AuthorityIngestMode;
  ingest_url?: string | null;
  authority_namespace: string;
  allowed_procedures: AuthorityPinnedProcedure[];
  event_type_field?: string | null;
  allowed_event_types: string[];
  event_id_pointer: string;
  business_operation_id_pointer: string;
  facts_schema: AuthorityFactExtractor[];
  default_ttl_secs: number;
  max_mints_per_hour: number;
  max_active_grants: number;
  has_signing_secret: boolean;
  previous_secret_expires_at?: number | null;
  signing_secret?: string | null;
  created_at: number;
  updated_at: number;
}

export interface AuthorityDeliveryRecord {
  id: string;
  org_id: string;
  source_id: string;
  status: string;
  reason: string;
  event_type?: string | null;
  grant_id?: string | null;
  created_at: number;
}

export interface AuthorityGrantView {
  id: string;
  org_id?: string;
  source_id: string;
  source_slug: string;
  source_version?: number;
  authority_namespace?: string;
  external_event_id?: string;
  business_operation_id?: string;
  event_type: string;
  event_payload_sha256?: string;
  facts?: Record<string, unknown>;
  visible_facts?: Record<string, unknown>;
  facts_commitment_sha256?: string;
  allowed_procedures: AuthorityPinnedProcedure[];
  status: AuthorityGrantStatus;
  attempt_epoch?: number;
  reserved_by_invocation_id?: string | null;
  reservation_expires_at?: number | null;
  consumed_by_invocation_id?: string | null;
  operation_sha256?: string | null;
  dispatch_started_at?: number | null;
  dispatch_upstream_status?: number | null;
  dispatch_request_sha256?: string | null;
  consumed_at?: number | null;
  revoked_at?: number | null;
  revoked_by?: string | null;
  reconciled_at?: number | null;
  reconciled_by?: string | null;
  reconcile_note?: string | null;
  expires_at: number;
  created_at: number;
  updated_at?: number;
}

export interface AuthorityTransitionRecord {
  id: string;
  grant_id: string;
  org_id: string;
  from_status: string;
  to_status: string;
  attempt_epoch: number;
  invocation_id?: string | null;
  actor: string;
  reason: string;
  created_at: number;
}

export interface ListAuthoritySourcesResponse {
  sources: AuthoritySourceView[];
}

export interface CreateAuthoritySourceRequest {
  slug: string;
  name: string;
  description?: string;
  ingest_mode: AuthorityIngestMode;
  authority_namespace?: string | null;
  allowed_procedures: AuthorityPinnedProcedure[];
  event_type_field?: string | null;
  allowed_event_types?: string[];
  event_id_pointer: string;
  business_operation_id_pointer: string;
  facts_schema?: AuthorityFactExtractor[];
  default_ttl_secs?: number;
  max_mints_per_hour?: number;
  max_active_grants?: number;
  signing_secret?: string | null;
}

export interface GetAuthoritySourceResponse {
  source: AuthoritySourceView;
  recent_deliveries: AuthorityDeliveryRecord[];
}

export interface UpdateAuthoritySourceRequest {
  name?: string;
  description?: string;
  status?: "active" | "disabled";
  allowed_procedures?: AuthorityPinnedProcedure[];
  event_type_field?: string | null;
  allowed_event_types?: string[];
  event_id_pointer?: string;
  business_operation_id_pointer?: string;
  facts_schema?: AuthorityFactExtractor[];
  default_ttl_secs?: number;
  max_mints_per_hour?: number;
  max_active_grants?: number;
}

export interface RotateAuthoritySecretRequest {
  signing_secret?: string | null;
  grace_period_secs?: number;
}

export interface TestAuthorityExtractRequest {
  payload: Record<string, unknown>;
  webhook_id?: string | null;
}

export interface TestAuthorityExtractResponse {
  valid: boolean;
  event_type?: string;
  external_event_id?: string;
  business_operation_id?: string;
  facts?: Record<string, unknown>;
  agent_visible_facts?: Record<string, unknown>;
  guest_visible_facts?: Record<string, unknown>;
  error_code?: string;
  error_message?: string;
}

export interface MintAuthorityEventRequest {
  payload: Record<string, unknown>;
}

export interface MintAuthorityEventResponse {
  accepted: boolean;
  deduplicated?: boolean;
  reason?: string;
  grant?: AuthorityGrantView;
}

export interface ListAuthorityGrantsQuery {
  source_id?: string;
  procedure_id?: string;
  status?: string;
  limit?: number;
}

export interface ListAuthorityGrantsResponse {
  grants: AuthorityGrantView[];
}

export interface GetAuthorityGrantResponse {
  grant: AuthorityGrantView;
  transitions?: AuthorityTransitionRecord[];
}

export interface RevokeAuthorityGrantRequest {
  reason?: string;
}

export interface RevokeAuthorityGrantResponse {
  grant: AuthorityGrantView;
  cancelled_invocation_id?: string | null;
}

export interface ReconcileAuthorityGrantRequest {
  action: ReconcileAuthorityGrantAction;
  note: string;
}

export interface ReconcileAuthorityGrantResponse {
  grant: AuthorityGrantView;
}

export interface SnapshotVolumeRequest {
  sandbox_id: string;
  revision?: string;
}

export interface DeleteVolumeResponse {
  deleted: boolean;
  volume_id: string;
}

export interface AuditLogRecord {
  id: string;
  org_id: string;
  sandbox_id?: string | null;
  action: string;
  resource_type: string;
  resource_id: string;
  actor: string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AuditLogsQuery {
  /** Page size (server default 50, max 200). */
  limit?: number;
  /** Number of newest entries to skip. */
  offset?: number;
  sandbox_id?: string;
  action?: string;
}

export interface AuditLogsListResponse {
  audit_logs: AuditLogRecord[];
}

export interface ConsoleOrgSummary {
  id: string;
  slug?: string;
  name: string;
  plan_tier?: string;
  plan?: string;
  max_concurrent_sandboxes?: number;
  allow_xlarge?: boolean;
  entitlements?: PlanView;
  [key: string]: unknown;
}

export interface ConsoleResourceCounts {
  sandboxes_total: number;
  running: number;
  hibernated: number;
  stopped: number;
  secrets: number;
  environments: number;
  snapshots: number;
  schedules: number;
  webhooks: number;
  api_keys: number;
  ssh_keys: number;
  firing_alarms?: number;
  total_alarms?: number;
  [key: string]: unknown;
}

export interface ConsoleBillingSummary {
  credits_remaining_usd: number;
  current_burn_rate_usd_per_hr: number;
  active_vcpus?: number;
  active_ram_mib?: number;
  max_active_vcpus?: number | null;
  max_active_ram_mib?: number | null;
  stored_sandboxes?: number;
  max_stored_sandboxes?: number;
  billing_org_id?: string | null;
  billing_org_name?: string | null;
  free_tier_weekly_used_secs?: number;
  free_tier_weekly_limit_secs?: number | null;
  [key: string]: unknown;
}

export interface ConsoleOverview {
  org: ConsoleOrgSummary;
  counts: ConsoleResourceCounts;
  billing: ConsoleBillingSummary;
  recent_audit_logs: AuditLogRecord[];
}

export type CredentialPackSource = "github_app" | "vault_secret" | "unconfigured";

export interface CredentialPackDiscoveryItem {
  id: string;
  name: string;
  modes: string[];
  default_mode: string;
  supports_scope: boolean;
  scope_hint?: string | null;
  domains: string[];
  env_vars: string[];
  ready: boolean;
  source: CredentialPackSource | string;
  source_detail?: string | null;
  missing_setup_hint?: string | null;
  examples: string[];
}

export interface CredentialPacksDiscoveryResponse {
  packs: CredentialPackDiscoveryItem[];
}

export type GitHubActionsOnboardingScope = "repo" | "org_runner_group";

export type GitHubActionsSkipCode =
  | "public_repo_disabled"
  | "fork_pr_blocked"
  | "pull_request_target_blocked"
  | "actor_not_allowlisted"
  | "label_mismatch"
  | "runner_group_mismatch";

export interface GitHubActionsIntegration {
  id: string;
  org_id?: string;
  name: string;
  scope: GitHubActionsScope;
  owner: string;
  repo?: string | null;
  auth_mode?: string;
  github_installation_id?: number | null;
  selected_repos?: string[];
  has_github_token?: boolean;
  github_token_secret_name?: string | null;
  default_size: SandboxSize;
  required_labels: string[];
  cache_snapshot_id?: string | null;
  enable_nested_kvm: boolean;
  runner_group_id?: number | null;
  runner_group_name?: string | null;
  onboarding_scope?: GitHubActionsOnboardingScope | string;
  allowed_github_actors?: string[];
  runner_version?: string | null;
  auto_terminate_on_complete: boolean;
  freeze_on_failure?: boolean;
  freeze_ttl_hours?: number;
  allow_public_repos?: boolean;
  allow_fork_prs?: boolean;
  enabled: boolean;
  webhook_url?: string;
  jobs_dispatched?: number;
  jobs_completed?: number;
  jobs_failed?: number;
  last_event_at?: string | null;
  created_at?: string;
  updated_at?: string;
  created_at_unix?: number;
  updated_at_unix?: number;
  [key: string]: unknown;
}

export interface GitHubActionsJob {
  id: string;
  integration_id: string;
  integration_name?: string | null;
  org_id?: string;
  github_job_id: number;
  github_run_id?: number | null;
  repo_full_name?: string | null;
  repository?: string | null;
  workflow_name?: string | null;
  job_name?: string | null;
  runner_name?: string | null;
  sandbox_id?: string | null;
  size?: SandboxSize;
  nested_kvm?: boolean;
  labels?: string[];
  status: string;
  conclusion?: string | null;
  github_html_url?: string | null;
  running_secs?: number;
  cost_usd?: number;
  has_logs?: boolean;
  error?: string | null;
  error_message?: string | null;
  skip_code?: GitHubActionsSkipCode | string | null;
  refusal_reason?: string | null;
  debug_receipt_id?: string | null;
  debug_artifact_id?: string | null;
  queued_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  created_at?: string;
  updated_at?: string;
  created_at_unix?: number;
  completed_at_unix?: number | null;
  [key: string]: unknown;
}

export interface ListGhaJobsQuery {
  /** Page size (server default 50, max 200). */
  limit?: number;
  /** Number of jobs to skip. */
  offset?: number;
  /** Optional status filter (`all`, `active`, `running`, `queued`, `completed`, `failed`, `cancelled`). */
  status?: string;
  /** Optional repository substring or full `owner/repo` filter. */
  repo?: string;
  /** Optional free-text search across job name, workflow, repo, runner, or sandbox ID. */
  q?: string;
  /** Optional sort order (`active_first`, `newest`, `oldest`, `duration_desc`, `duration_asc`, `cost_desc`, `cost_asc`). */
  sort?: string;
}

export interface GitHubActionsJobDetail extends GitHubActionsJob {
  head_sha?: string | null;
  head_branch?: string | null;
  logs_excerpt?: string | null;
  integration?: GitHubActionsIntegration | null;
  timeline: AuditLogRecord[];
  right_sizing?: RightSizingAdvice | null;
}

export interface CreateGitHubActionsIntegrationRequest {
  name: string;
  scope: GitHubActionsScope;
  owner: string;
  repo?: string;
  github_token_secret_name?: string;
  github_token?: string;
  webhook_secret?: string;
  default_size?: SandboxSize;
  required_labels?: string[];
  cache_snapshot_id?: string;
  enable_nested_kvm?: boolean;
  runner_group_id?: number;
  runner_group_name?: string;
  onboarding_scope?: GitHubActionsOnboardingScope;
  allowed_github_actors?: string[];
  runner_version?: string;
  auto_terminate_on_complete?: boolean;
  freeze_on_failure?: boolean;
  freeze_ttl_hours?: number;
  allow_public_repos?: boolean;
  allow_fork_prs?: boolean;
}

export interface CreateGitHubActionsIntegrationResponse {
  integration: GitHubActionsIntegration;
  webhook_url: string;
  webhook_secret: string;
}

export interface GetGitHubActionsIntegrationResponse {
  integration: GitHubActionsIntegration;
  jobs: GitHubActionsJob[];
}

export interface UpdateGitHubActionsIntegrationRequest {
  name?: string;
  enabled?: boolean;
  scope?: GitHubActionsScope;
  owner?: string;
  repo?: string;
  github_token_secret_name?: string | null;
  github_token?: string;
  webhook_secret?: string;
  rotate_webhook_secret?: boolean;
  default_size?: SandboxSize;
  required_labels?: string[];
  cache_snapshot_id?: string | null;
  enable_nested_kvm?: boolean;
  runner_group_id?: number | null;
  runner_group_name?: string | null;
  onboarding_scope?: GitHubActionsOnboardingScope;
  allowed_github_actors?: string[];
  runner_version?: string | null;
  auto_terminate_on_complete?: boolean;
  freeze_on_failure?: boolean;
  freeze_ttl_hours?: number;
  allow_public_repos?: boolean;
  allow_fork_prs?: boolean;
}

export interface UpdateGitHubActionsIntegrationResponse {
  integration: GitHubActionsIntegration;
  /** New one-time webhook signing secret, present only when `rotate_webhook_secret` was requested. */
  webhook_secret?: string;
}

export interface DeleteGitHubActionsIntegrationResponse {
  deleted: boolean;
  id: string;
}

export interface PromptSandboxRequest {
  prompt: string;
  agent?: "echo" | "claude" | "codex" | "opencode" | "shell" | string;
  thread_id?: string;
  model?: string;
  cwd?: string;
  env?: Record<string, string>;
  timeout_secs?: number;
}

export interface CreateEnvironmentRequest extends UpsertEnvironmentRequest {
  name: string;
  default_vlan_id?: string;
}

export interface OAuthGrantView {
  id: string;
  client_id: string;
  client_name: string;
  user_email: string;
  org_id: string;
  scopes: string[];
  resource: string;
  created_at_unix: number;
  last_used_at_unix?: number | null;
}

export interface RevokeOAuthGrantResponse {
  revoked: boolean;
  id: string;
  client_name?: string;
}

export interface GitHubAppInstallation {
  id: number;
  installation_id?: number;
  account_login: string;
  account_type: string;
  account_avatar_url?: string | null;
  repository_selection?: string;
  repositories_count?: number;
  suspended?: boolean;
  linked?: boolean;
}

export interface GitHubAppStatus {
  configured: boolean;
  app_slug?: string | null;
  app_name?: string | null;
  install_url?: string | null;
  install_state?: string | null;
  installations: GitHubAppInstallation[];
}

export interface GitHubAppRepo {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  default_branch?: string;
  html_url?: string;
}

export interface GitHubAppInstallationRepos {
  installation_id: number;
  account_login?: string;
  link_token?: string | null;
  repositories: GitHubAppRepo[];
}

export interface LinkGitHubAppInstallationRequest {
  installation_id: number;
  install_state?: string;
  code?: string;
  link_token?: string;
  name?: string;
  default_size?: SandboxSize;
  required_labels?: string[];
  selected_repos?: string[];
  cache_snapshot_id?: string;
  enable_nested_kvm?: boolean;
  runner_group_id?: number;
  runner_group_name?: string;
  onboarding_scope?: GitHubActionsOnboardingScope;
  allowed_github_actors?: string[];
  runner_version?: string;
  auto_terminate_on_complete?: boolean;
  allow_public_repos?: boolean;
  allow_fork_prs?: boolean;
}

export interface LinkGitHubAppInstallationResponse {
  integration: GitHubActionsIntegration;
  webhook_url?: string;
  webhook_secret?: string;
}

export interface AuthMeResponse {
  authenticated?: boolean;
  user?: Record<string, unknown> | null;
  org?: Record<string, unknown> | null;
  orgs?: OrgSummaryView[];
  is_admin?: boolean;
  scopes?: string[];
  auth_kind?: string;
}

export interface BillingCheckoutRequest {
  plan?: SubscriptionPlan;
  topup_usd?: number;
  success_url?: string;
  cancel_url?: string;
}

export interface BillingCheckoutResponse {
  url: string;
  session_id?: string;
}

export interface BillingPortalRequest {
  return_url?: string;
}

export interface BillingPortalResponse {
  url: string;
}

export interface DebugArtifact {
  id: string;
  org_id: string;
  receipt_id?: string | null;
  sandbox_id: string;
  node_id: string;
  includes_ram: boolean;
  size_mib: number;
  vcpus: number;
  memory_mib: number;
  disk_gib: number;
  nested_kvm: boolean;
  failure_reason: string;
  exit_code?: number | null;
  recent_egress_trace: ReceiptEgressTraceEntry[];
  expires_at_unix: number;
  expired: boolean;
  console_url: string;
  debug_cli: string;
  created_at: string;
}

export interface FreezeDebugOptions {
  include_ram?: boolean;
  reason?: string;
  exit_code?: number;
  ttl_hours?: number;
}

export interface FreezeDebugResponse {
  artifact: DebugArtifact;
  receipt: SignedExecutionReceipt;
}

export interface DebugForkOptions {
  name?: string;
  network_policy?: NetworkPolicy;
}

export interface DebugForkResponse {
  sandbox: Sandbox;
  artifact_id: string;
  receipt_id?: string | null;
  fork_ms: number;
}

export interface ResetDoomLoopResponse {
  sandbox_id: string;
  reset: boolean;
}

export interface SandboxCheckpoint {
  id: string;
  org_id: string;
  sandbox_id: string;
  step_index: number;
  trigger: string;
  label: string;
  includes_ram: boolean;
  size_mib: number;
  zfs_snapshot_name: string;
  created_at: string;
  created_at_unix: number;
}

export interface CreateCheckpointOptions {
  label?: string;
  include_ram?: boolean;
  trigger?: string;
}

export interface CreateCheckpointResponse {
  checkpoint: SandboxCheckpoint;
  capture_ms: number;
  evicted_checkpoint_ids: string[];
}

export interface ListCheckpointsResponse {
  sandbox_id: string;
  rewind_buffer_size: number;
  auto_checkpoint_on_exec: boolean;
  checkpoints: SandboxCheckpoint[];
}

export interface RewindSandboxOptions {
  checkpoint_id?: string;
  steps?: number;
  fork_name?: string;
  network_policy?: NetworkPolicy;
}

export interface RewindSandboxResponse {
  mode: "in_place" | "fork" | string;
  sandbox: Sandbox;
  rewound_to_checkpoint_id: string;
  rewind_ms: number;
  pruned_newer_checkpoint_ids: string[];
}

export interface EgressCassetteSummary {
  id: string;
  org_id: string;
  name: string;
  description: string;
  source_sandbox_id?: string | null;
  domains: string[];
  entry_count: number;
  size_bytes: number;
  created_at: string;
  updated_at: string;
}

export interface EgressCassetteDetail extends EgressCassetteSummary {
  entries: VcrEntry[];
}

export interface CreateCassetteOptions {
  name: string;
  description?: string;
  domains?: string[];
  entries?: VcrEntry[];
}

export interface FlushVcrResponse {
  sandbox_id: string;
  cassette_id: string;
  flushed_entries: number;
  total_entries: number;
}

export interface RawRequestOptions {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  headers?: Record<string, string>;
  auth?: boolean;
  responseType?: "json" | "bytes" | "empty" | "raw";
  timeoutMs?: number;
  signal?: AbortSignal;
  retry?: boolean;
}

export interface Ring0ClientOptions {
  apiUrl?: string;
  edgeUrl?: string;
  apiKey?: string;
  /**
   * Explicitly allow sending API keys over non-loopback plaintext `http://` URLs.
   * Loopback hosts (`localhost`, `127.0.0.1`, `::1`) are always permitted for local testing.
   */
  allowInsecureHttp?: boolean;
  timeoutMs?: number;
  retryAttempts?: number;
  retryBaseMs?: number;
  maxRetryDelayMs?: number;
  fetch?: typeof globalThis.fetch;
  /** Enable automatic W3C `traceparent` generation/propagation and client span reporting. */
  otelEnabled?: boolean;
  /** Explicit W3C `traceparent` header value or callback returning one for parent span stitching. */
  traceparent?: string | (() => string | null | undefined);
  /** Optional duck-typed OpenTelemetry Tracer or span callback receiving `ring0.sandbox_id` attributes. */
  tracer?: Ring0TracerHook;
}

export interface Ring0ErrorDetails {
  status?: number;
  code?: string;
  body?: unknown;
  method?: string;
  path?: string;
  retryAfterSecs?: number;
  shouldRetry?: boolean;
  readonly requestId?: string;
  cause?: unknown;
}

interface InternalRequestOptions {
  body?: unknown;
  query?: Record<string, string | number | boolean | readonly string[] | undefined>;
  headers?: Record<string, string>;
  auth?: boolean;
  requireSecureTransport?: boolean;
  responseType?: "json" | "bytes" | "empty" | "raw";
  timeoutMs?: number;
  signal?: AbortSignal;
  retry?: boolean;
}

/**
 * Structured error thrown when the ring0.run Control Plane API returns a non-2xx response.
 */
export class Ring0Error extends Error {
  readonly status: number;
  readonly code: string;
  readonly body: unknown;
  readonly method?: string;
  readonly path?: string;
  readonly retryAfterSecs?: number;
  readonly shouldRetry?: boolean;
  readonly requestId?: string;

  constructor(message: string, details: Ring0ErrorDetails = {}) {
    super(message, details.cause !== undefined ? { cause: details.cause } : undefined);
    this.name = "Ring0Error";
    this.status = details.status ?? 0;
    this.code = details.code ?? "unknown_error";
    this.body = details.body;
    this.method = details.method;
    this.path = details.path;
    this.retryAfterSecs = details.retryAfterSecs;
    this.shouldRetry = details.shouldRetry;
    this.requestId = details.requestId;
  }
}

function parseRequestIdHeader(headers?: Headers | null): string | undefined {
  const raw = headers?.get("x-request-id") ?? headers?.get("request-id");
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

function normalizeApiBase(url?: string): string {
  const trimmed = typeof url === "string" ? url.trim() : "";
  let clean = (trimmed || DEFAULT_API_URL).replace(/\/+$/, "");
  if (clean.endsWith("/api/v1")) {
    clean = clean.slice(0, -"/api/v1".length);
  }
  return clean;
}

function normalizeEdgeBase(url?: string): string {
  const trimmed = typeof url === "string" ? url.trim() : "";
  return (trimmed || DEFAULT_EDGE_URL).replace(/\/+$/, "");
}

function isLoopbackHost(hostname?: string): boolean {
  if (!hostname) return false;
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h === "::1") return true;
  if (!/^127(?:\.\d{1,3}){3}$/.test(h)) return false;
  return h.split(".").every((part) => {
    const n = Number(part);
    return Number.isInteger(n) && n >= 0 && n <= 255;
  });
}

function isLocalOrIpHost(hostname?: string): boolean {
  if (!hostname) return false;
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost") return true;
  if (h.includes(":")) return true;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(h)) {
    return h.split(".").every((part) => {
      const n = Number(part);
      return Number.isInteger(n) && n >= 0 && n <= 255;
    });
  }
  return false;
}

const PREVIEW_SANDBOX_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function buildSandboxCreateBody(
  req: Partial<CreateSandboxRequest> & { auto_wake?: boolean },
  options: { includeCreateOnly?: boolean; includeNamedOnly?: boolean } = {},
): Record<string, unknown> {
  return stripUndefined({
    ...(options.includeNamedOnly ? { auto_wake: req.auto_wake } : {}),
    name: req.name,
    size: req.size,
    region: req.region,
    nested_kvm: req.nested_kvm,
    from_snapshot: req.from_snapshot,
    template: req.template,
    environment: req.environment,
    third_party: req.third_party,
    idle_hibernate_secs: req.idle_hibernate_secs,
    hard_ttl_secs: req.hard_ttl_secs,
    ttl_action: req.ttl_action,
    pre_hibernate_grace_secs: req.pre_hibernate_grace_secs,
    pre_delete_grace_secs: req.pre_delete_grace_secs,
    env_vars: req.env_vars,
    secrets: req.secrets,
    credential_packs: req.credential_packs,
    secret_files: req.secret_files,
    setup_script: req.setup_script,
    ssh_authorized_keys: req.ssh_authorized_keys,
    network_policy: req.network_policy,
    max_llm_spend_usd: req.max_llm_spend_usd,
    max_compute_cost_usd: req.max_compute_cost_usd,
    compute_cost_action: req.compute_cost_action,
    vlan: req.vlan,
    volumes: req.volumes,
    rewind_buffer_size: req.rewind_buffer_size,
    auto_checkpoint_on_exec: req.auto_checkpoint_on_exec,
    ephemeral: req.ephemeral,
    external_id: req.external_id,
    ...(options.includeCreateOnly ? { on_conflict: req.on_conflict } : {}),
    ttl_warning_secs: req.ttl_warning_secs,
    sleep_ttl_secs: req.sleep_ttl_secs,
    labels: req.labels,
  });
}

const ENCODED_TRAVERSAL_RE = /%(?:2e|2f|5c|00)/i;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;

/**
 * Validate a single URL path segment (ID or slug) before percent-encoding it into an API path.
 * Rejects empty strings, `.`, `..`, path separators, query/fragment delimiters, control
 * characters (including NUL), and pre-encoded traversal sequences (`%2e`, `%2f`, `%5c`, `%00`).
 */
export function validatePathSegment(name: string, value: unknown): string {
  if (value === undefined || value === null) {
    throw new Ring0Error(`${name} is required`, { code: "invalid_argument" });
  }
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Ring0Error(`Invalid ${name}: expected string`, { code: "invalid_argument" });
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new Ring0Error(`Invalid ${name}: must be a finite number`, { code: "invalid_argument" });
  }
  const str = typeof value === "number" ? String(value) : value;
  const trimmed = str.trim();
  if (trimmed.length === 0) {
    throw new Ring0Error(`Invalid ${name}: must not be empty`, { code: "invalid_argument" });
  }
  if (str === "." || str === ".." || trimmed === "." || trimmed === "..") {
    throw new Ring0Error(
      `Invalid ${name}: path traversal segments '.' and '..' are not allowed`,
      { code: "invalid_argument" },
    );
  }
  if (
    str.includes("/") ||
    str.includes("\\") ||
    str.includes("?") ||
    str.includes("#") ||
    CONTROL_CHAR_RE.test(str) ||
    ENCODED_TRAVERSAL_RE.test(str)
  ) {
    throw new Ring0Error(
      `Invalid ${name}: contains disallowed path separator, control, or encoded traversal characters`,
      { code: "invalid_argument" },
    );
  }
  return str;
}

function encodePathSegment(value: unknown, name = "path segment"): string {
  return encodeURIComponent(validatePathSegment(name, value));
}

/**
 * Validate a snapshot identifier (which may be a slash-delimited dataset snapshot path such as
 * `ring0/user-snapshots/sbx-abc@label`) before percent-encoding it into a single URL segment.
 */
export function validateSnapshotId(value: unknown, name = "snapshotId"): string {
  if (value === undefined || value === null) {
    throw new Ring0Error(`${name} is required`, { code: "invalid_argument" });
  }
  if (typeof value !== "string") {
    throw new Ring0Error(`Invalid ${name}: expected string`, { code: "invalid_argument" });
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed !== value) {
    throw new Ring0Error(`Invalid ${name}: must not be empty or have surrounding whitespace`, {
      code: "invalid_argument",
    });
  }
  if (
    value.startsWith("/") ||
    value.endsWith("/") ||
    value.includes("\\") ||
    value.includes("?") ||
    value.includes("#") ||
    /\s/.test(value) ||
    CONTROL_CHAR_RE.test(value) ||
    ENCODED_TRAVERSAL_RE.test(value)
  ) {
    throw new Ring0Error(
      `Invalid ${name}: contains disallowed separator, whitespace, control, or encoded traversal characters`,
      { code: "invalid_argument" },
    );
  }
  for (const part of value.split("/")) {
    if (!part || part === "." || part === "..") {
      throw new Ring0Error(
        `Invalid ${name}: path traversal or empty segments are not allowed`,
        { code: "invalid_argument" },
      );
    }
  }
  return value;
}

function encodeSnapshotId(value: unknown, name = "snapshotId"): string {
  return encodeURIComponent(validateSnapshotId(value, name));
}

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

/**
 * The API serves GitHub Actions integration views flattened at the top level
 * (`{ id, name, ..., webhook_secret }` or `{ id, name, ..., jobs }`), while the SDK exposes
 * the documented `{ integration, ... }` envelope. Accepts either form and returns the
 * integration view without the envelope-level `webhook_secret` and `jobs` fields.
 */
function unwrapGhaIntegration(data: Record<string, unknown>): GitHubActionsIntegration {
  const nested = data.integration;
  if (nested !== null && typeof nested === "object" && !Array.isArray(nested)) {
    return nested as GitHubActionsIntegration;
  }
  const { webhook_secret: _webhookSecret, jobs: _jobs, ...integration } = data;
  return integration as GitHubActionsIntegration;
}

function encodeBase64(data: Uint8Array | ArrayBuffer): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

const DEFAULT_USER_AGENT = "ring0-sdk-ts/0.14.0"; // x-release-please-version
const RETRYABLE_SERVER_STATUS = new Set([502, 503, 504]);
const DEFAULT_MAX_RETRY_DELAY_MS = 60_000;
const TRACEPARENT_RE = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/;
const ZERO_TRACE_ID = "00000000000000000000000000000000";
const ZERO_SPAN_ID = "0000000000000000";

function randomHexBytes(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteCount; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let hex = "";
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

/** Parse a W3C Trace Context `traceparent` header (`00-<32hex>-<16hex>-<2hex>`). */
export function parseTraceparent(raw: string): ParsedTraceparent | null {
  if (typeof raw !== "string") return null;
  const match = TRACEPARENT_RE.exec(raw.trim());
  if (!match) return null;
  const [, traceId, spanId, traceFlags] = match;
  if (traceId === ZERO_TRACE_ID || spanId === ZERO_SPAN_ID) return null;
  return { version: "00", traceId, spanId, traceFlags };
}

/** Return true when `raw` is a strictly valid W3C `traceparent` header. */
export function isValidTraceparent(raw: string): boolean {
  return parseTraceparent(raw) !== null;
}

/** Format a canonical W3C `traceparent` header string. */
export function formatTraceparent(traceId: string, spanId: string, sampled = true): string {
  return `00-${traceId}-${spanId}-${sampled ? "01" : "00"}`;
}

/** Generate a fresh W3C `traceparent` header, optionally inheriting `traceId` from a parent `traceparent`. */
export function generateTraceparent(parentTraceparent?: string | null): {
  traceparent: string;
  traceId: string;
  spanId: string;
  parentSpanId?: string;
} {
  const parent = parentTraceparent ? parseTraceparent(parentTraceparent) : null;
  let traceId = parent ? parent.traceId : randomHexBytes(16);
  if (traceId === ZERO_TRACE_ID) traceId = "00000000000000000000000000000001";
  let spanId = randomHexBytes(8);
  if (spanId === ZERO_SPAN_ID) spanId = "0000000000000001";
  const traceFlags = parent ? parent.traceFlags : "01";
  return {
    traceparent: `00-${traceId}-${spanId}-${traceFlags}`,
    traceId,
    spanId,
    parentSpanId: parent?.spanId,
  };
}

function extractSandboxIdFromPath(path: string): string | undefined {
  const match = /^\/sandboxes\/([^/?#]+)/.exec(path);
  if (!match) return undefined;
  const seg = decodeURIComponent(match[1]);
  return seg === "named" ? undefined : seg;
}

function extractSandboxIdFromBody(data: unknown): string | undefined {
  if (!data || typeof data !== "object") return undefined;
  const rec = data as Record<string, unknown>;
  if (typeof rec.id === "string" && rec.id.startsWith("sbx-")) {
    return rec.id;
  }
  if (rec.sandbox && typeof rec.sandbox === "object") {
    const nested = rec.sandbox as Record<string, unknown>;
    if (typeof nested.id === "string" && nested.id.length > 0) {
      return nested.id;
    }
  }
  return undefined;
}

function parseShouldRetryHeader(headerValue: string | null | undefined): boolean | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim().toLowerCase();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  return undefined;
}

function parseRetryAfterHeader(headerValue: string | null | undefined, nowMs = Date.now()): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (!trimmed) return undefined;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const secs = Number(trimmed);
    return Number.isFinite(secs) && secs >= 0 ? secs : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, (dateMs - nowMs) / 1000);
  }
  return undefined;
}

function parseRetryAfterBody(body: unknown): number | undefined {
  if (body !== null && typeof body === "object") {
    const val = (body as Record<string, unknown>).retry_after_secs;
    if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
      return val;
    }
  }
  return undefined;
}

function combineSignals(signal: AbortSignal | undefined, timeoutMs: number): AbortSignal | undefined {
  const timeout =
    timeoutMs > 0 && typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(timeoutMs)
      : undefined;
  if (signal && timeout) {
    if (typeof AbortSignal.any === "function") return AbortSignal.any([signal, timeout]);
    return signal;
  }
  return signal ?? timeout;
}

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Official zero-dependency TypeScript client for the ring0.run Control Plane API (`/api/v1`).
 */
export class Ring0Client {
  readonly apiUrl: string;
  readonly edgeUrl: string;
  readonly apiKey: string;
  readonly timeoutMs: number;
  readonly retryAttempts: number;
  readonly retryBaseMs: number;
  readonly maxRetryDelayMs: number;
  readonly otelEnabled: boolean;
  private readonly _allowInsecureHttp: boolean;
  private readonly _parsedApiUrl: URL;
  private readonly _traceparent?: string | (() => string | null | undefined);
  private readonly _tracer?: Ring0TracerHook;
  private readonly _fetch: typeof globalThis.fetch;

  constructor(options: Ring0ClientOptions = {}) {
    const env: Record<string, string | undefined> =
      typeof process !== "undefined" && process.env ? process.env : {};
    this.apiUrl = normalizeApiBase(options.apiUrl ?? env.RING0_API_URL ?? DEFAULT_API_URL);
    this.edgeUrl = normalizeEdgeBase(options.edgeUrl ?? env.RING0_EDGE_URL ?? DEFAULT_EDGE_URL);
    this.apiKey = options.apiKey ?? env.RING0_API_KEY ?? "";
    this._allowInsecureHttp = Boolean(options.allowInsecureHttp);
    try {
      this._parsedApiUrl = new URL(this.apiUrl);
    } catch {
      throw new Ring0Error(`Invalid Ring0 API URL: ${this.apiUrl}`, {
        code: "invalid_api_url",
      });
    }
    if (this.apiKey) {
      this._assertSecureTransport("API key");
    }
    this.timeoutMs = options.timeoutMs ?? 60_000;
    this.retryAttempts = Math.max(1, options.retryAttempts ?? 3);
    this.retryBaseMs = Math.max(1, options.retryBaseMs ?? 500);
    this.maxRetryDelayMs = Math.max(0, options.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS);
    this.otelEnabled = Boolean(options.otelEnabled ?? false);
    this._traceparent = options.traceparent;
    this._tracer = options.tracer;
    this._fetch = options.fetch ?? globalThis.fetch;

    if (typeof this._fetch !== "function") {
      throw new Ring0Error("No fetch implementation available (requires Node 20+ or custom fetch)", {
        code: "missing_fetch",
      });
    }
  }

  /**
   * Build the Wake-on-HTTP/WebSocket preview URL for a sandbox port.
   */
  previewUrl(sandboxId: string, port: number, subpath = ""): string {
    const validSandboxId = validatePathSegment("sandboxId", sandboxId);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Ring0Error(`invalid port: ${port}`, { code: "invalid_argument" });
    }
    const cleanSubpath = subpath
      ? subpath.startsWith("/")
        ? subpath
        : `/${subpath}`
      : "";
    try {
      const parsed = new URL(this.edgeUrl);
      const scheme = parsed.protocol.replace(/:$/, "");
      if (scheme && parsed.hostname && !isLocalOrIpHost(parsed.hostname)) {
        if (
          !PREVIEW_SANDBOX_LABEL_RE.test(validSandboxId) ||
          `${validSandboxId}-${port}`.length > 63
        ) {
          throw new Ring0Error(`Invalid sandboxId for preview subdomain: ${sandboxId}`, {
            code: "invalid_argument",
          });
        }
        const authority = parsed.port ? `${parsed.hostname}:${parsed.port}` : parsed.hostname;
        return `${scheme}://${validSandboxId}-${port}.${authority}${cleanSubpath}`;
      }
    } catch (err) {
      if (err instanceof Ring0Error) throw err;
    }
    return `${this.edgeUrl}/s/${encodeURIComponent(validSandboxId)}/${port}${cleanSubpath}`;
  }

  private _assertSecureTransport(credentialKind = "credentials"): void {
    if (
      !this._allowInsecureHttp &&
      this._parsedApiUrl.protocol !== "https:" &&
      !(this._parsedApiUrl.protocol === "http:" && isLoopbackHost(this._parsedApiUrl.hostname))
    ) {
      throw new Ring0Error(
        `Refusing to send ${credentialKind} over non-loopback plaintext HTTP URL: ${this.apiUrl}`,
        { code: "insecure_api_url" },
      );
    }
  }

  private async _request<T = unknown>(
    method: string,
    path: string,
    opts: InternalRequestOptions = {},
  ): Promise<T> {
    const {
      body,
      query,
      headers: extraHeaders = {},
      auth = true,
      requireSecureTransport = false,
      responseType = "json",
      timeoutMs = this.timeoutMs,
      signal,
      retry = false,
    } = opts;

    let url = `${this.apiUrl}/api/v1${path}`;
    if (query) {
      const params = new URLSearchParams();
      for (const [key, val] of Object.entries(query)) {
        if (Array.isArray(val)) {
          for (const item of val) {
            if (item !== undefined && item !== null) {
              params.append(key, String(item));
            }
          }
        } else if (val !== undefined && val !== null) {
          params.set(key, String(val));
        }
      }
      const qs = params.toString();
      if (qs) {
        url += `?${qs}`;
      }
    }

    const headers: Record<string, string> = { ...extraHeaders };
    if (!Object.keys(headers).some((k) => k.toLowerCase() === "user-agent")) {
      headers["User-Agent"] = DEFAULT_USER_AGENT;
    }
    if (auth && this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`;
    }
    if (
      requireSecureTransport ||
      Object.keys(headers).some((k) => k.toLowerCase() === "authorization")
    ) {
      this._assertSecureTransport(requireSecureTransport ? "OIDC token" : "credentials");
    }

    const explicitTpKey = Object.keys(headers).find((k) => k.toLowerCase() === "traceparent");
    const rawExplicitTp = explicitTpKey ? headers[explicitTpKey] : undefined;
    const configuredTp =
      typeof this._traceparent === "function" ? this._traceparent() : this._traceparent;
    const parentTpCandidate = rawExplicitTp ?? configuredTp ?? undefined;
    const validParentTp =
      typeof parentTpCandidate === "string" && isValidTraceparent(parentTpCandidate)
        ? parentTpCandidate.trim()
        : undefined;
    const tracingActive =
      this.otelEnabled || this._tracer !== undefined || validParentTp !== undefined;

    const spanName = `ring0.${method.toUpperCase()} ${path}`;
    const spanStartMs = Date.now();
    const spanAttrs: Record<string, string | number | boolean> = {
      "http.request.method": method.toUpperCase(),
      "url.path": path,
    };
    const pathSandboxId = extractSandboxIdFromPath(path);
    if (pathSandboxId) {
      spanAttrs["ring0.sandbox_id"] = pathSandboxId;
    }

    let otelSpan: Ring0OtelSpanLike | undefined;
    let activeTraceId = "";
    let activeSpanId = "";
    let activeParentSpanId: string | undefined;
    let activeTraceparent: string | undefined;

    if (tracingActive) {
      if (this._tracer && typeof this._tracer === "object" && typeof this._tracer.startSpan === "function") {
        otelSpan = this._tracer.startSpan(spanName, { attributes: { ...spanAttrs } });
      }
      const spanCtx = otelSpan?.spanContext?.();
      if (
        spanCtx &&
        typeof spanCtx.traceId === "string" &&
        typeof spanCtx.spanId === "string" &&
        isValidTraceparent(formatTraceparent(spanCtx.traceId, spanCtx.spanId, (spanCtx.traceFlags ?? 1) !== 0))
      ) {
        activeTraceId = spanCtx.traceId;
        activeSpanId = spanCtx.spanId;
        activeParentSpanId = validParentTp ? parseTraceparent(validParentTp)?.spanId : undefined;
        activeTraceparent = formatTraceparent(
          spanCtx.traceId,
          spanCtx.spanId,
          (spanCtx.traceFlags ?? 1) !== 0,
        );
      } else if (rawExplicitTp && validParentTp) {
        const parsed = parseTraceparent(validParentTp)!;
        activeTraceId = parsed.traceId;
        activeSpanId = parsed.spanId;
        activeTraceparent = validParentTp;
      } else if (validParentTp && !this.otelEnabled && this._tracer === undefined) {
        const parsed = parseTraceparent(validParentTp)!;
        activeTraceId = parsed.traceId;
        activeSpanId = parsed.spanId;
        activeTraceparent = validParentTp;
      } else {
        const generated = generateTraceparent(validParentTp);
        activeTraceId = generated.traceId;
        activeSpanId = generated.spanId;
        activeParentSpanId = generated.parentSpanId;
        activeTraceparent = generated.traceparent;
      }
      if (!explicitTpKey && activeTraceparent) {
        headers["traceparent"] = activeTraceparent;
      }
    }

    const finishSpan = (status: "ok" | "error", httpStatus?: number, resultData?: unknown, errMsg?: string) => {
      if (!tracingActive) return;
      if (httpStatus !== undefined && httpStatus > 0) {
        spanAttrs["http.response.status_code"] = httpStatus;
        otelSpan?.setAttribute?.("http.response.status_code", httpStatus);
      }
      const bodySbxId = extractSandboxIdFromBody(resultData);
      if (bodySbxId && !spanAttrs["ring0.sandbox_id"]) {
        spanAttrs["ring0.sandbox_id"] = bodySbxId;
        otelSpan?.setAttribute?.("ring0.sandbox_id", bodySbxId);
      }
      if (status === "error") {
        otelSpan?.setStatus?.({ code: 2, message: errMsg });
      } else {
        otelSpan?.setStatus?.({ code: 1 });
      }
      otelSpan?.end?.();
      if (activeTraceparent) {
        const record: Ring0SpanRecord = {
          name: spanName,
          traceId: activeTraceId,
          spanId: activeSpanId,
          parentSpanId: activeParentSpanId,
          traceparent: activeTraceparent,
          startTimeMs: spanStartMs,
          endTimeMs: Date.now(),
          attributes: { ...spanAttrs },
          status,
          error: errMsg,
        };
        if (typeof this._tracer === "function") {
          this._tracer(record);
        } else if (this._tracer && typeof this._tracer.onSpan === "function") {
          this._tracer.onSpan(record);
        }
      }
    };

    const serializedBody = body !== undefined ? JSON.stringify(body) : undefined;
    if (serializedBody !== undefined) {
      headers["Content-Type"] = headers["Content-Type"] ?? "application/json";
    }

    const maxAttempts = this.retryAttempts;
    let response: Response | undefined;
    try {
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        const init: RequestInit = {
          method,
          headers,
          body: serializedBody,
          redirect: "manual",
        };
        const effectiveSignal = combineSignals(signal, timeoutMs);
        if (effectiveSignal) {
          init.signal = effectiveSignal;
        }
        try {
          response = await this._fetch(url, init);
        } catch (err: unknown) {
          if (signal?.aborted) {
            throw err;
          }
          const errMsg = err instanceof Error ? err.message : String(err);
          throw new Ring0Error(`Network request failed (${method} ${path}): ${errMsg}`, {
            status: 0,
            code: "network_error",
            method,
            path,
            cause: err,
          });
        }

        if (
          response.type === "opaqueredirect" ||
          (response.status >= 300 && response.status < 400)
        ) {
          await response.body?.cancel().catch(() => {});
          const location = response.headers?.get("location");
          const targetSuffix = location ? ` to ${location}` : "";
          throw new Ring0Error(
            `HTTP redirect (${response.status || "opaque"})${targetSuffix} is not permitted by Ring0Client`,
            {
              status: response.status,
              code: "redirect_not_allowed",
              method,
              path,
              requestId: parseRequestIdHeader(response.headers),
            },
          );
        }

        if (response.ok) break;
        const shouldRetryHeader = parseShouldRetryHeader(response.headers?.get("should-retry"));
        const headerRetryAfter = parseRetryAfterHeader(response.headers?.get("retry-after"));
        let preReadText: string | undefined;
        let retryAfterSecs = headerRetryAfter;

        if (shouldRetryHeader === false) {
          await this._throwApiError(response, method, path, preReadText, retryAfterSecs, false);
        }

        if (response.status === 429) {
          if (retryAfterSecs === undefined) {
            preReadText = await response.text().catch(() => "");
            try {
              const parsed = preReadText ? JSON.parse(preReadText) : undefined;
              retryAfterSecs = parseRetryAfterBody(parsed);
            } catch {
              retryAfterSecs = undefined;
            }
          }
          // Only retry HTTP 429 when the server signals a transient backoff via Retry-After,
          // retry_after_secs, or explicit Should-Retry: true. Plan/quota/limit 429s omit both.
          if (attempt + 1 < maxAttempts && (retryAfterSecs !== undefined || shouldRetryHeader === true)) {
            if (preReadText === undefined) {
              await response.body?.cancel().catch(() => {});
            }
            const delayMs =
              retryAfterSecs !== undefined
                ? Math.min(Math.max(0, Math.round(retryAfterSecs * 1000)), this.maxRetryDelayMs)
                : Math.min(this.retryBaseMs * 2 ** attempt, 10_000);
            await sleepWithSignal(delayMs, signal);
            continue;
          }
        } else if (retry && attempt + 1 < maxAttempts && RETRYABLE_SERVER_STATUS.has(response.status)) {
          await response.body?.cancel().catch(() => {});
          const delayMs =
            headerRetryAfter !== undefined
              ? Math.min(Math.max(0, Math.round(headerRetryAfter * 1000)), this.maxRetryDelayMs)
              : Math.min(this.retryBaseMs * 2 ** attempt, 10_000);
          await sleepWithSignal(delayMs, signal);
          continue;
        }

        await this._throwApiError(response, method, path, preReadText, retryAfterSecs, shouldRetryHeader);
      }

      if (!response) {
        throw new Ring0Error(`Request failed (${method} ${path})`, {
          status: 0,
          code: "network_error",
          method,
          path,
        });
      }

      if (responseType === "raw") {
        finishSpan("ok", response.status);
        return response as T;
      }

      if (responseType === "empty" || response.status === 204) {
        finishSpan("ok", response.status);
        return undefined as T;
      }

      if (responseType === "bytes") {
        const buf = await response.arrayBuffer();
        finishSpan("ok", response.status);
        return new Uint8Array(buf) as T;
      }

      const text = await response.text();
      if (!text) {
        finishSpan("ok", response.status);
        return undefined as T;
      }
      let parsedJson: T;
      try {
        parsedJson = JSON.parse(text) as T;
      } catch (err: unknown) {
        throw new Ring0Error(`Failed to parse JSON response for ${method} ${path}`, {
          status: response.status,
          code: "invalid_json",
          body: text,
          method,
          path,
          requestId: parseRequestIdHeader(response.headers),
          cause: err,
        });
      }
      finishSpan("ok", response.status, parsedJson);
      return parsedJson;
    } catch (err: unknown) {
      const httpStatus = err instanceof Ring0Error ? err.status : response?.status;
      const errMsg = err instanceof Error ? err.message : String(err);
      otelSpan?.recordException?.(err);
      finishSpan("error", httpStatus, undefined, errMsg);
      throw err;
    }
  }

  private async _throwApiError(
    response: Response,
    method: string,
    path: string,
    preReadText?: string,
    retryAfterSecs?: number,
    shouldRetry?: boolean,
  ): Promise<never> {
    const rawText = preReadText !== undefined ? preReadText : await response.text().catch(() => "");
    let parsed: unknown;
    try {
      parsed = rawText ? JSON.parse(rawText) : undefined;
    } catch {
      parsed = undefined;
    }

    const parsedObj =
      parsed !== null && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : undefined;
    const code =
      typeof parsedObj?.error === "string" ? parsedObj.error : `http_${response.status}`;
    const message =
      typeof parsedObj?.message === "string"
        ? parsedObj.message
        : rawText || response.statusText || `HTTP ${response.status}`;
    const effectiveRetryAfter =
      retryAfterSecs ??
      parseRetryAfterHeader(response.headers?.get("retry-after")) ??
      parseRetryAfterBody(parsed);
    const effectiveShouldRetry =
      shouldRetry ?? parseShouldRetryHeader(response.headers?.get("should-retry"));
    const requestId = parseRequestIdHeader(response.headers);

    throw new Ring0Error(`ring0 API error (${response.status} ${code}): ${message}`, {
      status: response.status,
      code,
      body: parsed ?? rawText,
      method,
      path,
      retryAfterSecs: effectiveRetryAfter,
      shouldRetry: effectiveShouldRetry,
      requestId,
    });
  }

  // -------------------------------------------------------------------------
  // Health, WebSocket Auth & Infrastructure
  // -------------------------------------------------------------------------

  /** GET /api/v1/health (unauthenticated) */
  async health(): Promise<HealthResponse> {
    return this._request<HealthResponse>("GET", "/health", { auth: false });
  }

  /** POST /api/v1/ws/ticket (issue short-lived single-use WebSocket ticket) */
  async createWsTicket(): Promise<WsTicketResponse> {
    return this._request<WsTicketResponse>("POST", "/ws/ticket");
  }

  /** GET /api/v1/console/overview */
  async getConsoleOverview(): Promise<ConsoleOverview> {
    return this._request<ConsoleOverview>("GET", "/console/overview");
  }

  /** GET /api/v1/billing/plans (unauthenticated) */
  async getBillingPlans(): Promise<BillingPlansResponse> {
    return this._request<BillingPlansResponse>("GET", "/billing/plans", { auth: false });
  }

  /** GET /api/v1/billing/balance */
  async getBalance(): Promise<BalanceSummary> {
    return this._request<BalanceSummary>("GET", "/billing/balance");
  }

  /** GET /api/v1/billing/usage */
  async getBillingUsage(
    options?: BillingUsageOptions,
    signal?: AbortSignal,
  ): Promise<BillingUsageReport> {
    const labelList: string[] = [];
    if (options?.label) {
      if (Array.isArray(options.label)) {
        labelList.push(...options.label);
      } else {
        labelList.push(options.label);
      }
    }
    if (options?.labels) {
      for (const [k, v] of Object.entries(options.labels)) {
        labelList.push(`${k}:${v}`);
      }
    }
    const query = options
      ? {
          from: options.from !== undefined ? String(options.from) : undefined,
          to: options.to !== undefined ? String(options.to) : undefined,
          group_by: options.group_by,
          label: labelList.length > 0 ? labelList : undefined,
          label_key: options.label_key,
          label_value: options.label_value,
          sandbox_id: options.sandbox_id,
          include_deleted: options.include_deleted,
          limit: options.limit,
        }
      : undefined;
    return this._request<BillingUsageReport>("GET", "/billing/usage", {
      query,
      signal,
      retry: true,
    });
  }

  /** GET /api/v1/billing/usage/sandboxes/{id} */
  async getSandboxUsage(
    sandboxId: string,
    signal?: AbortSignal,
  ): Promise<SandboxUsageDetail> {
    return this._request<SandboxUsageDetail>(
      "GET",
      `/billing/usage/sandboxes/${encodePathSegment(sandboxId)}`,
      { signal, retry: true },
    );
  }

  /** GET /api/v1/nodes */
  async listNodes(): Promise<NodeInfo[]> {
    return this._request<NodeInfo[]>("GET", "/nodes");
  }

  // -------------------------------------------------------------------------
  // Sandbox Lifecycle & Telemetry
  // -------------------------------------------------------------------------

  /** POST /api/v1/sandboxes */
  async createSandbox(req: CreateSandboxRequest = {}, signal?: AbortSignal): Promise<Sandbox> {
    const payload = buildSandboxCreateBody(req, { includeCreateOnly: true });
    const idempotencyKey = req.idempotency_key || crypto.randomUUID();
    const headers = { "Idempotency-Key": idempotencyKey };
    return this._request<Sandbox>("POST", "/sandboxes", {
      body: payload,
      headers,
      signal,
      timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      retry: true,
    });
  }

  /** PUT /api/v1/sandboxes/named/{name} */
  async getOrCreateSandbox(
    name: string,
    req: PutNamedSandboxRequest = {},
    signal?: AbortSignal,
  ): Promise<NamedSandboxResult> {
    const payload = buildSandboxCreateBody(req, { includeNamedOnly: true });
    const safeName = encodePathSegment(name, "name");
    return this._request<NamedSandboxResult>(
      "PUT",
      `/sandboxes/named/${safeName}`,
      {
        body: payload,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
        retry: true,
      },
    );
  }

  /** GET /api/v1/sandboxes/named/{name} */
  async getNamedSandbox(name: string, signal?: AbortSignal): Promise<Sandbox> {
    const safeName = encodePathSegment(name, "name");
    return this._request<Sandbox>(
      "GET",
      `/sandboxes/named/${safeName}`,
      {
        signal,
        retry: true,
      },
    );
  }

  /** GET /api/v1/sandboxes */
  async listSandboxes(
    options?: ListSandboxesOptions,
    signal?: AbortSignal,
  ): Promise<Sandbox[]>;
  async listSandboxes(signal?: AbortSignal): Promise<Sandbox[]>;
  async listSandboxes(
    optionsOrSignal?: ListSandboxesOptions | AbortSignal,
    signal?: AbortSignal,
  ): Promise<Sandbox[]> {
    const isSignal =
      optionsOrSignal !== undefined &&
      optionsOrSignal !== null &&
      typeof optionsOrSignal === "object" &&
      "aborted" in optionsOrSignal &&
      typeof (optionsOrSignal as AbortSignal).addEventListener === "function";
    const opts: ListSandboxesOptions | undefined = isSignal
      ? undefined
      : (optionsOrSignal as ListSandboxesOptions | undefined);
    const effectiveSignal: AbortSignal | undefined = isSignal
      ? (optionsOrSignal as AbortSignal)
      : signal;
    const labelList: string[] = [];
    if (opts?.label) {
      if (Array.isArray(opts.label)) {
        labelList.push(...opts.label);
      } else {
        labelList.push(opts.label);
      }
    }
    if (opts?.labels) {
      for (const [k, v] of Object.entries(opts.labels)) {
        labelList.push(`${k}:${v}`);
      }
    }
    const query = opts
      ? {
          state: opts.state,
          size: opts.size,
          name: opts.name,
          label: labelList.length > 0 ? labelList : undefined,
          label_key: opts.label_key,
          label_value: opts.label_value,
          limit: opts.limit,
          offset: opts.offset,
        }
      : undefined;
    return this._request<Sandbox[]>("GET", "/sandboxes", {
      query,
      signal: effectiveSignal,
      retry: true,
    });
  }

  /** GET /api/v1/sandboxes/{id} */
  async getSandbox(id: string, signal?: AbortSignal): Promise<Sandbox> {
    return this._request<Sandbox>("GET", `/sandboxes/${encodePathSegment(id)}`, {
      signal,
      retry: true,
    });
  }

  /** PATCH /api/v1/sandboxes/{id} */
  async updateSandbox(
    id: string,
    patch: UpdateSandboxRequest = {},
    signal?: AbortSignal,
  ): Promise<Sandbox> {
    const payload = stripUndefined({
      name: patch.name,
      idle_hibernate_secs: patch.idle_hibernate_secs,
      hard_ttl_secs: patch.hard_ttl_secs,
      ttl_action: patch.ttl_action,
      max_compute_cost_usd: patch.max_compute_cost_usd,
      compute_cost_action: patch.compute_cost_action,
      pre_hibernate_grace_secs: patch.pre_hibernate_grace_secs,
      pre_delete_grace_secs: patch.pre_delete_grace_secs,
      ttl_warning_secs: patch.ttl_warning_secs,
      sleep_ttl_secs: patch.sleep_ttl_secs,
      labels: patch.labels,
    });
    return this._request<Sandbox>("PATCH", `/sandboxes/${encodePathSegment(id)}`, {
      body: payload,
      signal,
    });
  }

  /** PATCH /api/v1/sandboxes/{id}/resize */
  async resizeSandbox(
    id: string,
    req: ResizeSandboxRequest,
    signal?: AbortSignal,
  ): Promise<ResizeSandboxResponse> {
    return this._request<ResizeSandboxResponse>(
      "PATCH",
      `/sandboxes/${encodePathSegment(id)}/resize`,
      {
        body: { size: req.size },
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      },
    );
  }

  /** DELETE /api/v1/sandboxes/{id} (204 No Content) */
  async destroySandbox(id: string, signal?: AbortSignal): Promise<void> {
    await this._request<void>("DELETE", `/sandboxes/${encodePathSegment(id)}`, {
      responseType: "empty",
      signal,
      retry: true,
    });
  }

  /** POST /api/v1/sandboxes/{id}/hibernate */
  async hibernateSandbox(
    id: string,
    opts: HibernateRequest = {},
    signal?: AbortSignal,
  ): Promise<HibernateResponse> {
    const payload = stripUndefined({
      upload_to_r2: opts.archive ?? opts.upload_to_r2,
      sleep_ttl_secs: opts.sleep_ttl_secs,
    });
    const hasBody = Object.keys(payload).length > 0;
    return this._request<HibernateResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/hibernate`,
      {
        body: hasBody ? payload : undefined,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      },
    );
  }

  /** POST /api/v1/sandboxes/{id}/wake */
  async wakeSandbox(
    id: string,
    opts: WakeRequest = {},
    signal?: AbortSignal,
  ): Promise<WakeResponse> {
    const payload = stripUndefined({
      reason: opts.reason,
      reboot: opts.reboot,
    });
    const hasBody = Object.keys(payload).length > 0;
    return this._request<WakeResponse>("POST", `/sandboxes/${encodePathSegment(id)}/wake`, {
      body: hasBody ? payload : undefined,
      signal,
      timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      retry: !opts.reboot,
    });
  }

  /** GET /api/v1/sandboxes/{id}/keep-awake */
  async getKeepAwake(id: string, signal?: AbortSignal): Promise<KeepAwakeLease> {
    return this._request<KeepAwakeLease>("GET", `/sandboxes/${encodePathSegment(id)}/keep-awake`, {
      signal,
      retry: true,
    });
  }

  /** POST /api/v1/sandboxes/{id}/keep-awake */
  async setKeepAwake(
    id: string,
    durationSecs: number,
    signal?: AbortSignal,
  ): Promise<KeepAwakeLease> {
    return this._request<KeepAwakeLease>("POST", `/sandboxes/${encodePathSegment(id)}/keep-awake`, {
      body: { duration_secs: durationSecs },
      signal,
    });
  }

  /** DELETE /api/v1/sandboxes/{id}/keep-awake */
  async releaseKeepAwake(id: string, signal?: AbortSignal): Promise<KeepAwakeLease> {
    return this._request<KeepAwakeLease>(
      "DELETE",
      `/sandboxes/${encodePathSegment(id)}/keep-awake`,
      {
        signal,
        retry: true,
      },
    );
  }

  /** GET /api/v1/sandboxes/{id}/timeline */
  async getSandboxTimeline(
    id: string,
    query: SandboxTimelineQuery = {},
    signal?: AbortSignal,
  ): Promise<SandboxTimelineResponse> {
    return this._request<SandboxTimelineResponse>(
      "GET",
      `/sandboxes/${encodePathSegment(id)}/timeline`,
      {
        query: {
          since: query.since,
          until: query.until,
          limit: query.limit,
          cursor: query.cursor,
        },
        signal,
        retry: true,
      },
    );
  }

  /** POST /api/v1/docs/ask */
  async askDocs(
    query: string,
    opts: { limit?: number; signal?: AbortSignal } = {},
  ): Promise<DocsAskResponse> {
    const payload = stripUndefined({
      query,
      limit: opts.limit,
    });
    return this._request<DocsAskResponse>("POST", "/docs/ask", {
      body: payload,
      signal: opts.signal,
      retry: true,
    });
  }

  /** POST /api/v1/sandboxes/{id}/fork */
  async forkSandbox(
    id: string,
    opts: ForkRequest = {},
    signal?: AbortSignal,
  ): Promise<Sandbox> {
    const payload = stripUndefined({
      name: opts.name,
      mode: opts.mode,
      network_policy: opts.network_policy,
      from_checkpoint_id: opts.from_checkpoint_id,
      ephemeral: opts.ephemeral,
      sleep_ttl_secs: opts.sleep_ttl_secs,
      labels: opts.labels,
    });
    const hasBody = Object.keys(payload).length > 0;
    const idempotencyKey = opts.idempotency_key?.trim() || crypto.randomUUID();
    const headers = { "Idempotency-Key": idempotencyKey };
    return this._request<Sandbox>("POST", `/sandboxes/${encodePathSegment(id)}/fork`, {
      body: hasBody ? payload : undefined,
      headers,
      signal,
      timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      retry: true,
    });
  }

  /** POST /api/v1/sandboxes/{id}/preview-token */
  async createPreviewToken(
    id: string,
    opts: PreviewTokenRequest = {},
    signal?: AbortSignal,
  ): Promise<PreviewTokenResponse> {
    const payload = stripUndefined({
      port: opts.port,
      ttl_secs: opts.ttl_secs,
    });
    return this._request<PreviewTokenResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/preview-token`,
      {
        body: payload,
        signal,
      },
    );
  }

  /** GET /api/v1/sandboxes/{id}/preview-ports */
  async listPreviewPorts(id: string, signal?: AbortSignal): Promise<PreviewPortsResponse> {
    return this._request<PreviewPortsResponse>(
      "GET",
      `/sandboxes/${encodePathSegment(id)}/preview-ports`,
      { signal },
    );
  }

  /** PUT /api/v1/sandboxes/{id}/preview-ports */
  async setPreviewPorts(
    id: string,
    ports: PreviewPortPolicyInput[],
    signal?: AbortSignal,
  ): Promise<SetPreviewPortsResponse> {
    return this._request<SetPreviewPortsResponse>(
      "PUT",
      `/sandboxes/${encodePathSegment(id)}/preview-ports`,
      {
        body: { ports },
        signal,
      },
    );
  }

  /** DELETE /api/v1/sandboxes/{id}/preview-ports/{port} */
  async deletePreviewPort(
    id: string,
    port: number,
    signal?: AbortSignal,
  ): Promise<DeletePreviewPortResponse> {
    return this._request<DeletePreviewPortResponse>(
      "DELETE",
      `/sandboxes/${encodePathSegment(id)}/preview-ports/${encodePathSegment(String(port))}`,
      { signal },
    );
  }

  /** POST /api/v1/sandboxes/{id}/recover */
  async recoverSandbox(
    id: string,
    req: RecoverSandboxRequest,
    signal?: AbortSignal,
  ): Promise<Sandbox> {
    const payload = stripUndefined({
      snapshot_id: req.snapshot_id,
      name: req.name,
    });
    const idempotencyKey = req.idempotency_key?.trim() || crypto.randomUUID();
    const headers = { "Idempotency-Key": idempotencyKey };
    return this._request<Sandbox>("POST", `/sandboxes/${encodePathSegment(id)}/recover`, {
      body: payload,
      headers,
      timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      retry: true,
      signal,
    });
  }

  /** GET /api/v1/sandboxes/{id}/metrics */
  async getSandboxMetrics(
    id: string,
    query: SandboxMetricsQuery = {},
  ): Promise<SandboxMetricsResponse> {
    return this._request<SandboxMetricsResponse>(
      "GET",
      `/sandboxes/${encodePathSegment(id)}/metrics`,
      {
        query: {
          range: query.range,
        },
      },
    );
  }

  /** GET /api/v1/sandboxes/{id}/right-sizing */
  async getSandboxRightSizing(
    id: string,
    query: SandboxMetricsQuery = {},
    signal?: AbortSignal,
  ): Promise<RightSizingAdvice> {
    return this._request<RightSizingAdvice>(
      "GET",
      `/sandboxes/${encodePathSegment(id)}/right-sizing`,
      {
        query: {
          range: query.range,
        },
        signal,
      },
    );
  }

  /** POST /api/v1/sandboxes/{id}/stop */
  async stopSandbox(
    id: string,
    opts: StopRequest = {},
    signal?: AbortSignal,
  ): Promise<StopResponse> {
    const payload = stripUndefined({
      take_final_snapshot: opts.take_final_snapshot,
    });
    const hasBody = Object.keys(payload).length > 0;
    return this._request<StopResponse>("POST", `/sandboxes/${encodePathSegment(id)}/stop`, {
      body: hasBody ? payload : undefined,
      signal,
    });
  }

  // -------------------------------------------------------------------------
  // Execution & Filesystem
  // -------------------------------------------------------------------------

  /** POST /api/v1/sandboxes/{id}/commands */
  async exec(id: string, req: ExecRequest, signal?: AbortSignal): Promise<ExecResponse>;
  async exec(
    id: string,
    cmd: string,
    opts?: Omit<ExecRequest, "cmd">,
    signal?: AbortSignal,
  ): Promise<ExecResponse>;
  async exec(
    id: string,
    cmdOrReq: string | ExecRequest,
    extraOptsOrSignal?: Omit<ExecRequest, "cmd"> | AbortSignal,
    maybeSignal?: AbortSignal,
  ): Promise<ExecResponse> {
    const isSignalArg =
      typeof AbortSignal !== "undefined" && extraOptsOrSignal instanceof AbortSignal;
    const req: ExecRequest =
      typeof cmdOrReq === "string"
        ? { cmd: cmdOrReq, ...(isSignalArg ? {} : (extraOptsOrSignal ?? {})) }
        : { ...cmdOrReq };
    const signal = isSignalArg ? extraOptsOrSignal : maybeSignal;

    const payload = stripUndefined({
      cmd: req.cmd,
      cwd: req.cwd,
      env: req.env,
      timeout_secs: req.timeout_secs,
      stdin: req.stdin,
      max_output_bytes: req.max_output_bytes,
    });
    // The server applies SERVER_DEFAULT_EXEC_TIMEOUT_SECS when timeout_secs is omitted or 0, so the
    // client request timeout always needs headroom over the effective server-side command timeout.
    const serverTimeoutSecs =
      typeof req.timeout_secs === "number" && req.timeout_secs > 0
        ? req.timeout_secs
        : SERVER_DEFAULT_EXEC_TIMEOUT_SECS;
    const timeoutMs =
      this.timeoutMs > 0
        ? Math.max(this.timeoutMs, (serverTimeoutSecs + 15) * 1000)
        : this.timeoutMs;

    const headers = req.idempotency_key ? { "Idempotency-Key": req.idempotency_key } : undefined;
    return this._request<ExecResponse>("POST", `/sandboxes/${encodePathSegment(id)}/commands`, {
      body: payload,
      headers,
      timeoutMs,
      signal,
    });
  }

  /** POST /api/v1/sandboxes/{id}/runs (durable detached execution with cursor resume) */
  async startRun(id: string, req: StartRunRequest, signal?: AbortSignal): Promise<RunStatus> {
    const payload = stripUndefined({
      cmd: req.cmd,
      cwd: req.cwd,
      env: req.env,
      timeout_secs: req.timeout_secs,
      max_output_bytes: req.max_output_bytes,
      freeze_on_failure: req.freeze_on_failure,
      freeze_ttl_hours: req.freeze_ttl_hours,
      callback_url: req.callback_url,
      callback_secret: req.callback_secret,
    });
    const headers = req.idempotency_key ? { "Idempotency-Key": req.idempotency_key } : undefined;
    return this._request<RunStatus>("POST", `/sandboxes/${encodePathSegment(id)}/runs`, {
      body: payload,
      headers,
      signal,
      retry: Boolean(req.idempotency_key),
    });
  }

  /** GET /api/v1/sandboxes/{id}/runs */
  async listRuns(id: string, signal?: AbortSignal): Promise<RunStatus[]> {
    return this._request<RunStatus[]>("GET", `/sandboxes/${encodePathSegment(id)}/runs`, {
      signal,
      retry: true,
    });
  }

  /** GET /api/v1/sandboxes/{id}/runs/{run_id} */
  async getRun(id: string, runId: string, signal?: AbortSignal): Promise<RunStatus> {
    return this._request<RunStatus>(
      "GET",
      `/sandboxes/${encodePathSegment(id)}/runs/${encodePathSegment(runId)}`,
      { signal, retry: true },
    );
  }

  /** GET /api/v1/sandboxes/{id}/runs/{run_id}/output?offset=... */
  async readRunOutput(
    id: string,
    runId: string,
    opts: ReadRunOutputOptions = {},
    signal?: AbortSignal,
  ): Promise<ReadRunOutputResponse> {
    return this._request<ReadRunOutputResponse>(
      "GET",
      `/sandboxes/${encodePathSegment(id)}/runs/${encodePathSegment(runId)}/output`,
      {
        query: {
          offset: opts.offset,
          limit: opts.limit,
          wait_ms: opts.wait_ms,
        },
        signal,
        retry: true,
      },
    );
  }

  /** POST /api/v1/sandboxes/{id}/runs/{run_id}/wait?timeout_secs=... */
  async waitRun(
    id: string,
    runId: string,
    opts: WaitRunOptions = {},
    signal?: AbortSignal,
  ): Promise<RunStatus> {
    const serverTimeoutSecs =
      typeof opts.timeout_secs === "number" && opts.timeout_secs > 0
        ? Math.min(opts.timeout_secs, 120)
        : 30;
    const timeoutMs =
      this.timeoutMs > 0
        ? Math.max(this.timeoutMs, (serverTimeoutSecs + 15) * 1000)
        : this.timeoutMs;
    return this._request<RunStatus>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/runs/${encodePathSegment(runId)}/wait`,
      {
        query: { timeout_secs: opts.timeout_secs },
        body: {},
        timeoutMs,
        signal,
      },
    );
  }

  /** POST /api/v1/sandboxes/{id}/runs/{run_id}/cancel */
  async cancelRun(id: string, runId: string, signal?: AbortSignal): Promise<RunStatus> {
    return this._request<RunStatus>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/runs/${encodePathSegment(runId)}/cancel`,
      { body: {}, signal },
    );
  }

  /** POST /api/v1/sandboxes/{id}/commands/stream (Server-Sent Events) */
  async execStream(id: string, req: ExecRequest, signal?: AbortSignal): Promise<Response> {
    const payload = stripUndefined({
      cmd: req.cmd,
      cwd: req.cwd,
      env: req.env,
      timeout_secs: req.timeout_secs,
      stdin: req.stdin,
      max_output_bytes: req.max_output_bytes,
    });
    const timeoutMs =
      typeof req.timeout_secs === "number" && req.timeout_secs > 0
        ? Math.max(this.timeoutMs, (req.timeout_secs + 15) * 1000)
        : 0;
    return this._request<Response>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/commands/stream`,
      {
        body: payload,
        headers: { Accept: "text/event-stream" },
        responseType: "raw",
        timeoutMs,
        signal,
      },
    );
  }

  /**
   * GET /api/v1/sandboxes/{id}/files?path=...
   * Returns JSON metadata and contents by default, or raw `Uint8Array` when `opts.raw === true`.
   */
  async readFile(
    id: string,
    path: string,
    opts?: { max_bytes?: number; raw?: false },
    signal?: AbortSignal,
  ): Promise<ReadFileResponse>;
  async readFile(
    id: string,
    path: string,
    opts: { max_bytes?: number; raw: true },
    signal?: AbortSignal,
  ): Promise<Uint8Array>;
  async readFile(
    id: string,
    path: string,
    opts: ReadFileOptions = {},
    signal?: AbortSignal,
  ): Promise<ReadFileResponse | Uint8Array> {
    const raw = Boolean(opts.raw);
    return this._request<ReadFileResponse | Uint8Array>(
      "GET",
      `/sandboxes/${encodePathSegment(id)}/files`,
      {
        query: {
          path,
          max_bytes: opts.max_bytes,
        },
        headers: raw ? { Accept: "application/octet-stream" } : undefined,
        responseType: raw ? "bytes" : "json",
        signal,
      },
    );
  }

  /** PUT /api/v1/sandboxes/{id}/files */
  async writeFile(
    id: string,
    req: WriteFileRequest,
    signal?: AbortSignal,
  ): Promise<WriteFileResponse>;
  async writeFile(
    id: string,
    path: string,
    content: string | Uint8Array | ArrayBuffer,
    opts?: WriteFileOptions,
    signal?: AbortSignal,
  ): Promise<WriteFileResponse>;
  async writeFile(
    id: string,
    pathOrReq: string | WriteFileRequest,
    contentOrSignal?: string | Uint8Array | ArrayBuffer | AbortSignal,
    opts: WriteFileOptions = {},
    maybeSignal?: AbortSignal,
  ): Promise<WriteFileResponse> {
    let payload: Record<string, unknown>;
    let signal: AbortSignal | undefined = maybeSignal;
    if (typeof pathOrReq === "string") {
      const content = contentOrSignal as string | Uint8Array | ArrayBuffer | undefined;
      if (content instanceof Uint8Array || content instanceof ArrayBuffer) {
        payload = stripUndefined({
          path: pathOrReq,
          content_base64: encodeBase64(content),
          mode: opts.mode,
        });
      } else {
        payload = stripUndefined({
          path: pathOrReq,
          content: typeof content === "string" ? content : undefined,
          content_base64: opts.content_base64,
          mode: opts.mode,
        });
      }
    } else {
      if (typeof AbortSignal !== "undefined" && contentOrSignal instanceof AbortSignal) {
        signal = contentOrSignal;
      }
      const req = pathOrReq;
      if (req.content instanceof Uint8Array || req.content instanceof ArrayBuffer) {
        payload = stripUndefined({
          path: req.path,
          content_base64: encodeBase64(req.content),
          mode: req.mode,
        });
      } else {
        payload = stripUndefined({
          path: req.path,
          content: req.content,
          content_base64: req.content_base64,
          mode: req.mode,
        });
      }
    }

    return this._request<WriteFileResponse>("PUT", `/sandboxes/${encodePathSegment(id)}/files`, {
      body: payload,
      signal,
    });
  }

  // -------------------------------------------------------------------------
  // Safe YOLO Network Policy & Human-in-the-Loop Approvals
  // -------------------------------------------------------------------------

  /** PUT /api/v1/sandboxes/{id}/network-policy */
  async updateNetworkPolicy(
    id: string,
    policy: NetworkPolicy,
    signal?: AbortSignal,
  ): Promise<UpdateNetworkPolicyResponse> {
    return this._request<UpdateNetworkPolicyResponse>(
      "PUT",
      `/sandboxes/${encodePathSegment(id)}/network-policy`,
      {
        body: policy,
        signal,
      },
    );
  }

  /** GET /api/v1/sandboxes/{id}/network-policy/observations */
  async getNetworkPolicyObservations(
    id: string,
    signal?: AbortSignal,
  ): Promise<NetworkPolicyObservationResponse> {
    return this._request<NetworkPolicyObservationResponse>(
      "GET",
      `/sandboxes/${encodePathSegment(id)}/network-policy/observations`,
      { signal, retry: true },
    );
  }

  /** POST /api/v1/sandboxes/{id}/network-policy/lock */
  async lockNetworkPolicy(
    id: string,
    opts: LockNetworkPolicyRequest = {},
    signal?: AbortSignal,
  ): Promise<LockNetworkPolicyResponse> {
    const payload = stripUndefined({
      allow_domains: opts.allow_domains,
      include_domains: opts.include_domains,
      allow_empty: opts.allow_empty,
    });
    return this._request<LockNetworkPolicyResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/network-policy/lock`,
      { body: payload, signal },
    );
  }

  /** POST /api/v1/sandboxes/{id}/network-policy/allow-domain */
  async allowNetworkPolicyDomain(
    id: string,
    domain: string,
    signal?: AbortSignal,
  ): Promise<AllowNetworkPolicyDomainResponse> {
    return this._request<AllowNetworkPolicyDomainResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/network-policy/allow-domain`,
      { body: { domain }, signal },
    );
  }

  /** POST /api/v1/sandboxes/{id}/network-policy/relearn */
  async relearnNetworkPolicy(
    id: string,
    opts: RelearnNetworkPolicyRequest = {},
    signal?: AbortSignal,
  ): Promise<RelearnNetworkPolicyResponse> {
    const payload = stripUndefined({
      window_secs: opts.window_secs,
      keep_allow_domains: opts.keep_allow_domains,
    });
    return this._request<RelearnNetworkPolicyResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/network-policy/relearn`,
      { body: payload, signal },
    );
  }

  /** GET /api/v1/approvals (org-wide pending approvals) */
  async listAllApprovals(): Promise<PendingApproval[]> {
    const data = await this._request<PendingApproval[] | ApprovalsListResponse>(
      "GET",
      "/approvals",
    );
    return Array.isArray(data) ? data : (data?.approvals ?? []);
  }

  /** GET /api/v1/sandboxes/{id}/approvals */
  async listApprovals(id: string): Promise<PendingApproval[]> {
    return this._request<PendingApproval[]>(
      "GET",
      `/sandboxes/${encodePathSegment(id)}/approvals`,
    );
  }

  /** POST /api/v1/sandboxes/{id}/approvals/{approval_id} */
  async resolveApproval(
    id: string,
    approvalId: string,
    decision: ResolveApprovalRequest,
  ): Promise<ResolveApprovalResponse>;
  async resolveApproval(
    id: string,
    approvalId: string,
    approved: boolean,
    reason?: string,
  ): Promise<ResolveApprovalResponse>;
  async resolveApproval(
    id: string,
    approvalId: string,
    decision: ResolveApprovalRequest | boolean,
    reason?: string,
  ): Promise<ResolveApprovalResponse> {
    const payload =
      typeof decision === "boolean"
        ? stripUndefined({ approved: decision, reason })
        : stripUndefined({
            approved: Boolean(decision.approved),
            reason: decision.reason,
            lease_duration: decision.lease_duration,
            passkey_assertion: decision.passkey_assertion,
          });
    return this._request<ResolveApprovalResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/approvals/${encodePathSegment(approvalId)}`,
      { body: payload },
    );
  }

  /** GET /api/v1/sandboxes/{id}/approval-leases */
  async listApprovalLeases(
    id: string,
    signal?: AbortSignal,
  ): Promise<{ sandbox_id: string; leases: ApprovalLease[] }> {
    return this._request<{ sandbox_id: string; leases: ApprovalLease[] }>(
      "GET",
      `/sandboxes/${encodePathSegment(id)}/approval-leases`,
      { signal, retry: true },
    );
  }

  /** DELETE /api/v1/sandboxes/{id}/approval-leases/{lease_id} */
  async revokeApprovalLease(
    id: string,
    leaseId: string,
    signal?: AbortSignal,
  ): Promise<{ revoked: boolean; lease: ApprovalLease }> {
    return this._request<{ revoked: boolean; lease: ApprovalLease }>(
      "DELETE",
      `/sandboxes/${encodePathSegment(id)}/approval-leases/${encodePathSegment(leaseId)}`,
      { signal },
    );
  }

  // -------------------------------------------------------------------------
  // On-Demand Virtual Desktop & Computer Use
  // -------------------------------------------------------------------------

  /** POST /api/v1/sandboxes/{id}/desktop */
  async startDesktop(id: string, opts: DesktopStartRequest = {}): Promise<DesktopStartResponse> {
    const payload = stripUndefined({
      width: opts.width,
      height: opts.height,
      fps: opts.fps,
    });
    const hasBody = Object.keys(payload).length > 0;
    return this._request<DesktopStartResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/desktop`,
      {
        body: hasBody ? payload : undefined,
      },
    );
  }

  /** DELETE /api/v1/sandboxes/{id}/desktop */
  async stopDesktop(id: string): Promise<DesktopStopResponse> {
    return this._request<DesktopStopResponse>(
      "DELETE",
      `/sandboxes/${encodePathSegment(id)}/desktop`,
    );
  }

  /**
   * POST /api/v1/sandboxes/{id}/desktop/screenshot
   * Returns JSON metadata and base64 image by default, or raw `Uint8Array` when `opts.raw === true`.
   */
  async desktopScreenshot(
    id: string,
    opts?: { format?: ScreenshotFormat; raw?: false },
  ): Promise<DesktopScreenshotResponse>;
  async desktopScreenshot(
    id: string,
    opts: { format?: ScreenshotFormat; raw: true },
  ): Promise<Uint8Array>;
  async desktopScreenshot(
    id: string,
    opts: DesktopScreenshotOptions = {},
  ): Promise<DesktopScreenshotResponse | Uint8Array> {
    const format: ScreenshotFormat = opts.format ?? "png";
    const raw = Boolean(opts.raw);
    const payload = stripUndefined({
      format,
      raw,
    });
    const accept = format.toLowerCase() === "webp" ? "image/webp" : "image/png";
    return this._request<DesktopScreenshotResponse | Uint8Array>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/desktop/screenshot`,
      {
        body: payload,
        headers: raw ? { Accept: accept } : undefined,
        responseType: raw ? "bytes" : "json",
      },
    );
  }

  /** POST /api/v1/sandboxes/{id}/desktop/input */
  async desktopInput(id: string, input: DesktopInputAction): Promise<DesktopInputResponse> {
    return this._request<DesktopInputResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/desktop/input`,
      {
        body: input,
      },
    );
  }

  /** Click at (x, y) with optional button (1..=3), repeat count (1..=10), and modifiers. */
  async desktopMouseClick(
    id: string,
    opts: DesktopMouseClickOptions,
  ): Promise<DesktopInputResponse> {
    return this.desktopInput(
      id,
      stripUndefined({
        action: "mouse_click" as const,
        x: opts.x,
        y: opts.y,
        button: opts.button,
        count: opts.count,
        modifiers: opts.modifiers,
        target: opts.target,
      }) as DesktopInputAction,
    );
  }

  /** Double-click at (x, y) with optional button (1..=3) and modifiers. */
  async desktopDoubleClick(
    id: string,
    opts: DesktopDoubleClickOptions,
  ): Promise<DesktopInputResponse> {
    return this.desktopInput(
      id,
      stripUndefined({
        action: "double_click" as const,
        x: opts.x,
        y: opts.y,
        button: opts.button,
        modifiers: opts.modifiers,
        target: opts.target,
      }) as DesktopInputAction,
    );
  }

  /** Press and hold a mouse button (optionally moving to x/y first). */
  async mouseDown(
    id: string,
    opts: DesktopMouseHoldOptions = {},
  ): Promise<DesktopInputResponse> {
    return this.desktopInput(
      id,
      stripUndefined({
        action: "mouse_down" as const,
        x: opts.x,
        y: opts.y,
        button: opts.button,
        target: opts.target,
      }) as DesktopInputAction,
    );
  }

  /** Release a held mouse button (optionally moving to x/y first). */
  async mouseUp(
    id: string,
    opts: DesktopMouseHoldOptions = {},
  ): Promise<DesktopInputResponse> {
    return this.desktopInput(
      id,
      stripUndefined({
        action: "mouse_up" as const,
        x: opts.x,
        y: opts.y,
        button: opts.button,
        target: opts.target,
      }) as DesktopInputAction,
    );
  }

  /** Drag from (x, y) to (endX/end_x, endY/end_y) with optional button, steps, and modifiers. */
  async mouseDrag(id: string, opts: DesktopMouseDragOptions): Promise<DesktopInputResponse> {
    const end_x = opts.end_x ?? opts.endX;
    const end_y = opts.end_y ?? opts.endY;
    if (typeof end_x !== "number" || typeof end_y !== "number") {
      throw new Error("mouseDrag requires endX/endY (or end_x/end_y) coordinates");
    }
    return this.desktopInput(
      id,
      stripUndefined({
        action: "mouse_drag" as const,
        x: opts.x,
        y: opts.y,
        end_x,
        end_y,
        button: opts.button,
        steps: opts.steps,
        modifiers: opts.modifiers,
        target: opts.target,
      }) as DesktopInputAction,
    );
  }

  /** Press and hold a keyboard key until released with keyUp. */
  async keyDown(
    id: string,
    key: string,
    opts: DesktopKeyHoldOptions = {},
  ): Promise<DesktopInputResponse> {
    return this.desktopInput(
      id,
      stripUndefined({
        action: "key_down" as const,
        key,
        target: opts.target,
      }) as DesktopInputAction,
    );
  }

  /** Release a previously held keyboard key. */
  async keyUp(
    id: string,
    key: string,
    opts: DesktopKeyHoldOptions = {},
  ): Promise<DesktopInputResponse> {
    return this.desktopInput(
      id,
      stripUndefined({
        action: "key_up" as const,
        key,
        target: opts.target,
      }) as DesktopInputAction,
    );
  }

  /** Scroll vertically (deltaY/delta_y) and/or horizontally (deltaX/delta_x) with optional modifiers. */
  async desktopScroll(id: string, opts: DesktopScrollOptions): Promise<DesktopInputResponse> {
    const delta_y = opts.delta_y ?? opts.deltaY;
    const delta_x = opts.delta_x ?? opts.deltaX;
    return this.desktopInput(
      id,
      stripUndefined({
        action: "scroll" as const,
        x: opts.x,
        y: opts.y,
        delta_y,
        delta_x,
        modifiers: opts.modifiers,
        target: opts.target,
      }) as DesktopInputAction,
    );
  }

  /** POST /api/v1/sandboxes/{id}/browser */
  async startBrowser(id: string, opts: BrowserStartRequest = {}): Promise<BrowserStartResponse> {
    const payload = stripUndefined({
      width: opts.width,
      height: opts.height,
      fps: opts.fps,
      profile_dir: opts.profile_dir,
      url: opts.url,
    });
    const hasBody = Object.keys(payload).length > 0;
    return this._request<BrowserStartResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/browser`,
      { body: hasBody ? payload : undefined },
    );
  }

  /** DELETE /api/v1/sandboxes/{id}/browser */
  async stopBrowser(id: string): Promise<BrowserStopResponse> {
    return this._request<BrowserStopResponse>(
      "DELETE",
      `/sandboxes/${encodePathSegment(id)}/browser`,
    );
  }

  /** POST /api/v1/sandboxes/{id}/desktop/record */
  async startDesktopRecording(
    id: string,
    opts: DesktopRecordStartRequest = {},
  ): Promise<DesktopRecordStartResponse> {
    const payload = stripUndefined({
      target: opts.target,
      fps: opts.fps,
      output_path: opts.output_path,
    });
    const hasBody = Object.keys(payload).length > 0;
    return this._request<DesktopRecordStartResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/desktop/record`,
      { body: hasBody ? payload : undefined },
    );
  }

  /** DELETE /api/v1/sandboxes/{id}/desktop/record */
  async stopDesktopRecording(
    id: string,
    target?: DesktopRecordTarget,
  ): Promise<DesktopRecordStopResponse> {
    return this._request<DesktopRecordStopResponse>(
      "DELETE",
      `/sandboxes/${encodePathSegment(id)}/desktop/record`,
      { query: { target } },
    );
  }

  /** GET /api/v1/sandboxes/{id}/desktop/record */
  async getDesktopRecordingStatus(
    id: string,
    target?: DesktopRecordTarget,
  ): Promise<DesktopRecordStatusResponse> {
    return this._request<DesktopRecordStatusResponse>(
      "GET",
      `/sandboxes/${encodePathSegment(id)}/desktop/record`,
      { query: { target }, retry: true },
    );
  }

  // -------------------------------------------------------------------------
  // Snapshots & Wake-on-Cron Schedules
  // -------------------------------------------------------------------------

  /** POST /api/v1/sandboxes/{id}/snapshots */
  async createSnapshot(
    id: string,
    opts: CreateSnapshotRequest = {},
    signal?: AbortSignal,
  ): Promise<SnapshotRecord> {
    const payload = stripUndefined({
      label: opts.label,
      upload_to_r2: opts.archive ?? opts.upload_to_r2,
    });
    const hasBody = Object.keys(payload).length > 0;
    return this._request<SnapshotRecord>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/snapshots`,
      {
        body: hasBody ? payload : undefined,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 300_000) : this.timeoutMs,
      },
    );
  }

  /** GET /api/v1/snapshots */
  async listSnapshots(signal?: AbortSignal): Promise<SnapshotRecord[]> {
    return this._request<SnapshotRecord[]>("GET", "/snapshots", { signal, retry: true });
  }

  /** DELETE /api/v1/snapshots/{snapshot_id} (204 No Content) */
  async deleteSnapshot(snapshotId: string, signal?: AbortSignal): Promise<void> {
    await this._request<void>("DELETE", `/snapshots/${encodeSnapshotId(snapshotId)}`, {
      responseType: "empty",
      signal,
      retry: true,
    });
  }

  /** POST /api/v1/sandboxes/{id}/schedules */
  async createSchedule(id: string, req: CreateScheduleRequest): Promise<ScheduleRecord> {
    const payload = stripUndefined({
      interval_secs: req.interval_secs,
      cmd: req.cmd,
      rehibernate_after: req.rehibernate_after,
    });
    return this._request<ScheduleRecord>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/schedules`,
      {
        body: payload,
      },
    );
  }

  /** GET /api/v1/sandboxes/{id}/schedules */
  async listSchedules(id: string): Promise<ScheduleRecord[]> {
    return this._request<ScheduleRecord[]>(
      "GET",
      `/sandboxes/${encodePathSegment(id)}/schedules`,
    );
  }

  /** DELETE /api/v1/sandboxes/{id}/schedules/{schedule_id} (204 No Content) */
  async deleteSchedule(sandboxId: string, scheduleId: string): Promise<void> {
    await this._request<void>(
      "DELETE",
      `/sandboxes/${encodePathSegment(sandboxId)}/schedules/${encodePathSegment(scheduleId)}`,
      { responseType: "empty" },
    );
  }

  // -------------------------------------------------------------------------
  // Encrypted Organization Secrets Vault
  // -------------------------------------------------------------------------

  /** GET /api/v1/credential-packs */
  async listCredentialPacks(signal?: AbortSignal): Promise<CredentialPacksDiscoveryResponse> {
    return this._request<CredentialPacksDiscoveryResponse>("GET", "/credential-packs", { signal });
  }

  /** GET /api/v1/secrets */
  async listSecrets(): Promise<SecretView[]> {
    const data = await this._request<SecretView[] | SecretsListResponse>("GET", "/secrets");
    return Array.isArray(data) ? data : (data?.secrets ?? []);
  }

  /** POST /api/v1/secrets */
  async createSecret(input: CreateSecretRequest): Promise<SecretView> {
    const payload = stripUndefined({
      name: input.name,
      value: input.value,
      secret_kind: input.secret_kind,
      description: input.description,
      allowed_domains: input.allowed_domains,
    });
    return this._request<SecretView>("POST", "/secrets", { body: payload });
  }

  /** GET /api/v1/secrets/{name} */
  async getSecret(name: string): Promise<SecretView> {
    return this._request<SecretView>("GET", `/secrets/${encodePathSegment(name)}`);
  }

  /** PUT /api/v1/secrets/{name} */
  async rotateSecret(name: string, input: RotateSecretRequest = {}): Promise<SecretView> {
    const payload = stripUndefined({
      value: input.value,
      secret_kind: input.secret_kind,
      description: input.description,
      allowed_domains: input.allowed_domains,
    });
    return this._request<SecretView>("PUT", `/secrets/${encodePathSegment(name)}`, {
      body: payload,
    });
  }

  /** DELETE /api/v1/secrets/{name} (204 No Content) */
  async deleteSecret(name: string): Promise<void> {
    await this._request<void>("DELETE", `/secrets/${encodePathSegment(name)}`, {
      responseType: "empty",
    });
  }

  // -------------------------------------------------------------------------
  // Reusable Environments, SSH Keys, Webhooks & Audit Logs
  // -------------------------------------------------------------------------

  /** GET /api/v1/environments */
  async listEnvironments(): Promise<EnvironmentView[]> {
    const data = await this._request<EnvironmentView[] | { environments?: EnvironmentView[] }>(
      "GET",
      "/environments",
    );
    return Array.isArray(data) ? data : (data?.environments ?? []);
  }

  /** GET /api/v1/environments/{name} */
  async getEnvironment(name: string): Promise<EnvironmentView> {
    return this._request<EnvironmentView>("GET", `/environments/${encodePathSegment(name)}`);
  }

  /** PUT /api/v1/environments/{name} */
  async upsertEnvironment(
    name: string,
    input: UpsertEnvironmentRequest = {},
  ): Promise<EnvironmentView> {
    const payload = stripUndefined({
      name: input.name ?? name,
      repos: input.repos,
      env_vars: input.env_vars,
      secret_files: input.secret_files,
      setup_script: input.setup_script,
      safe_for_third_parties: input.safe_for_third_parties,
      network_policy: input.network_policy,
    });
    return this._request<EnvironmentView>("PUT", `/environments/${encodePathSegment(name)}`, {
      body: payload,
    });
  }

  /** DELETE /api/v1/environments/{name} (204 No Content) */
  async deleteEnvironment(name: string): Promise<void> {
    await this._request<void>("DELETE", `/environments/${encodePathSegment(name)}`, {
      responseType: "empty",
    });
  }

  /** GET /api/v1/ssh-keys */
  async listSshKeys(): Promise<SshKeyView[]> {
    const data = await this._request<SshKeyView[] | SshKeysListResponse>("GET", "/ssh-keys");
    return Array.isArray(data) ? data : (data?.ssh_keys ?? []);
  }

  /** POST /api/v1/ssh-keys */
  async addSshKey(input: AddSshKeyRequest): Promise<SshKeyView> {
    const payload = stripUndefined({
      name: input.name,
      public_key: input.public_key,
    });
    return this._request<SshKeyView>("POST", "/ssh-keys", { body: payload });
  }

  /** DELETE /api/v1/ssh-keys/{id} (204 No Content) */
  async deleteSshKey(id: string): Promise<void> {
    await this._request<void>("DELETE", `/ssh-keys/${encodePathSegment(id)}`, {
      responseType: "empty",
    });
  }

  /** GET /api/v1/webhooks */
  async listWebhooks(): Promise<WebhookView[]> {
    const data = await this._request<WebhookView[] | { webhooks?: WebhookView[] }>(
      "GET",
      "/webhooks",
    );
    return Array.isArray(data) ? data : (data?.webhooks ?? []);
  }

  /** POST /api/v1/webhooks */
  async createWebhook(input: CreateWebhookRequest): Promise<WebhookView> {
    const payload = stripUndefined({
      url: input.url,
      events: input.events,
      enabled: input.enabled,
    });
    return this._request<WebhookView>("POST", "/webhooks", { body: payload });
  }

  /** POST /api/v1/webhooks/{id}/rotate */
  async rotateWebhook(id: string): Promise<WebhookView> {
    return this._request<WebhookView>("POST", `/webhooks/${encodePathSegment(id)}/rotate`);
  }

  /** POST /api/v1/webhooks/{id}/test */
  async testWebhook(id: string): Promise<WebhookTestResult> {
    return this._request<WebhookTestResult>("POST", `/webhooks/${encodePathSegment(id)}/test`);
  }

  /** DELETE /api/v1/webhooks/{id} (204 No Content) */
  async deleteWebhook(id: string): Promise<void> {
    await this._request<void>("DELETE", `/webhooks/${encodePathSegment(id)}`, {
      responseType: "empty",
    });
  }

  // -------------------------------------------------------------------------
  // API Keys (including Auto-Scoping) & Organizations
  // -------------------------------------------------------------------------

  /** GET /api/v1/api-keys */
  async listApiKeys(): Promise<ApiKeyView[]> {
    const data = await this._request<ApiKeyView[] | { api_keys?: ApiKeyView[] }>(
      "GET",
      "/api-keys",
    );
    return Array.isArray(data) ? data : (data?.api_keys ?? []);
  }

  /** POST /api/v1/api-keys */
  async createApiKey(input: CreateApiKeyRequest): Promise<ApiKeyView> {
    const payload = stripUndefined({
      name: input.name,
      scopes: input.scopes,
      sandbox_ids: input.sandbox_ids ?? input.sandboxIds,
      org_id: input.org_id,
      plan: input.plan,
      expires_in_days: input.expires_in_days,
      auto_scope_days: input.auto_scope_days,
      include_admin_scopes: input.include_admin_scopes,
    });
    return this._request<ApiKeyView>("POST", "/api-keys", { body: payload });
  }

  /** GET /api/v1/api-keys/self */
  async getSelfApiKey(): Promise<ApiKeySelfView> {
    return this._request<ApiKeySelfView>("GET", "/api-keys/self", { retry: true });
  }

  /** POST /api/v1/api-keys/attenuate */
  async attenuateApiKey(input: AttenuateApiKeyRequest = {}): Promise<ApiKeyView> {
    const payload = stripUndefined({
      name: input.name,
      scopes: input.scopes,
      sandbox_ids: input.sandbox_ids ?? input.sandboxIds,
      expires_in_secs: input.expires_in_secs ?? input.expiresInSecs,
      expires_in_days: input.expires_in_days ?? input.expiresInDays,
      max_ttl_secs: input.max_ttl_secs ?? input.maxTtlSecs,
      ttl_preset: input.ttl_preset ?? input.ttlPreset,
    });
    return this._request<ApiKeyView>("POST", "/api-keys/attenuate", { body: payload });
  }

  /** POST /api/v1/api-keys/{id}/lock */
  async lockApiKey(id: string, scopes?: string[]): Promise<ApiKeyView> {
    const payload = stripUndefined({
      scopes: scopes && scopes.length > 0 ? scopes : undefined,
    });
    return this._request<ApiKeyView>("POST", `/api-keys/${encodePathSegment(id)}/lock`, {
      body: payload,
    });
  }

  /** POST /api/v1/api-keys/{id}/relearn */
  async relearnApiKey(id: string, windowDays?: number): Promise<ApiKeyView> {
    const payload = stripUndefined({
      window_days: windowDays,
    });
    return this._request<ApiKeyView>("POST", `/api-keys/${encodePathSegment(id)}/relearn`, {
      body: payload,
    });
  }

  /** PATCH /api/v1/api-keys/{id}/scopes */
  async updateApiKeyScopes(id: string, req: UpdateApiKeyScopesRequest): Promise<ApiKeyView> {
    const payload = stripUndefined({
      scopes: req.scopes,
      add_scopes: req.add_scopes,
      remove_scopes: req.remove_scopes,
    });
    return this._request<ApiKeyView>("PATCH", `/api-keys/${encodePathSegment(id)}/scopes`, {
      body: payload,
    });
  }

  /** PATCH /api/v1/api-keys/{id} */
  async updateApiKey(id: string, req: UpdateApiKeyRequest): Promise<ApiKeyView> {
    const payload = stripUndefined({
      enabled: req.enabled,
      name: req.name,
    });
    return this._request<ApiKeyView>("PATCH", `/api-keys/${encodePathSegment(id)}`, {
      body: payload,
    });
  }

  /** POST /api/v1/api-keys/{id}/rotate */
  async rotateApiKey(id: string, req: RotateApiKeyRequest = {}): Promise<ApiKeyRotatedView> {
    const payload = stripUndefined({
      grace_period_secs: req.grace_period_secs,
      expires_in_days: req.expires_in_days,
    });
    return this._request<ApiKeyRotatedView>("POST", `/api-keys/${encodePathSegment(id)}/rotate`, {
      body: payload,
    });
  }

  /** GET /api/v1/api-keys/{id}/usage */
  async getApiKeyUsage(id: string): Promise<ApiKeyUsageView> {
    return this._request<ApiKeyUsageView>("GET", `/api-keys/${encodePathSegment(id)}/usage`, {
      retry: true,
    });
  }

  /** DELETE /api/v1/api-keys/{id} (204 No Content) */
  async revokeApiKey(id: string, opts?: { cascade?: boolean }): Promise<void> {
    await this._request<void>("DELETE", `/api-keys/${encodePathSegment(id)}`, {
      query:
        opts?.cascade !== undefined
          ? { cascade: opts.cascade ? "true" : "false" }
          : undefined,
      responseType: "empty",
    });
  }

  /** GET /api/v1/orgs */
  async listOrgs(): Promise<OrgsListResponse> {
    return this._request<OrgsListResponse>("GET", "/orgs", { retry: true });
  }

  /** POST /api/v1/orgs */
  async createOrg(req: CreateOrgRequest): Promise<OrgSummaryView> {
    const res = await this._request<{ org: OrgSummaryView }>("POST", "/orgs", {
      body: { name: req.name.trim() },
    });
    return res.org;
  }

  /** PATCH /api/v1/orgs/{id} */
  async updateOrg(id: string, req: UpdateOrgRequest): Promise<OrgSummaryView> {
    const payload = stripUndefined({
      name: req.name,
      auto_attach_default_vlan: req.auto_attach_default_vlan,
    });
    const res = await this._request<{ org: OrgSummaryView }>(
      "PATCH",
      `/orgs/${encodePathSegment(id)}`,
      { body: payload },
    );
    return res.org;
  }

  /** DELETE /api/v1/orgs/{id} */
  async deleteOrg(idOrSlug: string): Promise<DeleteOrgResponse> {
    return this._request<DeleteOrgResponse>("DELETE", `/orgs/${encodePathSegment(idOrSlug)}`);
  }

  /** POST /api/v1/orgs/active */
  async setActiveOrg(orgIdOrSlug: string): Promise<SetActiveOrgResponse> {
    return this._request<SetActiveOrgResponse>("POST", "/orgs/active", {
      body: { org_id: orgIdOrSlug.trim() },
    });
  }

  // -------------------------------------------------------------------------
  // Private Networking VLANs
  // -------------------------------------------------------------------------

  /** GET /api/v1/vlans */
  async listVlans(signal?: AbortSignal): Promise<VlanView[]> {
    const res = await this._request<VlanView[] | { vlans?: VlanView[] }>("GET", "/vlans", {
      signal,
      retry: true,
    });
    return Array.isArray(res) ? res : (res?.vlans ?? []);
  }

  /** POST /api/v1/vlans */
  async createVlan(req: CreateVlanRequest): Promise<VlanView> {
    const payload = stripUndefined({
      name: req.name.trim(),
      slug: req.slug?.trim() || undefined,
    });
    const res = await this._request<VlanView | { vlan: VlanView }>("POST", "/vlans", {
      body: payload,
    });
    return "vlan" in res ? res.vlan : res;
  }

  /** DELETE /api/v1/vlans/{id} */
  async deleteVlan(idOrSlug: string): Promise<DeleteVlanResponse> {
    return this._request<DeleteVlanResponse>("DELETE", `/vlans/${encodePathSegment(idOrSlug)}`);
  }

  /** GET /api/v1/vlans/{id}/tailscale */
  async getVlanTailscale(idOrSlug: string, signal?: AbortSignal): Promise<VlanTailscaleResponse> {
    return this._request<VlanTailscaleResponse>(
      "GET",
      `/vlans/${encodePathSegment(idOrSlug)}/tailscale`,
      { signal, retry: true },
    );
  }

  /** PUT /api/v1/vlans/{id}/tailscale */
  async configureVlanTailscale(
    idOrSlug: string,
    req: ConfigureVlanTailscaleRequest = {},
    signal?: AbortSignal,
  ): Promise<VlanTailscaleResponse> {
    const payload = stripUndefined({
      auth_key: req.auth_key,
      hostname: req.hostname,
      advertise_vlan_routes: req.advertise_vlan_routes,
      accept_tailnet_routes: req.accept_tailnet_routes,
      allowed_tailnet_cidrs: req.allowed_tailnet_cidrs,
    });
    return this._request<VlanTailscaleResponse>(
      "PUT",
      `/vlans/${encodePathSegment(idOrSlug)}/tailscale`,
      { body: payload, signal },
    );
  }

  /** DELETE /api/v1/vlans/{id}/tailscale */
  async disconnectVlanTailscale(
    idOrSlug: string,
    signal?: AbortSignal,
  ): Promise<DisconnectVlanTailscaleResponse> {
    return this._request<DisconnectVlanTailscaleResponse>(
      "DELETE",
      `/vlans/${encodePathSegment(idOrSlug)}/tailscale`,
      { signal },
    );
  }

  /** GET /api/v1/vlans/{id}/grants */
  async listVlanGrants(idOrSlug: string, signal?: AbortSignal): Promise<VlanServiceGrant[]> {
    const res = await this._request<VlanServiceGrant[] | VlanServiceGrantsListResponse>(
      "GET",
      `/vlans/${encodePathSegment(idOrSlug)}/grants`,
      { signal, retry: true },
    );
    return Array.isArray(res) ? res : (res?.grants ?? []);
  }

  /** POST /api/v1/vlans/{id}/grants */
  async createVlanGrant(
    idOrSlug: string,
    req: CreateVlanServiceGrantRequest,
    signal?: AbortSignal,
  ): Promise<CreateVlanServiceGrantResponse> {
    const payload = stripUndefined({
      source_sandbox_id: req.source_sandbox_id?.trim() || undefined,
      target_sandbox_id: req.target_sandbox_id.trim(),
      target_port: req.target_port,
      protocol: req.protocol ?? "tcp",
      wake_on_connect: req.wake_on_connect,
      label: req.label?.trim() || undefined,
    });
    return this._request<CreateVlanServiceGrantResponse>(
      "POST",
      `/vlans/${encodePathSegment(idOrSlug)}/grants`,
      { body: payload, signal },
    );
  }

  /** DELETE /api/v1/vlans/{id}/grants/{grant_id} */
  async deleteVlanGrant(
    idOrSlug: string,
    grantId: string,
    signal?: AbortSignal,
  ): Promise<DeleteVlanServiceGrantResponse> {
    return this._request<DeleteVlanServiceGrantResponse>(
      "DELETE",
      `/vlans/${encodePathSegment(idOrSlug)}/grants/${encodePathSegment(grantId)}`,
      { signal },
    );
  }

  /** POST /api/v1/sandboxes/{id}/vlan */
  async attachSandboxVlan(sandboxId: string, vlan: string): Promise<Sandbox> {
    const res = await this._request<Sandbox | { sandbox: Sandbox }>(
      "POST",
      `/sandboxes/${encodePathSegment(sandboxId)}/vlan`,
      { body: { vlan: vlan.trim() } },
    );
    return "sandbox" in res ? res.sandbox : res;
  }

  /** DELETE /api/v1/sandboxes/{id}/vlan */
  async detachSandboxVlan(sandboxId: string): Promise<Sandbox> {
    const res = await this._request<Sandbox | { sandbox: Sandbox }>(
      "DELETE",
      `/sandboxes/${encodePathSegment(sandboxId)}/vlan`,
    );
    return "sandbox" in res ? res.sandbox : res;
  }

  // -------------------------------------------------------------------------
  // Signed Execution Receipts
  // -------------------------------------------------------------------------

  /** GET /api/v1/.well-known/ring0-receipt-keys.json (unauthenticated JWKS) */
  async getReceiptJwks(signal?: AbortSignal): Promise<ReceiptJwksResponse> {
    return this._request<ReceiptJwksResponse>("GET", "/.well-known/ring0-receipt-keys.json", {
      auth: false,
      signal,
      retry: true,
    });
  }

  /** GET /api/v1/receipts */
  async listOrgReceipts(limit = 50, signal?: AbortSignal): Promise<SignedExecutionReceipt[]> {
    const res = await this._request<
      SignedExecutionReceipt[] | { receipts?: SignedExecutionReceipt[] }
    >("GET", "/receipts", {
      query: { limit: Math.max(1, Math.min(200, Math.round(limit))) },
      signal,
      retry: true,
    });
    return Array.isArray(res) ? res : (res?.receipts ?? []);
  }

  /** GET /api/v1/sandboxes/{id}/receipts */
  async listSandboxReceipts(
    sandboxId: string,
    limit = 50,
    signal?: AbortSignal,
  ): Promise<SignedExecutionReceipt[]> {
    const res = await this._request<
      SignedExecutionReceipt[] | { receipts?: SignedExecutionReceipt[] }
    >("GET", `/sandboxes/${encodePathSegment(sandboxId)}/receipts`, {
      query: { limit: Math.max(1, Math.min(200, Math.round(limit))) },
      signal,
      retry: true,
    });
    return Array.isArray(res) ? res : (res?.receipts ?? []);
  }

  /** GET /api/v1/receipts/{receipt_id} */
  async getReceipt(receiptId: string, signal?: AbortSignal): Promise<SignedExecutionReceipt> {
    return this._request<SignedExecutionReceipt>(
      "GET",
      `/receipts/${encodePathSegment(receiptId)}`,
      { signal, retry: true },
    );
  }

  /** POST /api/v1/sandboxes/{id}/receipt */
  async issueSandboxReceipt(
    sandboxId: string,
    req: IssueReceiptRequest = {},
    signal?: AbortSignal,
  ): Promise<SignedExecutionReceipt> {
    const payload = stripUndefined({
      workspace_diff_sha256: req.workspace_diff_sha256,
    });
    return this._request<SignedExecutionReceipt>(
      "POST",
      `/sandboxes/${encodePathSegment(sandboxId)}/receipt`,
      { body: payload, signal },
    );
  }

  /** POST /api/v1/receipts/verify */
  async verifyReceiptEnvelope(
    envelope: DsseEnvelope,
    signal?: AbortSignal,
  ): Promise<VerifyReceiptResponse> {
    return this._request<VerifyReceiptResponse>("POST", "/receipts/verify", {
      body: { envelope },
      signal,
    });
  }

  // -------------------------------------------------------------------------
  // Speculative Branching (Races & Shared Tree Spend Caps)
  // -------------------------------------------------------------------------

  /** POST /api/v1/sandboxes/{id}/race */
  async startRace(
    sandboxId: string,
    req: StartRaceRequest,
    signal?: AbortSignal,
  ): Promise<RaceView> {
    const payload = stripUndefined({
      count: req.count,
      name: req.name,
      mode: req.mode,
      labels: req.labels,
      sandbox_labels: req.sandbox_labels,
      max_compute_cost_usd: req.max_compute_cost_usd,
      max_llm_spend_usd: req.max_llm_spend_usd,
      budgets: req.budgets,
      network_policy: req.network_policy,
      from_checkpoint_id: req.from_checkpoint_id,
    });
    return this._request<RaceView>("POST", `/sandboxes/${encodePathSegment(sandboxId)}/race`, {
      body: payload,
      signal,
      timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
    });
  }

  /** GET /api/v1/races */
  async listRaces(limit = 50, signal?: AbortSignal): Promise<RaceView[]> {
    const res = await this._request<RaceView[] | { races?: RaceView[] }>("GET", "/races", {
      query: { limit: Math.max(1, Math.min(200, Math.round(limit))) },
      signal,
      retry: true,
    });
    return Array.isArray(res) ? res : (res?.races ?? []);
  }

  /** GET /api/v1/races/{race_id} */
  async getRace(raceId: string, signal?: AbortSignal): Promise<RaceView> {
    return this._request<RaceView>("GET", `/races/${encodePathSegment(raceId)}`, {
      signal,
      retry: true,
    });
  }

  /** GET /api/v1/races/{race_id}/diffs */
  async getRaceDiffs(
    raceId: string,
    path = "/workspace",
    signal?: AbortSignal,
  ): Promise<RaceDiffsResponse> {
    return this._request<RaceDiffsResponse>("GET", `/races/${encodePathSegment(raceId)}/diffs`, {
      query: { path: path.trim() || "/workspace" },
      signal,
    });
  }

  /** POST /api/v1/races/{race_id}/promote */
  async promoteRace(
    raceId: string,
    req: PromoteRaceRequest,
    signal?: AbortSignal,
  ): Promise<PromoteRaceResponse> {
    const payload = stripUndefined({
      winner_sandbox_id: req.winner_sandbox_id,
      workspace_diff_sha256: req.workspace_diff_sha256,
      keep_losers: req.keep_losers,
    });
    return this._request<PromoteRaceResponse>(
      "POST",
      `/races/${encodePathSegment(raceId)}/promote`,
      { body: payload, signal },
    );
  }

  /** DELETE /api/v1/races/{race_id} */
  async cancelRace(
    raceId: string,
    optionsOrKeepBranches: boolean | CancelRaceOptions = false,
    signal?: AbortSignal,
  ): Promise<CancelRaceResponse> {
    const opts: CancelRaceOptions =
      typeof optionsOrKeepBranches === "boolean"
        ? { keep_branches: optionsOrKeepBranches }
        : optionsOrKeepBranches;
    const query: Record<string, boolean> = {};
    if (opts.keep_branches) query.keep_branches = true;
    if (opts.purge) query.purge = true;
    return this._request<CancelRaceResponse>("DELETE", `/races/${encodePathSegment(raceId)}`, {
      query: Object.keys(query).length > 0 ? query : undefined,
      signal,
    });
  }

  // -------------------------------------------------------------------------
  // Forkable Multi-VM Stacks
  // -------------------------------------------------------------------------

  /** GET /api/v1/stacks */
  async listStacks(signal?: AbortSignal): Promise<StackView[]> {
    const res = await this._request<StackView[] | { stacks?: StackView[] }>("GET", "/stacks", {
      signal,
      retry: true,
    });
    return Array.isArray(res) ? res : (res?.stacks ?? []);
  }

  /** GET /api/v1/stacks/{stack_id} */
  async getStack(stackId: string, signal?: AbortSignal): Promise<StackView> {
    return this._request<StackView>("GET", `/stacks/${encodePathSegment(stackId)}`, {
      signal,
      retry: true,
    });
  }

  /** POST /api/v1/stacks */
  async createStack(req: CreateStackRequest, signal?: AbortSignal): Promise<StackView> {
    return this._request<StackView>("POST", "/stacks", {
      body: {
        name: req.name,
        services: req.services,
      },
      signal,
      timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 180_000) : this.timeoutMs,
    });
  }

  /** POST /api/v1/stacks/{stack_id}/hibernate */
  async hibernateStack(stackId: string, signal?: AbortSignal): Promise<StackView> {
    return this._request<StackView>("POST", `/stacks/${encodePathSegment(stackId)}/hibernate`, {
      body: {},
      signal,
      timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
    });
  }

  /** POST /api/v1/stacks/{stack_id}/wake */
  async wakeStack(stackId: string, signal?: AbortSignal): Promise<StackView> {
    return this._request<StackView>("POST", `/stacks/${encodePathSegment(stackId)}/wake`, {
      body: {},
      signal,
      timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
    });
  }

  /** POST /api/v1/stacks/{stack_id}/fork */
  async forkStack(
    stackId: string,
    req: ForkStackRequest = {},
    signal?: AbortSignal,
  ): Promise<StackView> {
    const payload = stripUndefined({
      name: req.name,
      mode: req.mode,
    });
    return this._request<StackView>("POST", `/stacks/${encodePathSegment(stackId)}/fork`, {
      body: payload,
      signal,
      timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 180_000) : this.timeoutMs,
    });
  }

  /** DELETE /api/v1/stacks/{stack_id} */
  async deleteStack(stackId: string, signal?: AbortSignal): Promise<DeleteStackResponse> {
    return this._request<DeleteStackResponse>("DELETE", `/stacks/${encodePathSegment(stackId)}`, {
      signal,
    });
  }

  // -------------------------------------------------------------------------
  // Host-Side CoW Base Volumes
  // -------------------------------------------------------------------------

  /** GET /api/v1/volumes */
  async listVolumes(signal?: AbortSignal): Promise<VolumeView[]> {
    const res = await this._request<VolumeView[] | { volumes?: VolumeView[] }>("GET", "/volumes", {
      signal,
      retry: true,
    });
    return Array.isArray(res) ? res : (res?.volumes ?? []);
  }

  /** GET /api/v1/volumes/{id} */
  async getVolume(idOrSlug: string, signal?: AbortSignal): Promise<VolumeView> {
    return this._request<VolumeView>("GET", `/volumes/${encodePathSegment(idOrSlug)}`, {
      signal,
      retry: true,
    });
  }

  /** POST /api/v1/volumes */
  async createVolume(req: CreateVolumeRequest, signal?: AbortSignal): Promise<VolumeView> {
    const payload = stripUndefined({
      name: req.name,
      size_gib: req.size_gib,
      region: req.region,
      tainted: req.tainted,
      dlp_action: req.dlp_action,
      dlp_detect_pii: req.dlp_detect_pii,
      dlp_exempt_domains: req.dlp_exempt_domains,
      dlp_canaries: req.dlp_canaries,
    });
    return this._request<VolumeView>("POST", "/volumes", { body: payload, signal });
  }

  /** PATCH /api/v1/volumes/{id} */
  async updateVolume(
    idOrSlug: string,
    req: UpdateVolumeRequest,
    signal?: AbortSignal,
  ): Promise<VolumeView> {
    const payload = stripUndefined({
      tainted: req.tainted,
      dlp_action: req.dlp_action,
      dlp_detect_pii: req.dlp_detect_pii,
      dlp_exempt_domains: req.dlp_exempt_domains,
      dlp_canaries: req.dlp_canaries,
      reindex: req.reindex,
    });
    return this._request<VolumeView>("PATCH", `/volumes/${encodePathSegment(idOrSlug)}`, {
      body: payload,
      signal,
    });
  }

  /** POST /api/v1/volumes/{id}/snapshot */
  async snapshotVolume(
    idOrSlug: string,
    req: SnapshotVolumeRequest,
    signal?: AbortSignal,
  ): Promise<VolumeView> {
    const payload = stripUndefined({
      sandbox_id: req.sandbox_id,
      revision: req.revision,
    });
    return this._request<VolumeView>("POST", `/volumes/${encodePathSegment(idOrSlug)}/snapshot`, {
      body: payload,
      signal,
      timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 180_000) : this.timeoutMs,
    });
  }

  /** DELETE /api/v1/volumes/{id} */
  async deleteVolume(idOrSlug: string, signal?: AbortSignal): Promise<DeleteVolumeResponse> {
    return this._request<DeleteVolumeResponse>(
      "DELETE",
      `/volumes/${encodePathSegment(idOrSlug)}`,
      { signal },
    );
  }

  /** GET /api/v1/audit-logs */
  async listAuditLogs(query: AuditLogsQuery = {}): Promise<AuditLogRecord[]> {
    const data = await this._request<AuditLogRecord[] | AuditLogsListResponse>(
      "GET",
      "/audit-logs",
      {
        query: {
          limit: query.limit,
          offset: query.offset,
          sandbox_id: query.sandbox_id,
          action: query.action,
        },
      },
    );
    return Array.isArray(data) ? data : (data?.audit_logs ?? []);
  }

  // -------------------------------------------------------------------------
  // GitHub Actions Ephemeral Runners
  // -------------------------------------------------------------------------

  /** GET /api/v1/integrations/github-actions */
  async listGitHubActionsIntegrations(): Promise<GitHubActionsIntegration[]> {
    const data = await this._request<
      GitHubActionsIntegration[] | { integrations?: GitHubActionsIntegration[] }
    >("GET", "/integrations/github-actions");
    return Array.isArray(data) ? data : (data?.integrations ?? []);
  }

  /** POST /api/v1/integrations/github-actions */
  async createGitHubActionsIntegration(
    req: CreateGitHubActionsIntegrationRequest,
  ): Promise<CreateGitHubActionsIntegrationResponse> {
    const payload = stripUndefined({
      name: req.name,
      scope: req.scope,
      owner: req.owner,
      repo: req.repo,
      github_token_secret_name: req.github_token_secret_name,
      github_token: req.github_token,
      webhook_secret: req.webhook_secret,
      default_size: req.default_size,
      required_labels: req.required_labels,
      cache_snapshot_id: req.cache_snapshot_id,
      enable_nested_kvm: req.enable_nested_kvm,
      runner_group_id: req.runner_group_id,
      runner_group_name: req.runner_group_name,
      onboarding_scope: req.onboarding_scope,
      allowed_github_actors: req.allowed_github_actors,
      runner_version: req.runner_version,
      auto_terminate_on_complete: req.auto_terminate_on_complete,
      freeze_on_failure: req.freeze_on_failure,
      freeze_ttl_hours: req.freeze_ttl_hours,
      allow_public_repos: req.allow_public_repos,
      allow_fork_prs: req.allow_fork_prs,
    });
    const data = await this._request<Record<string, unknown>>(
      "POST",
      "/integrations/github-actions",
      { body: payload },
    );
    const integration = unwrapGhaIntegration(data);
    return {
      integration,
      webhook_url:
        typeof data.webhook_url === "string" ? data.webhook_url : (integration.webhook_url ?? ""),
      webhook_secret: typeof data.webhook_secret === "string" ? data.webhook_secret : "",
    };
  }

  /** GET /api/v1/integrations/github-actions/{id} */
  async getGitHubActionsIntegration(id: string): Promise<GetGitHubActionsIntegrationResponse> {
    const data = await this._request<Record<string, unknown>>(
      "GET",
      `/integrations/github-actions/${encodePathSegment(id)}`,
    );
    return {
      integration: unwrapGhaIntegration(data),
      jobs: Array.isArray(data.jobs) ? (data.jobs as GitHubActionsJob[]) : [],
    };
  }

  /** PATCH /api/v1/integrations/github-actions/{id} */
  async updateGitHubActionsIntegration(
    id: string,
    req: UpdateGitHubActionsIntegrationRequest = {},
  ): Promise<UpdateGitHubActionsIntegrationResponse> {
    const payload = stripUndefined({
      name: req.name,
      enabled: req.enabled,
      scope: req.scope,
      owner: req.owner,
      repo: req.repo,
      github_token_secret_name: req.github_token_secret_name,
      github_token: req.github_token,
      webhook_secret: req.webhook_secret,
      rotate_webhook_secret: req.rotate_webhook_secret,
      default_size: req.default_size,
      required_labels: req.required_labels,
      cache_snapshot_id: req.cache_snapshot_id,
      enable_nested_kvm: req.enable_nested_kvm,
      runner_group_id: req.runner_group_id,
      runner_group_name: req.runner_group_name,
      onboarding_scope: req.onboarding_scope,
      allowed_github_actors: req.allowed_github_actors,
      runner_version: req.runner_version,
      auto_terminate_on_complete: req.auto_terminate_on_complete,
      freeze_on_failure: req.freeze_on_failure,
      freeze_ttl_hours: req.freeze_ttl_hours,
      allow_public_repos: req.allow_public_repos,
      allow_fork_prs: req.allow_fork_prs,
    });
    const data = await this._request<Record<string, unknown>>(
      "PATCH",
      `/integrations/github-actions/${encodePathSegment(id)}`,
      { body: payload },
    );
    const res: UpdateGitHubActionsIntegrationResponse = { integration: unwrapGhaIntegration(data) };
    if (typeof data.webhook_secret === "string") {
      res.webhook_secret = data.webhook_secret;
    }
    return res;
  }

  /** DELETE /api/v1/integrations/github-actions/{id} */
  async deleteGitHubActionsIntegration(id: string): Promise<DeleteGitHubActionsIntegrationResponse> {
    const res = await this._request<DeleteGitHubActionsIntegrationResponse | undefined>(
      "DELETE",
      `/integrations/github-actions/${encodePathSegment(id)}`,
    );
    return res ?? { deleted: true, id };
  }

  /** GET /api/v1/integrations/github-actions/{id}/jobs */
  async listGitHubActionsJobs(id: string): Promise<GitHubActionsJob[]> {
    const data = await this._request<GitHubActionsJob[] | { jobs?: GitHubActionsJob[] }>(
      "GET",
      `/integrations/github-actions/${encodePathSegment(id)}/jobs`,
    );
    return Array.isArray(data) ? data : (data?.jobs ?? []);
  }

  /** GET /api/v1/integrations/github-actions/jobs */
  async listAllGhaJobs(query: ListGhaJobsQuery = {}): Promise<GitHubActionsJob[]> {
    const data = await this._request<GitHubActionsJob[] | { jobs?: GitHubActionsJob[] }>(
      "GET",
      "/integrations/github-actions/jobs",
      {
        query: {
          limit: query.limit,
          offset: query.offset,
          status: query.status,
          repo: query.repo,
          q: query.q,
          sort: query.sort,
        },
      },
    );
    return Array.isArray(data) ? data : (data?.jobs ?? []);
  }

  /** GET /api/v1/integrations/github-actions/jobs/{job_id} */
  async getGhaJobDetail(jobId: string): Promise<GitHubActionsJobDetail> {
    return this._request<GitHubActionsJobDetail>(
      "GET",
      `/integrations/github-actions/jobs/${encodePathSegment(jobId)}`,
    );
  }

  /** POST /api/v1/integrations/github-actions/jobs/{job_id}/debug */
  async debugGhaJob(
    jobId: string,
    req: DebugGhaJobRequest = {},
    signal?: AbortSignal,
  ): Promise<DebugGhaJobResponse> {
    const payload = stripUndefined({
      name: req.name,
      size: req.size,
      ttl_secs: req.ttl_secs,
      network_policy: req.network_policy,
      include_snapshot: req.include_snapshot,
      race_count: req.race_count,
    });
    return this._request<DebugGhaJobResponse>(
      "POST",
      `/integrations/github-actions/jobs/${encodePathSegment(jobId)}/debug`,
      {
        body: payload,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 180_000) : this.timeoutMs,
      },
    );
  }

  /** GET /api/v1/integrations/github-actions/jobs/{job_id}/right-sizing */
  async getGhaJobRightSizing(
    jobId: string,
    signal?: AbortSignal,
  ): Promise<RightSizingAdvice> {
    return this._request<RightSizingAdvice>(
      "GET",
      `/integrations/github-actions/jobs/${encodePathSegment(jobId)}/right-sizing`,
      { signal },
    );
  }
  /**
   * Execute a raw typed request against the ring0.run Control Plane API (`/api/v1{path}`).
   */
  async rawRequest<T = unknown>(
    method: string,
    path: string,
    opts: RawRequestOptions = {},
  ): Promise<T> {
    return this._request<T>(method, path, opts);
  }

  /** GET /api/v1/auth/me */
  async getMe(signal?: AbortSignal): Promise<AuthMeResponse> {
    return this._request<AuthMeResponse>("GET", "/auth/me", { signal });
  }

  /** POST /api/v1/billing/checkout */
  async createBillingCheckout(
    req: BillingCheckoutRequest,
    signal?: AbortSignal,
  ): Promise<BillingCheckoutResponse> {
    const payload = stripUndefined({
      plan: req.plan,
      topup_usd: req.topup_usd,
      success_url: req.success_url,
      cancel_url: req.cancel_url,
    });
    return this._request<BillingCheckoutResponse>("POST", "/billing/checkout", {
      body: payload,
      signal,
    });
  }

  /** POST /api/v1/billing/portal */
  async createBillingPortal(
    req: BillingPortalRequest = {},
    signal?: AbortSignal,
  ): Promise<BillingPortalResponse> {
    const payload = stripUndefined({
      return_url: req.return_url,
    });
    return this._request<BillingPortalResponse>("POST", "/billing/portal", {
      body: payload,
      signal,
    });
  }

  /** POST /api/v1/sandboxes/{id}/prompt (Server-Sent Events) */
  async promptSandbox(
    id: string,
    req: PromptSandboxRequest,
    signal?: AbortSignal,
  ): Promise<Response> {
    const payload = stripUndefined({
      prompt: req.prompt,
      agent: req.agent,
      thread_id: req.thread_id,
      model: req.model,
      cwd: req.cwd,
      env: req.env,
      timeout_secs: req.timeout_secs,
    });
    const timeoutMs =
      typeof req.timeout_secs === "number" && req.timeout_secs > 0
        ? Math.max(this.timeoutMs, (req.timeout_secs + 15) * 1000)
        : 0;
    return this._request<Response>("POST", `/sandboxes/${encodePathSegment(id)}/prompt`, {
      body: payload,
      headers: { Accept: "text/event-stream" },
      responseType: "raw",
      timeoutMs,
      signal,
    });
  }

  /** POST /api/v1/environments */
  async createEnvironment(
    req: CreateEnvironmentRequest,
    signal?: AbortSignal,
  ): Promise<EnvironmentView> {
    const payload = stripUndefined({
      name: req.name,
      repos: req.repos,
      env_vars: req.env_vars,
      secret_files: req.secret_files,
      setup_script: req.setup_script,
      safe_for_third_parties: req.safe_for_third_parties,
      network_policy: req.network_policy,
      default_vlan_id: req.default_vlan_id,
    });
    return this._request<EnvironmentView>("POST", "/environments", {
      body: payload,
      signal,
    });
  }

  /** GET /api/v1/oauth/grants */
  async listOAuthGrants(signal?: AbortSignal): Promise<OAuthGrantView[]> {
    const data = await this._request<OAuthGrantView[] | { grants?: OAuthGrantView[] }>(
      "GET",
      "/oauth/grants",
      { signal },
    );
    return Array.isArray(data) ? data : (data?.grants ?? []);
  }

  /** DELETE /api/v1/oauth/grants/{id} */
  async revokeOAuthGrant(
    grantId: string,
    signal?: AbortSignal,
  ): Promise<RevokeOAuthGrantResponse> {
    const res = await this._request<RevokeOAuthGrantResponse | undefined>(
      "DELETE",
      `/oauth/grants/${encodePathSegment(grantId)}`,
      { signal },
    );
    return res ?? { revoked: true, id: grantId };
  }

  /** GET /api/v1/integrations/github-app/status */
  async getGitHubAppStatus(signal?: AbortSignal): Promise<GitHubAppStatus> {
    return this._request<GitHubAppStatus>("GET", "/integrations/github-app/status", { signal });
  }

  /** GET /api/v1/integrations/github-app/installations/{installation_id}/repos */
  async listGitHubAppInstallationRepos(
    installationId: number,
    query: { install_state?: string; code?: string } = {},
    signal?: AbortSignal,
  ): Promise<GitHubAppInstallationRepos> {
    return this._request<GitHubAppInstallationRepos>(
      "GET",
      `/integrations/github-app/installations/${encodePathSegment(installationId)}/repos`,
      {
        query: {
          install_state: query.install_state,
          code: query.code,
        },
        signal,
      },
    );
  }

  /** POST /api/v1/integrations/github-app/installations/link */
  async linkGitHubAppInstallation(
    req: LinkGitHubAppInstallationRequest,
    signal?: AbortSignal,
  ): Promise<LinkGitHubAppInstallationResponse> {
    const payload = stripUndefined({
      installation_id: req.installation_id,
      install_state: req.install_state,
      code: req.code,
      link_token: req.link_token,
      name: req.name,
      default_size: req.default_size,
      required_labels: req.required_labels,
      selected_repos: req.selected_repos,
      cache_snapshot_id: req.cache_snapshot_id,
      enable_nested_kvm: req.enable_nested_kvm,
      runner_group_id: req.runner_group_id,
      runner_group_name: req.runner_group_name,
      onboarding_scope: req.onboarding_scope,
      allowed_github_actors: req.allowed_github_actors,
      runner_version: req.runner_version,
      auto_terminate_on_complete: req.auto_terminate_on_complete,
      allow_public_repos: req.allow_public_repos,
      allow_fork_prs: req.allow_fork_prs,
    });
    const data = await this._request<Record<string, unknown>>(
      "POST",
      "/integrations/github-app/installations/link",
      { body: payload, signal },
    );
    return {
      integration: unwrapGhaIntegration(data),
      webhook_url: typeof data.webhook_url === "string" ? data.webhook_url : undefined,
      webhook_secret: typeof data.webhook_secret === "string" ? data.webhook_secret : undefined,
    };
  }

  // -------------------------------------------------------------------------
  // Live Crash Debug Artifacts, Doom-Loop Guardrail, Checkpoints & VCR
  // -------------------------------------------------------------------------

  /** POST /api/v1/sandboxes/{id}/freeze-debug */
  async freezeDebugArtifact(
    sandboxId: string,
    opts: FreezeDebugOptions = {},
    signal?: AbortSignal,
  ): Promise<FreezeDebugResponse> {
    const payload = stripUndefined({
      include_ram: opts.include_ram,
      reason: opts.reason,
      exit_code: opts.exit_code,
      ttl_hours: opts.ttl_hours,
    });
    const hasBody = Object.keys(payload).length > 0;
    return this._request<FreezeDebugResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(sandboxId)}/freeze-debug`,
      {
        body: hasBody ? payload : undefined,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      },
    );
  }

  /** POST /api/v1/receipts/{receipt_id}/debug-fork */
  async debugForkReceipt(
    receiptId: string,
    opts: DebugForkOptions = {},
    signal?: AbortSignal,
  ): Promise<DebugForkResponse> {
    const payload = stripUndefined({
      name: opts.name,
      network_policy: opts.network_policy,
    });
    const hasBody = Object.keys(payload).length > 0;
    return this._request<DebugForkResponse>(
      "POST",
      `/receipts/${encodePathSegment(receiptId)}/debug-fork`,
      {
        body: hasBody ? payload : undefined,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      },
    );
  }

  /** GET /api/v1/debug-artifacts */
  async listDebugArtifacts(signal?: AbortSignal): Promise<DebugArtifact[]> {
    const data = await this._request<DebugArtifact[] | { debug_artifacts?: DebugArtifact[] }>(
      "GET",
      "/debug-artifacts",
      { signal, retry: true },
    );
    return Array.isArray(data) ? data : (data?.debug_artifacts ?? []);
  }

  /** DELETE /api/v1/debug-artifacts/{artifact_id} (204 No Content) */
  async deleteDebugArtifact(artifactId: string, signal?: AbortSignal): Promise<void> {
    await this._request<void>("DELETE", `/debug-artifacts/${encodePathSegment(artifactId)}`, {
      responseType: "empty",
      signal,
      retry: true,
    });
  }

  /** POST /api/v1/sandboxes/{id}/doom-loop/reset */
  async resetDoomLoop(sandboxId: string, signal?: AbortSignal): Promise<ResetDoomLoopResponse> {
    return this._request<ResetDoomLoopResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(sandboxId)}/doom-loop/reset`,
      { signal },
    );
  }

  /** POST /api/v1/sandboxes/{id}/checkpoints */
  async createCheckpoint(
    sandboxId: string,
    opts: CreateCheckpointOptions = {},
    signal?: AbortSignal,
  ): Promise<CreateCheckpointResponse> {
    const payload = stripUndefined({
      label: opts.label,
      include_ram: opts.include_ram,
      trigger: opts.trigger,
    });
    const hasBody = Object.keys(payload).length > 0;
    return this._request<CreateCheckpointResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(sandboxId)}/checkpoints`,
      {
        body: hasBody ? payload : undefined,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      },
    );
  }

  /** GET /api/v1/sandboxes/{id}/checkpoints */
  async listCheckpoints(
    sandboxId: string,
    signal?: AbortSignal,
  ): Promise<ListCheckpointsResponse> {
    return this._request<ListCheckpointsResponse>(
      "GET",
      `/sandboxes/${encodePathSegment(sandboxId)}/checkpoints`,
      { signal, retry: true },
    );
  }

  /** POST /api/v1/sandboxes/{id}/rewind */
  async rewindSandbox(
    sandboxId: string,
    opts: RewindSandboxOptions = {},
    signal?: AbortSignal,
  ): Promise<RewindSandboxResponse> {
    const payload = stripUndefined({
      checkpoint_id: opts.checkpoint_id,
      steps: opts.steps,
      fork_name: opts.fork_name,
      network_policy: opts.network_policy,
    });
    const hasBody = Object.keys(payload).length > 0;
    return this._request<RewindSandboxResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(sandboxId)}/rewind`,
      {
        body: hasBody ? payload : undefined,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      },
    );
  }

  /** DELETE /api/v1/sandboxes/{id}/checkpoints/{checkpoint_id} (204 No Content) */
  async deleteCheckpoint(
    sandboxId: string,
    checkpointId: string,
    signal?: AbortSignal,
  ): Promise<void> {
    await this._request<void>(
      "DELETE",
      `/sandboxes/${encodePathSegment(sandboxId)}/checkpoints/${encodePathSegment(checkpointId)}`,
      { responseType: "empty", signal, retry: true },
    );
  }

  /** GET /api/v1/cassettes */
  async listCassettes(signal?: AbortSignal): Promise<EgressCassetteSummary[]> {
    const data = await this._request<
      EgressCassetteSummary[] | { cassettes?: EgressCassetteSummary[] }
    >("GET", "/cassettes", { signal, retry: true });
    return Array.isArray(data) ? data : (data?.cassettes ?? []);
  }

  /** POST /api/v1/cassettes */
  async createCassette(
    opts: CreateCassetteOptions,
    signal?: AbortSignal,
  ): Promise<EgressCassetteDetail> {
    const payload = stripUndefined({
      name: opts.name,
      description: opts.description,
      domains: opts.domains,
      entries: opts.entries,
    });
    return this._request<EgressCassetteDetail>("POST", "/cassettes", {
      body: payload,
      signal,
    });
  }

  /** GET /api/v1/cassettes/{cassette_id} */
  async getCassette(cassetteId: string, signal?: AbortSignal): Promise<EgressCassetteDetail> {
    return this._request<EgressCassetteDetail>(
      "GET",
      `/cassettes/${encodePathSegment(cassetteId)}`,
      { signal, retry: true },
    );
  }

  /** DELETE /api/v1/cassettes/{cassette_id} (204 No Content) */
  async deleteCassette(cassetteId: string, signal?: AbortSignal): Promise<void> {
    await this._request<void>("DELETE", `/cassettes/${encodePathSegment(cassetteId)}`, {
      responseType: "empty",
      signal,
      retry: true,
    });
  }

  /** POST /api/v1/sandboxes/{id}/vcr/flush */
  async flushVcr(sandboxId: string, signal?: AbortSignal): Promise<FlushVcrResponse> {
    return this._request<FlushVcrResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(sandboxId)}/vcr/flush`,
      { signal },
    );
  }

  // -------------------------------------------------------------------------
  // Custom Templates & Per-Org Warm Pools
  // -------------------------------------------------------------------------

  /** GET /api/v1/templates */
  async listTemplates(signal?: AbortSignal): Promise<ListTemplatesResponse> {
    const data = await this._request<Partial<ListTemplatesResponse>>("GET", "/templates", {
      signal,
      retry: true,
    });
    return {
      templates: data?.templates ?? [],
      official_templates: data?.official_templates ?? [],
    };
  }

  /** POST /api/v1/templates */
  async createTemplate(req: CreateTemplateRequest, signal?: AbortSignal): Promise<TemplateRecord> {
    const payload = stripUndefined({
      name: req.name,
      slug: req.slug,
      description: req.description,
      base_image: req.base_image,
      dockerfile: req.dockerfile,
      setup_script: req.setup_script,
      env_vars: req.env_vars,
      warm_pool_size: req.warm_pool_size,
      warm_pool_tier: req.warm_pool_tier,
      build: req.build,
      build_async: req.build_async,
    });
    const res = await this._request<TemplateRecord | { template: TemplateRecord }>(
      "POST",
      "/templates",
      {
        body: payload,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 240_000) : this.timeoutMs,
      },
    );
    return "template" in res ? res.template : res;
  }

  /** GET /api/v1/templates/{id} */
  async getTemplate(idOrSlug: string, signal?: AbortSignal): Promise<GetTemplateResponse> {
    return this._request<GetTemplateResponse>(
      "GET",
      `/templates/${encodePathSegment(idOrSlug)}`,
      { signal, retry: true },
    );
  }

  /** PATCH /api/v1/templates/{id} */
  async updateTemplate(
    idOrSlug: string,
    req: UpdateTemplateRequest,
    signal?: AbortSignal,
  ): Promise<TemplateRecord> {
    const payload = stripUndefined({
      description: req.description,
      dockerfile: req.dockerfile,
      setup_script: req.setup_script,
      env_vars: req.env_vars,
      warm_pool_size: req.warm_pool_size,
      warm_pool_tier: req.warm_pool_tier,
    });
    const res = await this._request<TemplateRecord | { template: TemplateRecord }>(
      "PATCH",
      `/templates/${encodePathSegment(idOrSlug)}`,
      { body: payload, signal },
    );
    return "template" in res ? res.template : res;
  }

  /** DELETE /api/v1/templates/{id} */
  async deleteTemplate(idOrSlug: string, signal?: AbortSignal): Promise<DeleteTemplateResponse> {
    return this._request<DeleteTemplateResponse>(
      "DELETE",
      `/templates/${encodePathSegment(idOrSlug)}`,
      { signal },
    );
  }

  /** POST /api/v1/templates/{id}/build */
  async buildTemplate(
    idOrSlug: string,
    req: BuildTemplateRequest = {},
    signal?: AbortSignal,
  ): Promise<TemplateRecord> {
    const payload = stripUndefined({
      build_async: req.build_async,
    });
    const res = await this._request<TemplateRecord | { template: TemplateRecord }>(
      "POST",
      `/templates/${encodePathSegment(idOrSlug)}/build`,
      {
        body: payload,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 240_000) : this.timeoutMs,
      },
    );
    return "template" in res ? res.template : res;
  }

  // -------------------------------------------------------------------------
  // One-Tap Slack Interactive Approvals
  // -------------------------------------------------------------------------

  /** GET /api/v1/integrations/slack-approvals */
  async getSlackApprovals(signal?: AbortSignal): Promise<SlackApprovalsResponse> {
    return this._request<SlackApprovalsResponse>("GET", "/integrations/slack-approvals", {
      signal,
      retry: true,
    });
  }

  /** PUT /api/v1/integrations/slack-approvals */
  async configureSlackApprovals(
    req: ConfigureSlackApprovalsRequest,
    signal?: AbortSignal,
  ): Promise<SlackApprovalsResponse> {
    const payload = stripUndefined({
      enabled: req.enabled,
      channel_id: req.channel_id,
      workspace_name: req.workspace_name,
      bot_token: req.bot_token,
      signing_secret: req.signing_secret,
    });
    return this._request<SlackApprovalsResponse>("PUT", "/integrations/slack-approvals", {
      body: payload,
      signal,
    });
  }

  /** DELETE /api/v1/integrations/slack-approvals */
  async deleteSlackApprovals(signal?: AbortSignal): Promise<DeleteSlackApprovalsResponse> {
    return this._request<DeleteSlackApprovalsResponse>("DELETE", "/integrations/slack-approvals", {
      signal,
    });
  }

  /** POST /api/v1/integrations/slack-approvals/test */
  async testSlackApprovals(signal?: AbortSignal): Promise<TestSlackApprovalsResponse> {
    return this._request<TestSlackApprovalsResponse>("POST", "/integrations/slack-approvals/test", {
      body: {},
      signal,
    });
  }

  // -------------------------------------------------------------------------
  // Organization OpenTelemetry OTLP/HTTP Exporter (Pro & Scale)
  // -------------------------------------------------------------------------

  /** GET /api/v1/observability/otel */
  async getOtelConfig(signal?: AbortSignal): Promise<OtelExporterConfig> {
    return this._request<OtelExporterConfig>("GET", "/observability/otel", {
      signal,
      retry: true,
    });
  }

  /** PUT /api/v1/observability/otel */
  async setOtelConfig(
    req: SetOtelConfigRequest,
    signal?: AbortSignal,
  ): Promise<OtelExporterConfig> {
    const payload = stripUndefined({
      enabled: req.enabled,
      endpoint_url: req.endpoint_url,
      headers: req.headers,
      auth_secret_ref: req.auth_secret_ref === null ? "" : req.auth_secret_ref,
      include_events: req.include_events,
    });
    return this._request<OtelExporterConfig>("PUT", "/observability/otel", {
      body: payload,
      signal,
    });
  }

  /** DELETE /api/v1/observability/otel */
  async deleteOtelConfig(signal?: AbortSignal): Promise<DeleteOtelConfigResponse> {
    return this._request<DeleteOtelConfigResponse>("DELETE", "/observability/otel", {
      signal,
    });
  }

  /** POST /api/v1/observability/otel/test */
  async testOtelConfig(signal?: AbortSignal): Promise<OtelTestResult> {
    return this._request<OtelTestResult>("POST", "/observability/otel/test", {
      body: {},
      signal,
    });
  }

  // -------------------------------------------------------------------------
  // Observability Alarms
  // -------------------------------------------------------------------------

  /** GET /api/v1/alarms */
  async listAlarms(
    opts: ListAlarmsOptions = {},
    signal?: AbortSignal,
  ): Promise<AlarmView[]> {
    const query: Record<string, string | undefined> = {
      sandbox_id: opts.sandbox_id,
      status: opts.status,
    };
    const data = await this._request<{ alarms?: AlarmView[] } | AlarmView[]>(
      "GET",
      "/alarms",
      {
        query: opts.sandbox_id !== undefined || opts.status !== undefined ? query : undefined,
        signal,
        retry: true,
      },
    );
    return Array.isArray(data) ? data : (data?.alarms ?? []);
  }

  /** POST /api/v1/alarms */
  async createAlarm(
    input: AlarmInput,
    signal?: AbortSignal,
  ): Promise<AlarmMutationResponse> {
    const payload = stripUndefined({
      name: input.name,
      description: input.description,
      enabled: input.enabled,
      target: input.target,
      condition: input.condition,
      when_not_running: input.when_not_running,
      not_running_grace_secs: input.not_running_grace_secs,
      startup_grace_secs: input.startup_grace_secs,
      repeat_interval_secs: input.repeat_interval_secs,
      notify_on_resolve: input.notify_on_resolve,
      channels: input.channels,
    });
    return this._request<AlarmMutationResponse>("POST", "/alarms", {
      body: payload,
      signal,
    });
  }

  /** GET /api/v1/alarms/{id} */
  async getAlarm(id: string, signal?: AbortSignal): Promise<AlarmView> {
    const data = await this._request<{ alarm?: AlarmView } | AlarmView>(
      "GET",
      `/alarms/${encodePathSegment(id)}`,
      { signal, retry: true },
    );
    return "alarm" in data && data.alarm ? data.alarm : (data as AlarmView);
  }

  /** PATCH /api/v1/alarms/{id} */
  async updateAlarm(
    id: string,
    input: AlarmUpdateInput,
    signal?: AbortSignal,
  ): Promise<AlarmMutationResponse> {
    const payload = stripUndefined({
      name: input.name,
      description: input.description,
      enabled: input.enabled,
      target: input.target,
      condition: input.condition,
      when_not_running: input.when_not_running,
      not_running_grace_secs: input.not_running_grace_secs,
      startup_grace_secs: input.startup_grace_secs,
      repeat_interval_secs: input.repeat_interval_secs,
      notify_on_resolve: input.notify_on_resolve,
      channels: input.channels,
    });
    return this._request<AlarmMutationResponse>(
      "PATCH",
      `/alarms/${encodePathSegment(id)}`,
      {
        body: payload,
        signal,
      },
    );
  }

  /** DELETE /api/v1/alarms/{id} (204 No Content) */
  async deleteAlarm(id: string, signal?: AbortSignal): Promise<void> {
    await this._request<void>("DELETE", `/alarms/${encodePathSegment(id)}`, {
      responseType: "empty",
      signal,
    });
  }

  /** POST /api/v1/alarms/{id}/mute */
  async muteAlarm(
    id: string,
    durationSecs: number,
    signal?: AbortSignal,
  ): Promise<AlarmView> {
    const data = await this._request<{ alarm?: AlarmView } | AlarmView>(
      "POST",
      `/alarms/${encodePathSegment(id)}/mute`,
      {
        body: { duration_secs: durationSecs },
        signal,
      },
    );
    return "alarm" in data && data.alarm ? data.alarm : (data as AlarmView);
  }

  /** POST /api/v1/alarms/{id}/test */
  async testAlarm(
    id: string,
    signal?: AbortSignal,
  ): Promise<AlarmChannelTestResult[]> {
    const data = await this._request<
      { results?: AlarmChannelTestResult[] } | AlarmChannelTestResult[]
    >("POST", `/alarms/${encodePathSegment(id)}/test`, {
      body: {},
      signal,
    });
    return Array.isArray(data) ? data : (data?.results ?? []);
  }

  /** GET /api/v1/alarms/{id}/events */
  async listAlarmEvents(
    id: string,
    opts: ListAlarmEventsOptions = {},
    signal?: AbortSignal,
  ): Promise<AlarmEventView[]> {
    const query: Record<string, number | undefined> = {
      limit: opts.limit,
    };
    const data = await this._request<
      { events?: AlarmEventView[] } | AlarmEventView[]
    >("GET", `/alarms/${encodePathSegment(id)}/events`, {
      query: opts.limit !== undefined ? query : undefined,
      signal,
      retry: true,
    });
    return Array.isArray(data) ? data : (data?.events ?? []);
  }

  // -------------------------------------------------------------------------
  // Batch Evals
  // -------------------------------------------------------------------------

  /** GET /api/v1/evals */
  async listEvals(signal?: AbortSignal): Promise<EvalRunRecord[]> {
    const data = await this._request<EvalRunRecord[] | { evals?: EvalRunRecord[] }>(
      "GET",
      "/evals",
      { signal, retry: true },
    );
    return Array.isArray(data) ? data : (data?.evals ?? []);
  }

  /** POST /api/v1/evals */
  async createEval(req: CreateEvalRequest, signal?: AbortSignal): Promise<EvalRunRecord> {
    const payload = stripUndefined({
      name: req.name,
      tasks: req.tasks,
      max_concurrency: req.max_concurrency,
      timeout_secs: req.timeout_secs,
      template: req.template,
      from_snapshot: req.from_snapshot,
      size: req.size,
      region: req.region,
      volumes: req.volumes,
      cassette_id: req.cassette_id,
      vcr_on_miss: req.vcr_on_miss,
      network_policy: req.network_policy,
      max_llm_spend_usd: req.max_llm_spend_usd,
      freeze_on_failure: req.freeze_on_failure,
      labels: req.labels,
    });
    const res = await this._request<EvalRunRecord | { eval: EvalRunRecord }>("POST", "/evals", {
      body: payload,
      signal,
    });
    return "eval" in res ? res.eval : res;
  }

  /** GET /api/v1/evals/{eval_id} */
  async getEval(evalId: string, signal?: AbortSignal): Promise<EvalRunRecord> {
    const res = await this._request<EvalRunRecord | { eval: EvalRunRecord }>(
      "GET",
      `/evals/${encodePathSegment(evalId)}`,
      { signal, retry: true },
    );
    return "eval" in res ? res.eval : res;
  }

  /** DELETE /api/v1/evals/{eval_id} */
  async deleteEval(evalId: string, signal?: AbortSignal): Promise<DeleteEvalResponse> {
    return this._request<DeleteEvalResponse>("DELETE", `/evals/${encodePathSegment(evalId)}`, {
      signal,
    });
  }

  // -------------------------------------------------------------------------
  // Procedures
  // -------------------------------------------------------------------------

  /** GET /api/v1/procedures */
  async listProcedures(
    query: ListProceduresQuery = {},
    signal?: AbortSignal,
  ): Promise<ProcedureRecord[]> {
    const data = await this._request<ProcedureRecord[] | ListProceduresResponse>(
      "GET",
      "/procedures",
      {
        query: {
          status: query.status,
          limit: query.limit,
        },
        signal,
        retry: true,
      },
    );
    return Array.isArray(data) ? data : (data?.procedures ?? []);
  }

  /** POST /api/v1/procedures */
  async createProcedure(
    req: CreateProcedureRequest,
    signal?: AbortSignal,
  ): Promise<CreateProcedureResponse> {
    const payload = stripUndefined({
      slug: req.slug,
      name: req.name,
      description: req.description,
      source_go: req.source_go,
      input_schema: req.input_schema,
      output_schema: req.output_schema,
      requested_capabilities: req.requested_capabilities,
      fixtures: req.fixtures,
      policy: req.policy,
      authority: req.authority,
    });
    return this._request<CreateProcedureResponse>("POST", "/procedures", {
      body: payload,
      signal,
    });
  }

  /** GET /api/v1/procedures/{procedure_id} */
  async getProcedure(procedureId: string, signal?: AbortSignal): Promise<GetProcedureResponse> {
    return this._request<GetProcedureResponse>(
      "GET",
      `/procedures/${encodePathSegment(procedureId)}`,
      { signal, retry: true },
    );
  }

  /** POST /api/v1/procedures/{procedure_id}/revisions */
  async createProcedureRevision(
    procedureId: string,
    req: CreateProcedureRevisionRequest,
    signal?: AbortSignal,
  ): Promise<CreateProcedureRevisionResponse> {
    const payload = stripUndefined({
      summary: req.summary,
      source_go: req.source_go,
      input_schema: req.input_schema,
      output_schema: req.output_schema,
      requested_capabilities: req.requested_capabilities,
      fixtures: req.fixtures,
      authority: req.authority,
    });
    return this._request<CreateProcedureRevisionResponse>(
      "POST",
      `/procedures/${encodePathSegment(procedureId)}/revisions`,
      { body: payload, signal },
    );
  }

  /** POST /api/v1/procedures/{procedure_id}/simulate */
  async simulateProcedure(
    procedureId: string,
    req: SimulateProcedureRequest = {},
    signal?: AbortSignal,
  ): Promise<SimulateProcedureResponse> {
    const payload = stripUndefined({
      revision: req.revision,
      run_adversarial: req.run_adversarial,
    });
    return this._request<SimulateProcedureResponse>(
      "POST",
      `/procedures/${encodePathSegment(procedureId)}/simulate`,
      {
        body: payload,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 180_000) : this.timeoutMs,
      },
    );
  }

  /** POST /api/v1/procedures/{procedure_id}/submit */
  async submitProcedureForApproval(
    procedureId: string,
    req: SubmitProcedureRequest = {},
    signal?: AbortSignal,
  ): Promise<SubmitProcedureResponse> {
    const payload = stripUndefined({
      revision: req.revision,
    });
    return this._request<SubmitProcedureResponse>(
      "POST",
      `/procedures/${encodePathSegment(procedureId)}/submit`,
      { body: payload, signal },
    );
  }

  /** POST /api/v1/procedures/{procedure_id}/test-input */
  async testProcedureInput(
    procedureId: string,
    req: TestProcedureInputRequest,
    signal?: AbortSignal,
  ): Promise<ProcedureSingleSimResult> {
    const payload = stripUndefined({
      revision: req.revision,
      input: req.input,
      simulate_decision: req.simulate_decision,
      simulate_drift: req.simulate_drift,
      simulate_outbox_failure: req.simulate_outbox_failure,
      fixtures_override: req.fixtures_override,
      authority_grant: req.authority_grant,
    });
    const res = await this._request<ProcedureSingleSimResult | TestProcedureInputResponse>(
      "POST",
      `/procedures/${encodePathSegment(procedureId)}/test-input`,
      {
        body: payload,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      },
    );
    return "simulation_run" in res && res.simulation_run ? res.simulation_run : (res as ProcedureSingleSimResult);
  }

  /** POST /api/v1/procedures/{procedure_id}/test-cases */
  async saveProcedureTestCase(
    procedureId: string,
    req: SaveProcedureTestCaseRequest,
    signal?: AbortSignal,
  ): Promise<SaveProcedureTestCaseResponse> {
    const payload = stripUndefined({
      name: req.name,
      input: req.input,
      expected_status: req.expected_status,
      expected_decision: req.expected_decision,
      simulate_decision: req.simulate_decision,
      simulate_drift: req.simulate_drift,
    });
    return this._request<SaveProcedureTestCaseResponse>(
      "POST",
      `/procedures/${encodePathSegment(procedureId)}/test-cases`,
      { body: payload, signal },
    );
  }

  /** POST /api/v1/procedures/{procedure_id}/approve */
  async approveProcedure(
    procedureId: string,
    req: ApproveProcedureRequest,
    signal?: AbortSignal,
  ): Promise<ApproveProcedureResponse> {
    const payload = stripUndefined({
      action: req.action,
      revision: req.revision,
      note: req.note,
      authorized_capabilities: req.authorized_capabilities,
    });
    return this._request<ApproveProcedureResponse>(
      "POST",
      `/procedures/${encodePathSegment(procedureId)}/approve`,
      { body: payload, signal },
    );
  }

  /** PUT /api/v1/procedures/{procedure_id}/policy */
  async updateProcedurePolicy(
    procedureId: string,
    req: UpdateProcedurePolicyRequest,
    signal?: AbortSignal,
  ): Promise<ProcedureRecord> {
    const payload = stripUndefined({
      status: req.status,
      auto_approve_max: req.auto_approve_max,
      policy_field: req.policy_field,
      daily_value_cap: req.daily_value_cap,
      max_pending_approvals: req.max_pending_approvals,
      rate_limit_per_hour: req.rate_limit_per_hour,
      concurrency_limit: req.concurrency_limit,
      concurrency_key: req.concurrency_key,
      max_phase_duration_secs: req.max_phase_duration_secs,
      approval_timeout_secs: req.approval_timeout_secs,
      require_approval_always: req.require_approval_always,
      allowed_caller_key_ids: req.allowed_caller_key_ids,
    });
    const res = await this._request<ProcedureRecord | UpdateProcedurePolicyResponse>(
      "PUT",
      `/procedures/${encodePathSegment(procedureId)}/policy`,
      { body: payload, signal },
    );
    return "procedure" in res && res.procedure ? res.procedure : (res as ProcedureRecord);
  }

  /** POST /api/v1/procedures/{procedure_id}/invoke */
  async invokeProcedure(
    procedureId: string,
    req: InvokeProcedureRequest,
    signal?: AbortSignal,
  ): Promise<ProcedureInvocationRecord> {
    const idempotencyKey = req.idempotency_key ?? req.idempotencyKey;
    const grantId = req.grant_id ?? req.grantId;
    const payload = stripUndefined({
      input: req.input,
      revision: req.revision,
      idempotency_key: idempotencyKey,
      grant_id: grantId,
    });
    const headers = idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined;
    const res = await this._request<ProcedureInvocationRecord | ProcedureInvocationEnvelope>(
      "POST",
      `/procedures/${encodePathSegment(procedureId)}/invoke`,
      {
        body: payload,
        headers,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      },
    );
    return "invocation" in res && res.invocation ? res.invocation : (res as ProcedureInvocationRecord);
  }

  /** GET /api/v1/procedures/{procedure_id}/invocations */
  async listProcedureInvocations(
    procedureId: string,
    query: ListProcedureInvocationsQuery = {},
    signal?: AbortSignal,
  ): Promise<ProcedureInvocationRecord[]> {
    const data = await this._request<ProcedureInvocationRecord[] | ListProcedureInvocationsResponse>(
      "GET",
      `/procedures/${encodePathSegment(procedureId)}/invocations`,
      {
        query: {
          status: query.status,
          limit: query.limit,
        },
        signal,
        retry: true,
      },
    );
    return Array.isArray(data) ? data : (data?.invocations ?? []);
  }

  /** GET /api/v1/procedures/{procedure_id}/invocations/{invocation_id} */
  async getProcedureInvocation(
    procedureId: string,
    invocationId: string,
    signal?: AbortSignal,
  ): Promise<ProcedureInvocationRecord> {
    const res = await this._request<ProcedureInvocationRecord | ProcedureInvocationEnvelope>(
      "GET",
      `/procedures/${encodePathSegment(procedureId)}/invocations/${encodePathSegment(invocationId)}`,
      { signal, retry: true },
    );
    return "invocation" in res && res.invocation ? res.invocation : (res as ProcedureInvocationRecord);
  }

  /** POST /api/v1/procedures/{procedure_id}/invocations/{invocation_id}/decide */
  async decideProcedureApproval(
    procedureId: string,
    invocationId: string,
    req: DecideProcedureApprovalRequest,
    signal?: AbortSignal,
  ): Promise<ProcedureInvocationRecord> {
    const payload = stripUndefined({
      decision: req.decision,
      note: req.note,
    });
    const res = await this._request<ProcedureInvocationRecord | ProcedureInvocationEnvelope>(
      "POST",
      `/procedures/${encodePathSegment(procedureId)}/invocations/${encodePathSegment(invocationId)}/decide`,
      {
        body: payload,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      },
    );
    return "invocation" in res && res.invocation ? res.invocation : (res as ProcedureInvocationRecord);
  }

  /** POST /api/v1/procedures/{procedure_id}/invocations/{invocation_id}/action */
  async actOnProcedureInvocation(
    procedureId: string,
    invocationId: string,
    req: ActOnProcedureInvocationRequest,
    signal?: AbortSignal,
  ): Promise<ProcedureInvocationRecord> {
    const payload = stripUndefined({
      action: req.action,
      note: req.note,
    });
    const res = await this._request<ProcedureInvocationRecord | ProcedureInvocationEnvelope>(
      "POST",
      `/procedures/${encodePathSegment(procedureId)}/invocations/${encodePathSegment(invocationId)}/action`,
      {
        body: payload,
        signal,
        timeoutMs: this.timeoutMs > 0 ? Math.max(this.timeoutMs, 120_000) : this.timeoutMs,
      },
    );
    return "invocation" in res && res.invocation ? res.invocation : (res as ProcedureInvocationRecord);
  }

  // -------------------------------------------------------------------------
  // Event-Bound Authority
  // -------------------------------------------------------------------------

  /** GET /api/v1/authority/sources */
  async listAuthoritySources(signal?: AbortSignal): Promise<AuthoritySourceView[]> {
    const data = await this._request<AuthoritySourceView[] | ListAuthoritySourcesResponse>(
      "GET",
      "/authority/sources",
      { signal, retry: true },
    );
    return Array.isArray(data) ? data : (data?.sources ?? []);
  }

  /** POST /api/v1/authority/sources */
  async createAuthoritySource(
    req: CreateAuthoritySourceRequest,
    signal?: AbortSignal,
  ): Promise<AuthoritySourceView> {
    const payload = stripUndefined({
      slug: req.slug,
      name: req.name,
      description: req.description,
      ingest_mode: req.ingest_mode,
      authority_namespace: req.authority_namespace,
      allowed_procedures: req.allowed_procedures,
      event_type_field: req.event_type_field,
      allowed_event_types: req.allowed_event_types,
      event_id_pointer: req.event_id_pointer,
      business_operation_id_pointer: req.business_operation_id_pointer,
      facts_schema: req.facts_schema,
      default_ttl_secs: req.default_ttl_secs,
      max_mints_per_hour: req.max_mints_per_hour,
      max_active_grants: req.max_active_grants,
      signing_secret: req.signing_secret,
    });
    const res = await this._request<AuthoritySourceView | { source: AuthoritySourceView }>(
      "POST",
      "/authority/sources",
      { body: payload, signal },
    );
    return "source" in res && res.source ? res.source : (res as AuthoritySourceView);
  }

  /** GET /api/v1/authority/sources/{source_id} */
  async getAuthoritySource(
    sourceId: string,
    signal?: AbortSignal,
  ): Promise<GetAuthoritySourceResponse> {
    return this._request<GetAuthoritySourceResponse>(
      "GET",
      `/authority/sources/${encodePathSegment(sourceId)}`,
      { signal, retry: true },
    );
  }

  /** PUT /api/v1/authority/sources/{source_id} */
  async updateAuthoritySource(
    sourceId: string,
    req: UpdateAuthoritySourceRequest,
    signal?: AbortSignal,
  ): Promise<AuthoritySourceView> {
    const payload = stripUndefined({
      name: req.name,
      description: req.description,
      status: req.status,
      allowed_procedures: req.allowed_procedures,
      event_type_field: req.event_type_field,
      allowed_event_types: req.allowed_event_types,
      event_id_pointer: req.event_id_pointer,
      business_operation_id_pointer: req.business_operation_id_pointer,
      facts_schema: req.facts_schema,
      default_ttl_secs: req.default_ttl_secs,
      max_mints_per_hour: req.max_mints_per_hour,
      max_active_grants: req.max_active_grants,
    });
    const res = await this._request<AuthoritySourceView | { source: AuthoritySourceView }>(
      "PUT",
      `/authority/sources/${encodePathSegment(sourceId)}`,
      { body: payload, signal },
    );
    return "source" in res && res.source ? res.source : (res as AuthoritySourceView);
  }

  /** POST /api/v1/authority/sources/{source_id}/rotate-secret */
  async rotateAuthoritySourceSecret(
    sourceId: string,
    req: RotateAuthoritySecretRequest = {},
    signal?: AbortSignal,
  ): Promise<AuthoritySourceView> {
    const payload = stripUndefined({
      signing_secret: req.signing_secret,
      grace_period_secs: req.grace_period_secs,
    });
    const res = await this._request<AuthoritySourceView | { source: AuthoritySourceView }>(
      "POST",
      `/authority/sources/${encodePathSegment(sourceId)}/rotate-secret`,
      { body: payload, signal },
    );
    return "source" in res && res.source ? res.source : (res as AuthoritySourceView);
  }

  /** POST /api/v1/authority/sources/{source_id}/test-extract */
  async testAuthoritySourceExtract(
    sourceId: string,
    req: TestAuthorityExtractRequest,
    signal?: AbortSignal,
  ): Promise<TestAuthorityExtractResponse> {
    const payload = stripUndefined({
      payload: req.payload,
      webhook_id: req.webhook_id,
    });
    return this._request<TestAuthorityExtractResponse>(
      "POST",
      `/authority/sources/${encodePathSegment(sourceId)}/test-extract`,
      { body: payload, signal },
    );
  }

  /** POST /api/v1/authority/sources/{source_id}/events */
  async mintAuthorityEvent(
    sourceId: string,
    req: MintAuthorityEventRequest,
    signal?: AbortSignal,
  ): Promise<MintAuthorityEventResponse> {
    return this._request<MintAuthorityEventResponse>(
      "POST",
      `/authority/sources/${encodePathSegment(sourceId)}/events`,
      { body: { payload: req.payload }, signal },
    );
  }

  /** GET /api/v1/authority/grants */
  async listAuthorityGrants(
    query: ListAuthorityGrantsQuery = {},
    signal?: AbortSignal,
  ): Promise<AuthorityGrantView[]> {
    const data = await this._request<AuthorityGrantView[] | ListAuthorityGrantsResponse>(
      "GET",
      "/authority/grants",
      {
        query: {
          source_id: query.source_id,
          procedure_id: query.procedure_id,
          status: query.status,
          limit: query.limit,
        },
        signal,
        retry: true,
      },
    );
    return Array.isArray(data) ? data : (data?.grants ?? []);
  }

  /** GET /api/v1/authority/grants/{grant_id} */
  async getAuthorityGrant(
    grantId: string,
    signal?: AbortSignal,
  ): Promise<GetAuthorityGrantResponse> {
    return this._request<GetAuthorityGrantResponse>(
      "GET",
      `/authority/grants/${encodePathSegment(grantId)}`,
      { signal, retry: true },
    );
  }

  /** POST /api/v1/authority/grants/{grant_id}/revoke */
  async revokeAuthorityGrant(
    grantId: string,
    req: RevokeAuthorityGrantRequest = {},
    signal?: AbortSignal,
  ): Promise<RevokeAuthorityGrantResponse> {
    const payload = stripUndefined({
      reason: req.reason,
    });
    return this._request<RevokeAuthorityGrantResponse>(
      "POST",
      `/authority/grants/${encodePathSegment(grantId)}/revoke`,
      { body: payload, signal },
    );
  }

  /** POST /api/v1/authority/grants/{grant_id}/reconcile */
  async reconcileAuthorityGrant(
    grantId: string,
    req: ReconcileAuthorityGrantRequest,
    signal?: AbortSignal,
  ): Promise<ReconcileAuthorityGrantResponse> {
    return this._request<ReconcileAuthorityGrantResponse>(
      "POST",
      `/authority/grants/${encodePathSegment(grantId)}/reconcile`,
      {
        body: {
          action: req.action,
          note: req.note,
        },
        signal,
      },
    );
  }

  // -------------------------------------------------------------------------
  // BYO Upstream Egress Proxy & OIDC Workload Identity / Cloud WIF
  // -------------------------------------------------------------------------

  /** POST /api/v1/sandboxes/{id}/network-policy/test-upstream */
  async testUpstreamProxy(
    id: string,
    req: TestUpstreamProxyRequest = {},
    signal?: AbortSignal,
  ): Promise<TestUpstreamProxyResponse> {
    const payload = stripUndefined({
      upstream_proxy: req.upstream_proxy,
      timeout_secs: req.timeout_secs,
    });
    return this._request<TestUpstreamProxyResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/network-policy/test-upstream`,
      { body: payload, signal },
    );
  }

  /** POST /api/v1/sandboxes/{id}/oidc-token */
  async mintSandboxOidcToken(
    id: string,
    req: MintSandboxOidcTokenRequest,
    signal?: AbortSignal,
  ): Promise<MintSandboxOidcTokenResponse> {
    const payload = stripUndefined({
      audience: req.audience,
      ttl_secs: req.ttl_secs,
      grant_id: req.grant_id,
    });
    return this._request<MintSandboxOidcTokenResponse>(
      "POST",
      `/sandboxes/${encodePathSegment(id)}/oidc-token`,
      { body: payload, signal },
    );
  }

  /** GET /.well-known/jwks.json (public asymmetric workload identity JWKS) */
  async getOidcJwks(signal?: AbortSignal): Promise<OidcJwksResponse> {
    return this._request<OidcJwksResponse>("GET", "/.well-known/jwks.json", {
      auth: false,
      signal,
      retry: true,
    });
  }

  /** GET /api/v1/auth/oidc-trust-bindings */
  async listOidcTrustBindings(signal?: AbortSignal): Promise<OidcTrustBinding[]> {
    return this._request<OidcTrustBinding[]>("GET", "/auth/oidc-trust-bindings", {
      signal,
      retry: true,
    });
  }

  /** POST /api/v1/auth/oidc-trust-bindings */
  async createOidcTrustBinding(
    req: CreateOidcTrustBindingRequest,
    signal?: AbortSignal,
  ): Promise<OidcTrustBinding> {
    const payload = stripUndefined({
      name: req.name,
      issuer: req.issuer,
      audience: req.audience,
      jwks_uri: req.jwks_uri,
      subject_pattern: req.subject_pattern,
      claim_match: req.claim_match,
      granted_scopes: req.granted_scopes,
      max_ttl_secs: req.max_ttl_secs,
    });
    return this._request<OidcTrustBinding>("POST", "/auth/oidc-trust-bindings", {
      body: payload,
      signal,
    });
  }

  /** DELETE /api/v1/auth/oidc-trust-bindings/{id} */
  async deleteOidcTrustBinding(id: string, signal?: AbortSignal): Promise<void> {
    await this._request<void>("DELETE", `/auth/oidc-trust-bindings/${encodePathSegment(id)}`, {
      responseType: "empty",
      signal,
    });
  }

  /** GET /api/v1/auth/passkeys */
  async listPasskeys(signal?: AbortSignal): Promise<ListPasskeysResponse> {
    return this._request<ListPasskeysResponse>("GET", "/auth/passkeys", {
      signal,
      retry: true,
    });
  }

  /** POST /api/v1/auth/passkeys/register/start */
  async startPasskeyRegistration(
    label?: string,
    signal?: AbortSignal,
  ): Promise<PasskeyRegistrationStartResponse> {
    return this._request<PasskeyRegistrationStartResponse>(
      "POST",
      "/auth/passkeys/register/start",
      {
        body: stripUndefined({ label }),
        signal,
      },
    );
  }

  /** POST /api/v1/auth/passkeys/register/finish */
  async finishPasskeyRegistration(
    req: { challenge_id: string; label?: string; credential: Record<string, unknown> },
    signal?: AbortSignal,
  ): Promise<{ passkey: UserPasskey }> {
    return this._request<{ passkey: UserPasskey }>(
      "POST",
      "/auth/passkeys/register/finish",
      {
        body: stripUndefined({
          challenge_id: req.challenge_id,
          label: req.label,
          credential: req.credential,
        }),
        signal,
      },
    );
  }

  /** DELETE /api/v1/auth/passkeys/{id} */
  async deletePasskey(
    id: string,
    signal?: AbortSignal,
  ): Promise<{ deleted: boolean; id: string }> {
    return this._request<{ deleted: boolean; id: string }>(
      "DELETE",
      `/auth/passkeys/${encodePathSegment(id)}`,
      { signal },
    );
  }

  /** POST /api/v1/auth/passkeys/step-up/start */
  async startPasskeyStepUp(
    approvalId: string,
    sandboxId?: string,
    signal?: AbortSignal,
  ): Promise<PasskeyStepUpStartResponse> {
    return this._request<PasskeyStepUpStartResponse>(
      "POST",
      "/auth/passkeys/step-up/start",
      {
        body: stripUndefined({
          approval_id: approvalId,
          sandbox_id: sandboxId,
        }),
        signal,
      },
    );
  }

  /** POST /api/v1/auth/oidc/exchange (public keyless Cloud WIF token exchange) */
  async exchangeOidcToken(
    req: OidcTokenExchangeRequest,
    signal?: AbortSignal,
  ): Promise<OidcTokenExchangeResponse> {
    if (typeof req.binding_id !== "string" || !req.binding_id.trim()) {
      throw new Ring0Error("binding_id is required for OIDC token exchange", {
        code: "invalid_argument",
      });
    }
    if (typeof req.token !== "string" || !req.token.trim()) {
      throw new Ring0Error("token is required for OIDC token exchange", {
        code: "invalid_argument",
      });
    }
    const payload = stripUndefined({
      binding_id: req.binding_id.trim(),
      token: req.token,
      ttl_secs: req.ttl_secs,
    });
    return this._request<OidcTokenExchangeResponse>("POST", "/auth/oidc/exchange", {
      body: payload,
      auth: false,
      requireSecureTransport: true,
      signal,
    });
  }
}

/**
 * Convenience factory for creating a Ring0Client.
 */
export function createClient(options?: Ring0ClientOptions): Ring0Client {
  return new Ring0Client(options);
}
