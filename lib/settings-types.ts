export type SettingKey =
  | "church_information"
  | "attendance_settings"
  | "foundation_school_settings"
  | "notification_settings"
  | "ai_settings";

export type ChurchInformation = {
  churchName: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  country: string;
  phone: string;
  email: string;
  website: string;
};

export type AttendanceSettings = {
  defaultServiceTypeId: string;
  defaultStartTime: string;
  defaultEndTime: string;
  defaultVenue: string;
};

export type FoundationSchoolSettings = {
  defaultClassLevel: string;
  defaultStudentStatus: "enrolled" | "active";
};

export type NotificationSettings = {
  taskAssignmentEnabled: boolean;
};

export type AiSettings = {
  synthesisEnabled: boolean;
  recommendationsEnabled: boolean;
};

export type ServiceTypeSettingRow = {
  id: string;
  name: string;
  systemKey: string | null;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SettingUpdatedAt = Partial<Record<SettingKey, string | null>>;
