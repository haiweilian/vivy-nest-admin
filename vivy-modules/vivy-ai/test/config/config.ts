import { fileURLToPath } from 'node:url'
import { ConfigLoader } from '@vivy-common/config'

const file = fileURLToPath(new URL('./config.local.yaml', import.meta.url))
export const testConfig: { postgresUrl?: string; redisUrl?: string; qdrantUrl?: string } = new ConfigLoader({
  env: 'test',
}).loadFile(file)

if (testConfig.postgresUrl && new URL(testConfig.postgresUrl).pathname !== '/vivy_ai_test') {
  throw new Error('postgresUrl must point to the vivy_ai_test database')
}

if (testConfig.redisUrl && new URL(testConfig.redisUrl).pathname !== '/15') {
  throw new Error('redisUrl must point to Redis database 15')
}
