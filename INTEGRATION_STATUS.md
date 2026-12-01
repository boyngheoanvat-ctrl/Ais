# ERI integration status

## OpenAI signup and Plus

ERI only opens OpenAI's official signup and pricing pages. There is no public third-party API in this project for creating ChatGPT consumer accounts or granting ChatGPT Plus entitlements.

## Nium card issuing

The card UI is a placeholder until the Nium issuing program is approved and the program-specific API contract is confirmed. Required onboarding items include production API credentials, approved country and use case, `cardProductId`, customer and wallet identifiers, funding setup, and the issuer's card-security/PGP configuration. The current `/api/cards` route intentionally does not fabricate card data or claim that a card was issued.

## Deployment

Render service: `eri-account-manager`
Branch: `deploy-free`
Auto-deploy: enabled on commit

After each push, verify the deployed commit in Render Deploys and check `/api/health` before announcing that deployment is live.
