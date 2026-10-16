# Control Development Features

## Open the Local Library

Apply migrations, then start the development server:

```bash
npm run db:migrate
npm run dev
```

Open `http://127.0.0.1:3000`. Development on loopback bypasses the owner login. The bearer ingestion token and browser pairing token are still required by their respective endpoints. Production and requests to non-loopback hostnames require normal owner authentication.

## Test the Full Login Flow

Stop the development server, ensure the owner password is configured, then start with authentication required:

```bash
npm run auth:setup
LIBRARY_AUTH_REQUIRED=true npm run dev
```

Use an unsigned-in browser session to test login. The existing owner password is preserved by setup. Remove the environment override and restart to restore normal development bypass. Automated tests require authentication by default, with explicit local bypass tests covering both modes. `NODE_ENV=production` always requires authentication even if a bypass override is supplied.

## Adjust Global User Capabilities

Open Settings → Administration → Global features and user capabilities. Choose Environment default, Enabled or Disabled for each control, then Save global features. Effective values are displayed next to each setting. These are global capabilities for the current single-owner library, rather than separate admin/member accounts.

Read-only mode blocks content changes, uploads, bearer saves and worker claims while retaining browsing and administration. Separate controls govern capture/retries, uploads, library editing, colors and debug tools. Pause/cancel controls remain available. Disabling capture/colors leaves queued jobs intact; it does not cancel them. An operation already in progress may finish before the next worker policy check. Re-enabling a capability permits an unpaused worker to continue its existing eligible queue.

Feature changes are saved independently of appearance, owner name and AI policy. They do not enable a provider, start a new capture or clear source restrictions. Application endpoints reject disabled actions even if an older browser still shows a control. Debug tools control detailed capture traces and the local image-retry preview; activity reports remain available.

## Override Features for Testing

Environment overrides take priority over admin settings and lock the relevant control. For example:

```bash
LIBRARY_FEATURE_READ_ONLY=true npm run dev
LIBRARY_FEATURE_CAPTURE=false npm run capture:worker
LIBRARY_FEATURE_DEBUG_TOOLS=false npm run dev
```

The same flags can be supplied in the ignored `.env`. Local setup and `.env.example` include `LIBRARY_ENV=local` so the server and standalone workers share the same environment defaults. Add that value when upgrading an older local `.env`; an actual production `NODE_ENV` still overrides it. The example file lists supported names. Restart each affected process after environment changes; database overrides take effect on subsequent requests and worker ticks. Debug tools default off in production. See [environment precedence](../reference/reference-environment-and-commands.md#feature-environment-overrides).

## Review and Retry Capture Issues

Open Settings → Activity log, expand a run report, and choose Images, Videos or Unknown. Select all selects unresolved issues in that filter. Switching filters clears selection. The issue body scrolls inside the report card while its heading and controls remain static above it. Activity history has no additional enclosing scrollbar. Use Retry selected issues to create the retry job only when ready. Existing pacing, queue pauses, restrictions and retained files still apply.
