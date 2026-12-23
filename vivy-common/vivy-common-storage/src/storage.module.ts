import { type DynamicModule, Global, Module, type Provider } from '@nestjs/common'
import { STORAGE_OPTIONS } from './storage.constants.js'
import type { StorageAsyncOptions, StorageOptions } from './storage.interface.js'
import { StorageService } from './storage.service.js'

@Global()
@Module({})
export class StorageModule {
  static forRoot(options: StorageOptions): DynamicModule {
    return this.register({
      useFactory: () => options,
    })
  }

  static forRootAsync(options: StorageAsyncOptions): DynamicModule {
    return this.register(options)
  }

  private static register(options: StorageAsyncOptions): DynamicModule {
    const OptionsProvider: Provider = {
      provide: STORAGE_OPTIONS,
      useFactory: options.useFactory,
      inject: options.inject,
    }

    return {
      module: StorageModule,
      imports: options.imports,
      providers: [OptionsProvider, StorageService],
      exports: [StorageService],
    }
  }
}
