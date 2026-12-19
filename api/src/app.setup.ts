import type { INestApplication } from '@nestjs/common';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';

// Shared by main.ts and the tests, so both run the same app.
export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('v1');
  app.useGlobalFilters(new HttpExceptionFilter());
}
