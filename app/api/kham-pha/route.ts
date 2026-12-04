import { tryOnWorker } from '../../thu-guoc/server';

export function GET() {
  return tryOnWorker(null, '/posts');
}
