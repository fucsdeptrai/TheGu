export const googleSignInStartedCookie = 'the-gu-google-started';
export const googleSignInCookiePath = '/auth/callback';

export function quizInviteCookie(userId: string) {
  return `the-gu-quiz-invite-${userId}`;
}
