import * as bcrypt from 'bcryptjs';

const BCRYPT_ROUNDS = 12;
// Compared against when the account does not exist, so response time doesn't reveal valid logins.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', BCRYPT_ROUNDS);

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

/** Always runs one bcrypt compare (dummy hash when there is no stored hash) to keep timing uniform. */
export async function verifyPassword(storedHash: string | null | undefined, plain: string): Promise<boolean> {
  const ok = await bcrypt.compare(plain, storedHash ?? DUMMY_HASH);

  return ok && !!storedHash;
}
