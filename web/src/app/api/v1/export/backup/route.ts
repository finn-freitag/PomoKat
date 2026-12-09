import { exportResponse } from '@/lib/data/export';

export function GET(req: Request) {
  return exportResponse('backup', req);
}
