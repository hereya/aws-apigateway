# hereya-aws-apigateway

Provisions a shared HTTP API Gateway (v2) with a **wildcard custom domain** (`*.yourdomain.com`). Designed as shared infrastructure for a multi-tenant app platform where each app gets its own subdomain (e.g., `julie-recipes.hereya.app`).

This stack is deployed **once**. The per-app provisioning stack uses the `apiId` output to add routes and the domain configuration to map subdomains to individual Lambda functions.

## Architecture

```
                    *.hereya.app (wildcard DNS)
                           |
                           v
              ┌────────────────────────┐
              │   API Gateway HTTP API  │
              │   (shared, deploy once) │
              │                         │
              │  julie-recipes          │
              │   .hereya.app ─────────┼──> Lambda A
              │                         │
              │  acme-dashboard         │
              │   .hereya.app ─────────┼──> Lambda B
              │                         │
              │  ...                   ─┼──> Lambda N
              └────────────────────────┘
                           |
              ┌────────────────────────┐
              │   ACM Wildcard Cert    │
              │   *.hereya.app         │
              └────────────────────────┘
                           |
              ┌────────────────────────┐
              │   Route53 Hosted Zone  │
              │   *.hereya.app -> APIGW│
              └────────────────────────┘
```

## AWS Resources Created

- **HTTP API** (API Gateway v2) -- A shared HTTP API that all app routes are added to
- **ACM Certificate** -- Wildcard certificate for `*.{domainName}`, validated via DNS (Route53)
- **Custom Domain Name** -- API Gateway v2 custom domain for `*.{domainName}`
- **API Mapping** -- Connects the HTTP API to the wildcard custom domain
- **Route53 A Record** -- Wildcard alias record (`*.{domainName}`) pointing to the API Gateway regional domain

## Prerequisites

- A **Route53 hosted zone** for your domain must already exist in the same AWS account
- The domain's NS records must be properly delegated to Route53

## Inputs

Configuration is provided via environment variables:

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `domainName` | **Yes** | _(none)_ | The base domain name (e.g., `hereya.app`). A wildcard certificate and DNS record will be created for `*.{domainName}`. |
| `hostedZoneId` | No | _(auto-lookup)_ | The Route53 hosted zone ID. If omitted, the zone is looked up automatically by `domainName`. Provide this to avoid lookup if you know the ID, or if the automatic lookup is ambiguous (e.g., multiple zones for the same domain). |

## Outputs

| Output | Description | Example Value |
|--------|-------------|---------------|
| `apiId` | The HTTP API ID. The per-app stack uses this to add routes via `HttpApi.fromHttpApiAttributes()`. | `abc123def4` |
| `apiEndpoint` | The default HTTP API endpoint URL (without custom domain). Useful for testing. | `https://abc123def4.execute-api.us-east-1.amazonaws.com` |
| `hostedZoneId` | The Route53 hosted zone ID. The per-app stack can use this to create additional DNS records if needed. | `Z1234567890ABC` |
| `domainName` | The base domain name (echo of input). Convenience output for downstream stacks. | `hereya.app` |
| `wildcardCertificateArn` | The ARN of the wildcard ACM certificate. Can be reused by other stacks that need TLS for the same domain. | `arn:aws:acm:us-east-1:123456789:certificate/abc-def-123` |
| `apiGatewayDomainName` | The API Gateway regional domain name. This is the target that Route53 alias records point to. The per-app stack may reference this if creating per-subdomain DNS records. | `d-abc123.execute-api.us-east-1.amazonaws.com` |
| `awsRegion` | The AWS region where the API Gateway was created. | `us-east-1` |

## Usage with Hereya

```bash
hereya add hereya/aws-apigateway -p domainName=hereya.app
```

With explicit hosted zone:

```bash
hereya add hereya/aws-apigateway -p domainName=hereya.app -p hostedZoneId=Z1234567890ABC
```

## How the Per-App Stack Uses This

The app provisioning stack imports the API and adds a route for the app's subdomain:

```typescript
// Import the shared API
const api = apigwv2.HttpApi.fromHttpApiAttributes(this, 'SharedApi', {
  httpApiId: apiId, // from Stack 3 output
});

// Add a route for the app's Lambda
api.addRoutes({
  path: '/{proxy+}',
  methods: [apigwv2.HttpMethod.ANY],
  integration: new HttpLambdaIntegration('AppIntegration', appLambda),
});

// Create subdomain mapping
const subdomain = `${orgName}-${appName}.${domainName}`;
// ... create API mapping and optional DNS record for the subdomain
```

## DNS Propagation

After deployment:
1. The ACM certificate is validated via DNS (Route53 record created automatically by CDK)
2. Certificate validation typically takes 5-30 minutes on first deployment
3. The wildcard A record is created immediately, but DNS propagation may take a few minutes
4. Once propagated, any `*.{domainName}` request will route to the shared API Gateway

## Development

```bash
npm install
npm run build    # Compile TypeScript
npm run watch    # Watch mode
npx cdk synth    # Synthesize CloudFormation template
npx cdk deploy   # Deploy stack
```

## Notes

- The wildcard domain (`*.hereya.app`) is configured once on this stack. Individual app subdomains are handled by the per-app provisioning stack (Stack 4) which adds routes and mappings.
- The HTTP API is created with no routes initially. Routes are added by the per-app stack.
- The ACM certificate is region-bound. It must be in the same region as the API Gateway.
