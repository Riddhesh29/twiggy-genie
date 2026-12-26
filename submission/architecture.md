# Architecture

```mermaid
flowchart TD
  U[Customer] --> UI[Next.js web interface]
  UI --> API[Commerce REST routes]
  UI --> G[Genie chat route]
  G --> P[Conversation planner]
  P --> C[Shared commerce services]
  API --> C
  M[MCP client] --> E[Remote MCP endpoint]
  E --> C
  C --> DB[Prisma / PostgreSQL]
  DB --> S[Order lifecycle simulator]
  S --> SSE[Order event stream]
  SSE --> UI
```

The web interface and MCP clients use the same commerce services for restaurant discovery, menus, cart changes, previews and orders. The local simulator advances order status and the event stream updates the tracker.
