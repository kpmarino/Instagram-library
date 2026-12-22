# UI Component Standards

## Selection Order

1. Inspect the rendered workflow and the project's installed shadcn/ui Base UI Nova components.
2. Use documented component compositions, variants, sizes and semantic tokens.
3. Search official examples/blocks and relevant registries in the [shadcn directory](https://ui.shadcn.com/docs/directory).
4. Create a custom component only when composition and styling cannot meet the requirement. Record the missing capability and keep shared behavior in one place.

Feature components may compose existing primitives and domain behavior. Do not duplicate primitives, copy the same feature markup across scopes, or introduce speculative generic abstractions. The metadata property editor is shared by global, type and collection settings.

## Tables and Forms

Use [Table](https://ui.shadcn.com/docs/components/base/table) for comparable records: column headings, row headings where applicable, consistent alignment and labelled actions. Use the [Data Table recipe](https://ui.shadcn.com/docs/components/base/data-table) when sorting, filtering, selection or pagination warrants its additional machinery.

Use [Field](https://ui.shadcn.com/docs/components/base/field), FieldGroup and FieldLabel for controls. Keep valid HTML when editing table records: forms belong inside cells, while related controls and submit buttons can use native form IDs across cells. Preserve input names, scope, owner data, validation and impact confirmation.

Support keyboard focus, accessible action names, disabled states, empty states and narrow layouts. Contain horizontal table scrolling within a labelled, focusable region. Sticky actions must use the existing surface token and remain usable during scrolling. Verify actual focus and form submission in the browser.

## Tokens and Reuse

Use semantic background, card, foreground, muted, border and ring colors from the installed theme; keep Geist typography. Prefer component variants over one-off overrides. Apply layout classes at composition boundaries. Reuse domain-specific selectors and shared feature components across pages.

## Research and Alternatives

[IBM Carbon](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) provides established guidance for table anatomy, headers, row actions and toolbars. [Astryx](https://github.com/meta/astryx) provides a cohesive alternative with components, themes and page patterns; its [official site](https://astryx.atmeta.com/) identifies it as beta as of December 22, 2026. Evaluate alternatives for accessibility, composition, theme compatibility, maintenance and migration cost. A directory listing or popularity count does not establish quality.

The project remains on shadcn/ui. Registry research is a way to reuse suitable implementations, not authorization to migrate frameworks or mix visual systems.

## Tooling

The shadcn CLI is a development dependency. Use registry search and component documentation before writing UI. The [official MCP server](https://ui.shadcn.com/docs/mcp) offers registry discovery and installation, but installing the CLI does not configure an MCP client. Verify exposed tools and local configuration before claiming the server is connected.
