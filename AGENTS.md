# AGENTS.md

## Project Vision: The Oracle Pattern
**m3-token-oracle** is not just a library; it is a **Judge-Led Development** infrastructure. In this paradigm, software engineering shifts from *Construction* to *Validation*. The goal is to create a deterministic loop where a Model (AI) generates UI components and the Oracle (this repo) validates them against the **Design Tokens Community Group (DTCG)** standard.

## 1. Core Tech Stack & Standards
*   **Language:** TypeScript (Node.js).
*   **Token Standard:** W3C DTCG (Design Tokens Community Group) specification.
*   **Validation Engine:** [Cobalte](https://cobalte.io/) (used for semantic token validation).
*   **Auditor:** Playwright (for Computed Style inspection).
*   **Protocol:** Model Context Protocol (MCP) to expose token data and audit tools.

## 2. Token Architecture
We transform proprietary Google Material 3 (M3) metadata into standard DTCG files.
*   **Raw Data:** Stored in `data/raw/` (Direct dump from Material.io).
*   **DTCG Source:** Stored in `data/tokens/`. Uses `$value`, `$type`, and `{alias}` syntax.
*   **Resolved Map:** Generated at runtime or build time. Flattens all aliases into final static values (Hex, Px) for a specific theme (Light/Dark) to allow mathematical comparison by the Judge.

## 3. Agent Rules of Engagement (The "Judge" Mindset)
When acting as an agent in this repo, you must adhere to these non-negotiable constraints:

### A. The "No Raw Values" Rule
*   Never suggest or generate UI code containing raw hex codes or hardcoded dimensions.
*   Every visual decision must be bound to a token name found in the `data/tokens/` directory.

### B. Validation-First Approach
*   Before generating code for a component, you must call the `get_component_spec` tool to understand the required tokens.
*   After generating code, you must trigger the `audit_implementation` tool to verify visual compliance.

### C. Error Handling
*   If the **Cobalte** parser returns a semantic error (e.g., broken alias), treat it as a blocking build failure.
*   If the **Oracle** (Playwright) detects a mismatch between a `$value` and a `computedStyle`, you must prioritize fixing the CSS variable binding over adding new features.

## 4. MCP Tools Definitions (Expected)
The following tools are part of the Oracle's interface:
*   `list_components()`: List all M3 components currently processed by the ETL.
*   `get_component_spec(name)`: Returns the DTCG JSON for a component.
*   `resolve_token(path, theme)`: Returns the final static value (e.g., `#6750A4`) for a specific context.
*   `audit_implementation(url, componentName)`: Runs the Playwright inspector against a rendered URL and returns a diff report.

## 5. Directory Mapping
*   `src/etl/`: Logic for crawling and transforming Google's state into DTCG.
*   `src/lib/`: The core Oracle library (Custom Playwright Matchers).
*   `src/mcp/`: The MCP server implementation exposing the tools.
*   `specs/`: The source schemas for validation.