export type AccountStatus = "active" | "suspended";

export type AppRole = {
  id: string;
  name: string;
};

export type AppUser = {
  id: string;
  authUserId: string;
  fullName: string;
  email: string;
  phone: string | null;
  profilePhoto: string | null;
  accountStatus: AccountStatus;
  lastLoginAt: string | null;
  roles: AppRole[];
  permissions: string[];
};
