// Routes use query strings (not dynamic segments) so the app can be built as
// a static bundle for the iOS/Android apps (Capacitor) as well as the web.

export type GroupSection =
  | 'overview'
  | 'expenses'
  | 'settlements'
  | 'members'
  | 'analytics'
  | 'settings';

export const groupHref = (
  groupId: number | string,
  section: GroupSection = 'overview'
) => {
  const path = section === 'overview' ? '/group' : `/group/${section}`;
  return `${path}?id=${encodeURIComponent(String(groupId))}`;
};

export const joinHref = (inviteCode: string) =>
  `/join?code=${encodeURIComponent(inviteCode)}`;

// Public web address used for invite links. Inside the mobile app
// window.location.origin is capacitor://localhost, which nobody else can open,
// so the app build must set NEXT_PUBLIC_SITE_URL.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '');

export const inviteLink = (inviteCode: string) =>
  `${siteUrl || window.location.origin}${joinHref(inviteCode)}`;
