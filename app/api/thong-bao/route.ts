import { communityRequest } from '../../community-server';

function inbox(request: Request) {
  return communityRequest(request, '/notices', true);
}

export const GET = inbox;
export const PATCH = inbox;
