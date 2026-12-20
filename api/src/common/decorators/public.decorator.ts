import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

// Every route needs a login unless it carries this. Only /health and the cron tick are public.
export const Public = () => SetMetadata(IS_PUBLIC, true);
