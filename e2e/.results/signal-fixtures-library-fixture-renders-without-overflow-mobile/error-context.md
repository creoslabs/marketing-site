# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: signal-fixtures.spec.ts >> library fixture renders without overflow
- Location: e2e/signal-fixtures.spec.ts:18:3

# Error details

```
Error: Channel closed
```

```
Error: page.goto: Target page, context or browser has been closed
Call log:
  - navigating to "http://localhost:3000/qa/library", waiting until "networkidle"

```

```
Error: browserContext.close: Target page, context or browser has been closed
```