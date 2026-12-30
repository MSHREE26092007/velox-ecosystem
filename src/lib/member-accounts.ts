/** What the owner console shows about sign-in accounts. Kept free of server code so it can be tested alone. */

export interface AccountRow {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
  created_at: string;
  last_sign_in_at?: string | null;
}

export interface AccountWithoutCard {
  id: string;
  name: string | null;
  email: string | null;
  joined: string;
}

export interface AccountSummary {
  /** By account id. Null means the account exists but nobody has signed in to it yet. */
  lastSignIn: Map<string, string | null>;
  /** People who made an account but never sent their card details, newest first. */
  withoutCard: AccountWithoutCard[];
}

function nameOf(user: AccountRow): string | null {
  for (const key of ['full_name', 'name']) {
    const value = user.user_metadata?.[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

export function summarizeAccounts({ users, memberIds, adminIds }: { users: AccountRow[]; memberIds: string[]; adminIds: string[] }): AccountSummary {
  const known = new Set([...memberIds, ...adminIds]);
  return {
    lastSignIn: new Map(users.map((user) => [user.id, user.last_sign_in_at ?? null])),
    withoutCard: users
      .filter((user) => !known.has(user.id))
      .map((user) => ({ id: user.id, name: nameOf(user), email: user.email ?? null, joined: user.created_at }))
      .sort((a, b) => b.joined.localeCompare(a.joined)),
  };
}
