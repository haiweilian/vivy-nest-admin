# 文件上传

文件存储服务。可在(系统工具 -> 文件上传)中管理文件。

## 配置

### 本地上传

在配置文件中配置上传信息。

```yaml
# vivy-modules/vivy-system/src/config/config.yaml
storage:
  disk:
    path: ${{ CWD }}/uploads
    prefix: /uploads
    domain: http://localhost:${{ app.port }}
```

把上传的文件作为静态文件响应。

```ts
// vivy-modules/vivy-system/src/main.ts
async function bootstrap() {
  // ...
  const { path, prefix } = config.get<DiskStorageOptions>('storage.disk')
  app.useStaticAssets(path, { prefix })
  // ...
}
```

### S3 兼容存储

阿里云 OSS 和火山引擎 TOS 共用 `S3StorageAdapter`。在 `storage.s3` 里填写存储桶所在地域的 S3 兼容端点，`domain` 用于生成返回给前端的文件地址。以下以阿里云 OSS 北京地域为例。

```yaml
# vivy-modules/vivy-system/src/config/config.yaml
storage:
  s3:
    endpoint: https://s3.oss-cn-beijing.aliyuncs.com
    region: cn-beijing
    bucket: vivy-nest-admin
    credentials:
      accessKeyId: ${{ ACCESS_KEY_ID }}
      secretAccessKey: ${{ ACCESS_KEY_SECRET }}
    forcePathStyle: false
    domain: https://vivy-nest-admin.oss-cn-beijing.aliyuncs.com
```

使用火山引擎 TOS 北京地域时，`endpoint` 填 `https://tos-s3-cn-beijing.volces.com`，`region` 填 `cn-beijing`，`forcePathStyle` 保持为 `false`。同时填入 TOS 的存储桶、访问凭证和对外访问对象的地址。

- [阿里云 OSS 的 S3 兼容配置](https://help.aliyun.com/zh/oss/developer-reference/use-aws-sdks-to-access-oss)
- [火山引擎 TOS 的 S3 兼容配置](https://docs.volcengine.com/docs/torch-object-storage/accessing-tos-using-awss-3-sdk?lang=zh)

系统在 `AppModule` 中注册全局存储模块，默认使用本地磁盘。使用 S3 兼容存储时，在应用入口替换存储适配器。HTTP 上传和后台代码会使用同一个存储实现。

```ts
// vivy-modules/vivy-system/src/app.module.ts
import { ConfigService } from '@vivy/config'
import { S3StorageAdapter, StorageModule, type S3StorageOptions } from '@vivy/storage'

// AppModule 的 imports 中
StorageModule.forRootAsync({
  useFactory(config: ConfigService) {
    return {
      adapter: new S3StorageAdapter(config.get<S3StorageOptions>('storage.s3')),
    }
  },
  inject: [ConfigService],
})
```

## 相关源码

- https://github.com/haiweilian/vivy-nest-admin/tree/main/vivy-modules/vivy-system/src/modules/file
- https://github.com/haiweilian/vivy-nest-admin/tree/main/vivy-common/vivy-common-storage
