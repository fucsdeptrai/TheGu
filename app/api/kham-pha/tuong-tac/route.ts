import { communityRequest } from '../../../community-server';

export function GET(request: Request) {
  return communityRequest(request, '/social');
}
