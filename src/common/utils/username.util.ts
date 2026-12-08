/** Owner usernames: 3–30 characters, lowercase a-z, 0-9, dot and underscore, starting with a letter. */
export const USERNAME_PATTERN = /^[a-z][a-z0-9._]{2,29}$/;
export const USERNAME_RULES = '3–30 characters: lowercase letters, numbers, dot or underscore, starting with a letter';

export const isUsername = (value: string): boolean => USERNAME_PATTERN.test(value.trim().toLowerCase());
