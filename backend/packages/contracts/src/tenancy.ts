import { z } from 'zod';
import { atLeastOneField, hasUniqueKeys, localeCode, shortText } from './common';
import { emailField } from './auth';
import { MEMBER_ROLES } from './enums';

const timezone = z.string().max(64).refine(
  (tz) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: 'must be a valid IANA time zone' },
);

const branchShape = {
  name: shortText,
  timezone,
  taxRateBp: z.int().min(0).max(10000),
  serviceChargeBp: z.int().min(0).max(10000),
  autoApproveOrders: z.boolean(),
  selfOpenSessions: z.boolean(),
  gamesEnabled: z.boolean(),
  wifiSsid: z.string().trim().min(1).max(64).nullable(),
  wifiPassword: z.string().min(1).max(64).nullable(),
};

/** Wi-Fi name and password are either both present or both absent (null clears). */
const wifiPair = (b: { wifiSsid?: string | null; wifiPassword?: string | null }) =>
  (b.wifiSsid === undefined) === (b.wifiPassword === undefined) &&
  (b.wifiSsid === undefined || (b.wifiSsid === null) === (b.wifiPassword === null));
const wifiMessage = { message: 'wifiSsid and wifiPassword must be set or cleared together' };

export const createBranchBody = z
  .strictObject({
    name: branchShape.name,
    timezone: timezone.default('Asia/Karachi'),
    taxRateBp: branchShape.taxRateBp.default(0),
    serviceChargeBp: branchShape.serviceChargeBp.default(0),
    autoApproveOrders: branchShape.autoApproveOrders.default(false),
    selfOpenSessions: branchShape.selfOpenSessions.default(true),
    gamesEnabled: branchShape.gamesEnabled.default(true),
    wifiSsid: branchShape.wifiSsid.optional(),
    wifiPassword: branchShape.wifiPassword.optional(),
  })
  .refine(wifiPair, wifiMessage);

export const updateBranchBody = z
  .strictObject(branchShape)
  .partial()
  .refine(atLeastOneField, { message: 'at least one field is required' })
  .refine(wifiPair, wifiMessage);

export const updateRestaurantBody = z.strictObject({ name: shortText });

export const setLocalesBody = z
  .strictObject({
    localeCodes: z.array(localeCode).min(1).max(5).refine((items) => hasUniqueKeys(items, (c) => c), { message: 'locales must be unique' }),
    defaultLocaleCode: localeCode,
  })
  .refine((b) => b.localeCodes.includes(b.defaultLocaleCode), {
    message: 'defaultLocaleCode must be one of localeCodes',
    path: ['defaultLocaleCode'],
  });

export const addMemberBody = z.strictObject({
  email: emailField,
  fullName: shortText,
  password: z.string().min(10).max(128),
  role: z.enum(MEMBER_ROLES),
});

export const updateMemberBody = z.strictObject({ role: z.enum(MEMBER_ROLES) });
