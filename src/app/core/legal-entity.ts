/**
 * Publisher details used in the Privacy Policy, Terms and FAQ (all languages).
 * Have the final text reviewed by a lawyer before publishing. `scripts/check-release-blockers.mjs` warns while
 * registeredAddress or courtsCity are empty.
 */
export const LEGAL = {
  product: 'PicSecure Svara',
  publisher: 'PicSecure',
  website: 'www.picsecure.in',
  email: 'hello.team@picsecure.in',
  grievanceOfficer: 'Ananth Reddy Chandragiri',
  grievanceEmail: 'hello.team@picsecure.in',
  /** Postal address shown under "Grievance Officer". Leave empty to show email only. */
  registeredAddress: '',
  /** City whose courts have jurisdiction, e.g. 'Hyderabad'. Empty = "competent courts in India". */
  courtsCity: '',
  effectiveDate: '2026-11-25',
  version: '2.3',
  minimumAge: 18,
  /** Days within which grievances are answered. */
  responseDays: 30
} as const;
