import type {
  AiSettings,
  AttendanceSettings,
  ChurchInformation,
  FoundationSchoolSettings,
  NotificationSettings,
  SettingKey,
} from "./settings-types";

export const SETTING_KEYS = {
  churchInformation: "church_information",
  attendanceSettings: "attendance_settings",
  foundationSchoolSettings: "foundation_school_settings",
  notificationSettings: "notification_settings",
  aiSettings: "ai_settings",
} as const satisfies Record<string, SettingKey>;

export const SETTING_DESCRIPTIONS: Record<SettingKey, string> = {
  church_information:
    "Church profile and contact details displayed in administrative settings.",
  attendance_settings:
    "Defaults used when creating new service sessions and attendance registers.",
  foundation_school_settings:
    "Defaults used when creating new Foundation School classes and enrolments.",
  notification_settings:
    "Controls which in-app notifications are generated automatically.",
  ai_settings:
    "Controls optional AI synthesis and recommendation display in the AI Assistant.",
};

export const DEFAULT_CHURCH_INFORMATION: ChurchInformation = {
  churchName: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  country: "",
  phone: "",
  email: "",
  website: "",
};

export const DEFAULT_ATTENDANCE_SETTINGS: AttendanceSettings = {
  defaultServiceTypeId: "",
  defaultStartTime: "",
  defaultEndTime: "",
  defaultVenue: "",
};

export const DEFAULT_FOUNDATION_SCHOOL_SETTINGS: FoundationSchoolSettings = {
  defaultClassLevel: "Standard",
  defaultStudentStatus: "enrolled",
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  taskAssignmentEnabled: true,
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  synthesisEnabled: true,
  recommendationsEnabled: true,
};

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function parseChurchInformation(value: unknown): ChurchInformation {
  const row = isRecord(value) ? value : {};
  return {
    churchName: text(row.churchName),
    addressLine1: text(row.addressLine1),
    addressLine2: text(row.addressLine2),
    city: text(row.city),
    state: text(row.state),
    country: text(row.country),
    phone: text(row.phone),
    email: text(row.email),
    website: text(row.website),
  };
}

export function parseAttendanceSettings(value: unknown): AttendanceSettings {
  const row = isRecord(value) ? value : {};
  const serviceTypeId = text(row.defaultServiceTypeId);
  const startTime = text(row.defaultStartTime);
  const endTime = text(row.defaultEndTime);
  return {
    defaultServiceTypeId: UUID_PATTERN.test(serviceTypeId) ? serviceTypeId : "",
    defaultStartTime: TIME_PATTERN.test(startTime) ? startTime : "",
    defaultEndTime: TIME_PATTERN.test(endTime) ? endTime : "",
    defaultVenue: text(row.defaultVenue),
  };
}

export function parseFoundationSchoolSettings(
  value: unknown,
): FoundationSchoolSettings {
  const row = isRecord(value) ? value : {};
  const level = text(row.defaultClassLevel).trim();
  return {
    defaultClassLevel: level === "" ? "Standard" : level,
    defaultStudentStatus:
      row.defaultStudentStatus === "active" ? "active" : "enrolled",
  };
}

export function parseNotificationSettings(value: unknown): NotificationSettings {
  const row = isRecord(value) ? value : {};
  return {
    taskAssignmentEnabled: bool(row.taskAssignmentEnabled, true),
  };
}

export function parseAiSettings(value: unknown): AiSettings {
  const row = isRecord(value) ? value : {};
  return {
    synthesisEnabled: bool(row.synthesisEnabled, true),
    recommendationsEnabled: bool(row.recommendationsEnabled, true),
  };
}

const SETTING_KEY_VALUES = new Set<string>(Object.values(SETTING_KEYS));

export function isSettingKey(value: string): value is SettingKey {
  return SETTING_KEY_VALUES.has(value);
}

export function isSystemServiceType(systemKey: string | null): boolean {
  return typeof systemKey === "string" && systemKey.trim() !== "";
}
