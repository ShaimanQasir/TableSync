import { Global, Module } from '@nestjs/common';
import { APP_CONFIG } from '../../config/app-config';
import { createImageStore, IMAGE_STORE } from './image-store';
import { ImageService } from './image.service';

/** One picture store for the whole app, so an outage pauses uploads everywhere at once. */
@Global()
@Module({
  providers: [{ provide: IMAGE_STORE, useFactory: createImageStore, inject: [APP_CONFIG] }, ImageService],
  exports: [ImageService],
})
export class MediaModule {}
