import { communityRequest } from '../../community-server';

function inbox(request: Request) {
  return communityRequest(request, { kind: 'notices' });
}

export const GET = inbox;
export const PATCH = inbox;
