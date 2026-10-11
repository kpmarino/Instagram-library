# ADR-006: Local Color Workspace and Governed AI Boundary

**Project:** Instagram Library
**Owner:** Kevin
**Status:** In Review
**Last Updated:** 2026-10-11

## Context

Kevin requested product-color import, image-region matching, library workflow controls and a provider-agnostic AI service. No provider credentials, model, prices or budget are configured. Instagram video acquisition requires a separate review.

## Decision

Keep bounded color conversion, deterministic palette extraction and Lab ranking in source-independent domain modules. Store catalog rows, owner annotations, per-asset workflow and saved analysis in PostgreSQL; retain original swatch images in private S3-compatible storage. Preserve captured source fields and apply owner display overrides separately.

Use an authenticated server adapter contract for future hosted/local AI. Reserve worst-case monthly requests, tokens and cost under a database lock before dispatch; retain uncertain reservations after failures. The browser cannot enable a provider. Concrete HTTP drivers and provider-account quotas require further setup and verification.

Use soft Trash with restore, including capture-queue coordination, rather than physical file deletion. Keep preview validation on a copied database with source capture disabled. Do not modify video acquisition in this delivery.

## Consequences

Local color matching works without an AI account and supports manually bounded object regions. Results describe display-color similarity; photographs, lighting, finish and unprofiled CMYK prevent calibrated product identification. Selected-image batch analysis uses whole images and does not identify nails semantically.

Ledger and audit data need a future owner-selected retention policy. The installation remains single-owner; user/admin panels do not introduce a role system. See the [requirements](16_COLOR_WORKSPACE_REQUIREMENTS.md), [design](17_COLOR_WORKSPACE_DESIGN.md) and [architecture](../../docs/explanations/explanation-color-workspace-architecture.md).

## Review

Implemented by Codex from the direct feature request. Pending human review; no provider or video mechanism approval is implied.
