import { Driver, IamAuthService, getCredentialsFromEnv } from 'ydb-sdk';
import * as fs from 'fs';

let driver: Driver | null = null;

export async function getDriver(): Promise<Driver> {
  if (driver) return driver;

  const endpoint = process.env.YDB_ENDPOINT || 'grpcs://ydb.serverless.yandexcloud.net:2135';
  const database = process.env.YDB_DATABASE || '';
  const saKeyFile = process.env.SA_KEY_FILE;
  const saKeyB64 = process.env.SA_KEY_B64;

  let authService;

  type SaKey = { service_account_id: string; id: string; private_key: string };

  if (saKeyB64) {
    const saKey = JSON.parse(Buffer.from(saKeyB64, 'base64').toString('utf-8')) as SaKey;
    authService = new IamAuthService({
      iamEndpoint: 'iam.api.cloud.yandex.net:443',
      serviceAccountId: saKey.service_account_id,
      accessKeyId: saKey.id,
      privateKey: Buffer.from(saKey.private_key),
    });
  } else if (saKeyFile && fs.existsSync(saKeyFile)) {
    const saKey = JSON.parse(fs.readFileSync(saKeyFile, 'utf-8')) as SaKey;
    authService = new IamAuthService({
      iamEndpoint: 'iam.api.cloud.yandex.net:443',
      serviceAccountId: saKey.service_account_id,
      accessKeyId: saKey.id,
      privateKey: Buffer.from(saKey.private_key),
    });
  } else {
    authService = getCredentialsFromEnv();
  }

  driver = new Driver({ endpoint, database, authService });

  const ready = await driver.ready(10000);
  if (!ready) {
    throw new Error('YDB driver failed to become ready');
  }

  return driver;
}

export async function closeDriver(): Promise<void> {
  if (driver) {
    await driver.destroy();
    driver = null;
  }
}
