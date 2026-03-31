#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { HereyaAwsApigatewayStack } from '../lib/hereya-aws-apigateway-stack';

const app = new cdk.App();
new HereyaAwsApigatewayStack(app, process.env.STACK_NAME!, {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
});
