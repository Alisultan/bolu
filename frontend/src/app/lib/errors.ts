import type { TranslationKey } from '../i18n/translations';

// Server messages that have a translation. Anything else is shown as sent.
const knownErrors: Record<string, TranslationKey> = {
  'Wrong email or password': 'wrongEmailOrPassword',
  'Password must be at least 6 characters': 'passwordTooShort',
  'Please enter a valid email': 'invalidEmail',
  'An account with this email already exists': 'accountExists',
  'Your name cannot be empty': 'userNameCannotBeEmpty',
  'Invalid invite code': 'invalidInviteCode',
  'Group name cannot be empty': 'groupNameCannotBeEmpty',
  'You already have a group with this name': 'groupWithThisNameExists',
  'Member name cannot be empty': 'memberNameCannotBeEmpty',
  'This member is already in the group': 'memberAlreadyExists',
  'No Bolu account uses this email yet. Add them by name and share the invite link.':
    'noAccountWithEmail',
  'Description cannot be empty': 'descriptionCannotBeEmpty',
  'Amount must be greater than 0': 'amountMustBeGreaterThanZero',
  'Percentages must add up to 100': 'percentagesMustAddTo100',
  'Exact split amounts must add up to the expense amount': 'exactSplitMustMatchAmount',
  'Choose at least one participant': 'chooseAtLeastOne',
  'Settlement amount cannot be greater than the outstanding balance': 'partialAmountTooHigh',
  'Your session has expired. Please sign in again': 'sessionExpired',
  'Current password is wrong': 'wrongCurrentPassword',
  'Unknown currency': 'unknownCurrency',
  'Comment cannot be empty': 'commentCannotBeEmpty',
  'The receipt photo is too large or not an image': 'photoTooLarge',
};

export const translateError = (
  message: string,
  t: (key: TranslationKey) => string
) => (knownErrors[message] ? t(knownErrors[message]) : message);
