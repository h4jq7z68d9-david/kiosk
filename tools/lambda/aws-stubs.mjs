// In-memory stand-ins for every @aws-sdk export index.mjs imports. hooks.mjs points all
// '@aws-sdk/*' specifiers here, so the Lambda loads without the SDK installed and without
// credentials. Every send() is appended to `log` so a test can assert what was touched.
//
// DynamoDB: tables are Maps keyed by `id`. Get/Put/Delete/Scan work on the store; Put honours
// ConditionExpression 'attribute_not_exists(id)'; Scan honours
// the one FilterExpression the Lambda uses ('id = :id'); Query returns nothing; Update is
// recorded but not applied (tests assert on the recorded command, not on state).

class Command { constructor(input) { this.input = input; this.name = new.target.name; } }
export class SendEmailCommand extends Command {}
export class PutItemCommand   extends Command {}
export class GetCommand       extends Command {}
export class PutCommand       extends Command {}
export class DeleteCommand    extends Command {}
export class ScanCommand      extends Command {}
export class QueryCommand     extends Command {}
export class UpdateCommand    extends Command {}
export class PutObjectCommand extends Command {}
export class GetObjectCommand extends Command {}
export class GetSecretValueCommand extends Command {}

export const log = [];                 // every send(): { client, name, input }
export const tables = new Map();       // TableName -> Map(id -> item)
export const table = (t) => { if (!tables.has(t)) tables.set(t, new Map()); return tables.get(t); };
export const secretValues = { 'dna/etsy': { keystring: 'etsy-key-test', shared_secret: 'etsy-secret-test' } };
export function reset() { log.length = 0; tables.clear(); }

class FakeClient {
  constructor(kind) { this.kind = kind; }
  async send(cmd) {
    log.push({ client: this.kind, name: cmd.name, input: cmd.input });
    if (this.kind === 'secrets') return { SecretString: JSON.stringify(secretValues[cmd.input?.SecretId] || {}) };
    if (this.kind !== 'dynamo') return {};
    const { TableName, Key, Item, FilterExpression, ExpressionAttributeValues } = cmd.input || {};
    const t = table(TableName);
    switch (cmd.name) {
      case 'GetCommand':    return { Item: t.get(Key?.id) };
      case 'PutCommand':
        if (cmd.input.ConditionExpression === 'attribute_not_exists(id)' && t.has(Item.id)) {
          const e = new Error('conditional check failed'); e.name = 'ConditionalCheckFailedException'; throw e;
        }
        if (cmd.input.ConditionExpression === 'attribute_not_exists(id) OR startedAt < :cut' && t.has(Item.id)
          && !(t.get(Item.id).startedAt < cmd.input.ExpressionAttributeValues[':cut'])) {
          const e = new Error('conditional check failed'); e.name = 'ConditionalCheckFailedException'; throw e;
        }
        t.set(Item.id, Item); return {};
      case 'DeleteCommand': t.delete(Key?.id); return {};
      case 'ScanCommand': {
        let items = [...t.values()];
        if (FilterExpression === 'id = :id') items = items.filter((i) => i.id === ExpressionAttributeValues[':id']);
        return { Items: items };
      }
      case 'QueryCommand':  return { Items: [] };
      case 'UpdateCommand': return { Attributes: {} };
      default:              return {};
    }
  }
}

export class SESClient      extends FakeClient { constructor() { super('ses'); } }
export class S3Client       extends FakeClient { constructor() { super('s3'); } }
export class SecretsManagerClient extends FakeClient { constructor() { super('secrets'); } }
export class DynamoDBClient extends FakeClient { constructor() { super('dynamoRaw'); } }
export class DynamoDBDocumentClient extends FakeClient {
  constructor() { super('dynamo'); }
  static from() { return new DynamoDBDocumentClient(); }
}
export async function getSignedUrl() { return 'https://example.invalid/signed'; }
