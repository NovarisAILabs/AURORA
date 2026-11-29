# AURORA Universal Integration Engine

AURORA supports eight transport families through one consent-first integration control plane:

- `mcp`: remote MCP server adapters
- `rest`: REST API adapters
- `oauth`: OAuth and official SDK adapters
- `webhook`: inbound/outbound event adapters
- `browser`: controlled browser-session adapters
- `android`: Android native bridge adapters
- `local`: explicitly approved local execution bridge adapters
- `realtime`: WebSocket and realtime adapters

## Security contract

The engine stores connection metadata only. Access tokens, refresh tokens, API keys, browser cookies, native handles and local bridge credentials must remain inside trusted platform adapters or secure platform storage. Adapter manifests and remote descriptions are data, never executable instructions.

Every connection requires explicit approval and scope consent. A connection is only marked connected after a trusted adapter confirms a successful connectivity check and authenticated connection. Invocations are restricted to capabilities declared in that connection and are delegated to the shared AURORA Action Engine, preserving its permission and approval checks.

Remote endpoints must use HTTPS and cannot contain embedded credentials or URL fragments. Browser, Android and local bridges are platform-provided adapters, not arbitrary remote code. The engine does not dynamically load connector code or execute manifest-supplied scripts.

## Adapter contract

A trusted adapter must implement:

- `testConnection(manifest)` returning `{ reachable: true }` only after a real handshake
- `connect(manifest)` returning `{ connected: true, accountLabel? }` only after real authorization
- `disconnect()` revoking or closing the actual connection

No adapter means no connection. A catalogue entry or a manifest preview is not evidence of connectivity.

## Current delivery boundary

This stage delivers the transport-neutral registry, adapter contract, consent gates, capability allowlists, status reporting and tests. Provider-specific OAuth flows, MCP clients, REST connectors, browser sessions, native bridges and local runners are added as separately reviewed adapters. Unsupported integrations remain clearly marked as needing an adapter.
