import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';

export class HereyaAwsApigatewayStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const domainNameValue = process.env.domainName;
    if (!domainNameValue) {
      throw new Error('domainName environment variable is required (e.g., "hereya.app")');
    }

    const hostedZoneIdValue = process.env.hostedZoneId;

    // Look up Route53 hosted zone
    const hostedZone = hostedZoneIdValue
      ? route53.HostedZone.fromHostedZoneAttributes(this, 'HostedZone', {
          hostedZoneId: hostedZoneIdValue,
          zoneName: domainNameValue,
        })
      : route53.HostedZone.fromLookup(this, 'HostedZone', {
          domainName: domainNameValue,
        });

    // Wildcard ACM certificate
    const certificate = new acm.Certificate(this, 'WildcardCertificate', {
      domainName: `*.${domainNameValue}`,
      validation: acm.CertificateValidation.fromDns(hostedZone),
    });

    // HTTP API (API Gateway v2)
    const httpApi = new apigwv2.HttpApi(this, 'HttpApi', {
      apiName: `${this.stackName}-shared-api`,
    });

    // Custom domain for wildcard
    const customDomain = new apigwv2.DomainName(this, 'WildcardDomain', {
      domainName: `*.${domainNameValue}`,
      certificate,
    });

    // Map the HTTP API to the wildcard domain
    new apigwv2.ApiMapping(this, 'ApiMapping', {
      api: httpApi,
      domainName: customDomain,
    });

    // Wildcard A record pointing to API Gateway
    new route53.ARecord(this, 'WildcardAliasRecord', {
      zone: hostedZone,
      recordName: `*.${domainNameValue}`,
      target: route53.RecordTarget.fromAlias(
        new targets.ApiGatewayv2DomainProperties(
          customDomain.regionalDomainName,
          customDomain.regionalHostedZoneId
        )
      ),
    });

    // Outputs
    new cdk.CfnOutput(this, 'apiId', {
      value: httpApi.httpApiId,
      description: 'The HTTP API ID',
    });

    new cdk.CfnOutput(this, 'apiEndpoint', {
      value: httpApi.apiEndpoint,
      description: 'The HTTP API endpoint URL',
    });

    new cdk.CfnOutput(this, 'hostedZoneId', {
      value: hostedZone.hostedZoneId,
      description: 'The Route53 hosted zone ID',
    });

    new cdk.CfnOutput(this, 'domainName', {
      value: domainNameValue,
      description: 'The base domain name',
    });

    new cdk.CfnOutput(this, 'wildcardCertificateArn', {
      value: certificate.certificateArn,
      description: 'The wildcard ACM certificate ARN',
    });

    new cdk.CfnOutput(this, 'apiGatewayDomainName', {
      value: customDomain.regionalDomainName,
      description: 'The API Gateway regional domain name',
    });

    new cdk.CfnOutput(this, 'awsRegion', {
      value: this.region,
      description: 'The AWS region',
    });
  }
}
