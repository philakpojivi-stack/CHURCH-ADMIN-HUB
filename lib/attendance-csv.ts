import type {
  AttendanceOverview,
  AttendancePersonOption,
  AttendanceSessionSummary,
} from "@/lib/attendance-types";

export const ATTENDANCE_IMPORT_HEADERS = [
  "first_name",
  "last_name",
  "phone",
  "email",
] as const;

export function buildAttendanceImportTemplate(): string {
  return `${ATTENDANCE_IMPORT_HEADERS.join(",")}\r\n`;
}

export function csvEscape(value: string | number | null | undefined): string {
  const raw = value == null ? "" : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function buildRegisterCsv(input: {
  serviceDate: string;
  serviceTypeName: string;
  serviceTitle: string;
  sessionStatus: string;
  records: {
    personName: string;
    personPhone: string | null;
    attendanceStatus: string;
    entryMethod: string;
    notes: string | null;
    createdAt: string;
  }[];
}): string {
  const header = [
    "Service Date",
    "Service Type",
    "Service Title",
    "Session Status",
    "Person",
    "Phone",
    "Attendance Status",
    "Entry Method",
    "Recorded At",
    "Notes",
  ];
  const rows = input.records.map((record) =>
    [
      input.serviceDate,
      input.serviceTypeName,
      input.serviceTitle,
      input.sessionStatus,
      record.personName,
      record.personPhone ?? "",
      record.attendanceStatus,
      record.entryMethod,
      record.createdAt,
      record.notes ?? "",
    ]
      .map(csvEscape)
      .join(","),
  );
  return [header.map(csvEscape).join(","), ...rows].join("\r\n");
}

export function buildReportCsv(input: {
  dateFrom: string | null;
  dateTo: string | null;
  serviceTypeName: string | null;
  generatedAt: string;
  summary: AttendanceOverview;
  sessions: AttendanceSessionSummary[];
}): string {
  const meta: [string, string | number][] = [
    ["Report", "Attendance report (verified complete registers only)"],
    ["Date from", input.dateFrom ?? "All dates"],
    ["Date to", input.dateTo ?? "All dates"],
    ["Service type", input.serviceTypeName ?? "All service types"],
    ["Generated at (UTC)", input.generatedAt],
    ["Verified sessions", input.summary.verifiedSessions],
    ["Attendance entries (present instances)", input.summary.verifiedEntries],
    ["Unique attendees", input.summary.uniqueAttendees],
    ["First-time attendees", input.summary.firstTimeAttendees],
    ["Returning attendees", input.summary.returningAttendees],
    ["Pending registers excluded", input.summary.pendingSessions],
  ];
  const metaRows = meta.map(([label, value]) => [label, value].map(csvEscape).join(","));
  const header = [
    "Session Date",
    "Service Type",
    "Session Title",
    "Register Status",
    "Present",
    "Absent",
    "Excused",
    "Total Entries",
    "Verified At (UTC)",
  ];
  const sessionRows = input.sessions.map((session) =>
    [
      session.serviceDate,
      session.serviceTypeName,
      session.serviceTitle,
      session.status,
      session.presentCount,
      session.absentCount,
      session.excusedCount,
      session.totalCount,
      session.verifiedAt ?? "",
    ]
      .map(csvEscape)
      .join(","),
  );
  return [
    ...metaRows,
    "",
    header.map(csvEscape).join(","),
    ...sessionRows,
  ].join("\r\n");
}

// ---------------------------------------------------------------------------
// CSV parsing
// ---------------------------------------------------------------------------

export type ParsedAttendanceRow = {
  lineNumber: number;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
};

export type AttendanceCsvDiagnostic = {
  lineNumber: number;
  message: string;
};

export type ParseAttendanceCsvResult = {
  headerError: string | null;
  rows: ParsedAttendanceRow[];
  errors: AttendanceCsvDiagnostic[];
};

type CsvRecord = { lineNumber: number; fields: string[] };

function parseCsvRecords(text: string): CsvRecord[] {
  const source = text.replace(/^\uFEFF/, "");
  const records: CsvRecord[] = [];
  let fields: string[] = [];
  let field = "";
  let inQuotes = false;
  let line = 1;
  let recordStartLine = 1;
  let fieldStarted = false;
  let recordHasContent = false;

  const pushField = () => {
    fields.push(field);
    field = "";
    fieldStarted = false;
  };
  const pushRecord = () => {
    pushField();
    const hasAnyValue = fields.some((value) => value.trim() !== "");
    if (hasAnyValue || recordHasContent) {
      if (hasAnyValue) {
        records.push({ lineNumber: recordStartLine, fields });
      }
    }
    fields = [];
    recordHasContent = false;
  };

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];

    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (char === "\n") line += 1;
        field += char;
      }
      continue;
    }

    if (char === '"' && !fieldStarted && field.trim() === "") {
      inQuotes = true;
      fieldStarted = true;
      recordHasContent = true;
      continue;
    }

    if (char === ",") {
      pushField();
      recordHasContent = true;
      continue;
    }

    if (char === "\r" || char === "\n") {
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      pushRecord();
      line += 1;
      recordStartLine = line;
      continue;
    }

    field += char;
    if (char.trim() !== "") {
      recordHasContent = true;
      fieldStarted = true;
    }
  }

  if (field !== "" || fields.length > 0 || recordHasContent) {
    pushRecord();
  }
  return records;
}

function normaliseHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

const PHONE_PATTERN = /^[0-9+()\-\s]*$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseAttendanceCsv(text: string): ParseAttendanceCsvResult {
  const records = parseCsvRecords(text);
  if (records.length === 0) {
    return { headerError: "The file is empty.", rows: [], errors: [] };
  }

  const headerRecord = records[0];
  const headers = headerRecord.fields.map(normaliseHeader);
  const indexOf = (name: string) => headers.indexOf(name);
  const firstIndex = indexOf("first_name");
  const lastIndex = indexOf("last_name");
  const phoneIndex = indexOf("phone");
  const emailIndex = indexOf("email");

  if (firstIndex === -1 && lastIndex === -1 && phoneIndex === -1) {
    return {
      headerError:
        "The header row must include phone and/or first_name and last_name columns (email is optional).",
      rows: [],
      errors: [],
    };
  }
  if (phoneIndex === -1 && (firstIndex === -1 || lastIndex === -1)) {
    return {
      headerError:
        "Without a phone column, both first_name and last_name columns are required.",
      rows: [],
      errors: [],
    };
  }

  const rows: ParsedAttendanceRow[] = [];
  const errors: AttendanceCsvDiagnostic[] = [];

  for (const record of records.slice(1)) {
    const valueAt = (index: number) => (index >= 0 ? (record.fields[index] ?? "").trim() : "");
    const firstName = valueAt(firstIndex);
    const lastName = valueAt(lastIndex);
    const phone = valueAt(phoneIndex);
    const email = valueAt(emailIndex).toLowerCase();

    if (!firstName && !lastName && !phone && !email) {
      continue;
    }
    if (!phone && (!firstName || !lastName)) {
      errors.push({
        lineNumber: record.lineNumber,
        message: "Enter a phone number or both first and last name.",
      });
      continue;
    }
    if (firstName.length > 80 || lastName.length > 80) {
      errors.push({ lineNumber: record.lineNumber, message: "Name is too long." });
      continue;
    }
    if (phone.length > 30 || !PHONE_PATTERN.test(phone)) {
      errors.push({
        lineNumber: record.lineNumber,
        message: "Phone number contains invalid characters or is too long.",
      });
      continue;
    }
    if (email && (email.length > 254 || !EMAIL_PATTERN.test(email))) {
      errors.push({ lineNumber: record.lineNumber, message: "Email address is invalid." });
      continue;
    }

    rows.push({
      lineNumber: record.lineNumber,
      firstName,
      lastName,
      phone,
      email,
    });
  }

  return { headerError: null, rows, errors };
}

// ---------------------------------------------------------------------------
// Matching parsed rows to registered people
// ---------------------------------------------------------------------------

export type AttendanceCsvMatchStatus =
  | "matched"
  | "already_on_register"
  | "duplicate_in_file"
  | "ambiguous"
  | "unmatched";

export type AttendanceCsvMatch = {
  lineNumber: number;
  firstName: string;
  lastName: string;
  phone: string;
  status: AttendanceCsvMatchStatus;
  personId?: string;
  personName?: string;
  reason?: string;
};

export function phoneDigits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

export function phonesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = phoneDigits(a);
  const right = phoneDigits(b);
  if (!left || !right) return false;
  if (left.length >= 10 && right.length >= 10) {
    return left.slice(-10) === right.slice(-10);
  }
  return left === right;
}

function normaliseName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function exactNameMatch(
  person: { firstName: string; lastName: string },
  firstName: string,
  lastName: string,
): boolean {
  return (
    normaliseName(person.firstName) === normaliseName(firstName) &&
    normaliseName(person.lastName) === normaliseName(lastName)
  );
}

export function matchAttendanceRows(
  rows: ParsedAttendanceRow[],
  people: AttendancePersonOption[],
  existingPersonIds: ReadonlySet<string> = new Set(),
): AttendanceCsvMatch[] {
  const matchedPeopleInFile = new Set<string>();

  return rows.map((row) => {
    const base = {
      lineNumber: row.lineNumber,
      firstName: row.firstName,
      lastName: row.lastName,
      phone: row.phone,
    };
    let candidates: AttendancePersonOption[];

    if (row.phone) {
      candidates = people.filter((person) => phonesMatch(person.phone, row.phone));
      if (candidates.length > 1 && row.firstName && row.lastName) {
        const narrowed = candidates.filter((person) =>
          exactNameMatch(person, row.firstName, row.lastName),
        );
        if (narrowed.length >= 1) candidates = narrowed;
      }
      if (candidates.length === 0) {
        return { ...base, status: "unmatched", reason: "No registered person has this phone number." };
      }
    } else {
      candidates = people.filter((person) =>
        exactNameMatch(person, row.firstName, row.lastName),
      );
      if (candidates.length === 0) {
        return { ...base, status: "unmatched", reason: "No registered person has this exact name." };
      }
    }

    if (candidates.length > 1) {
      return {
        ...base,
        status: "ambiguous",
        reason: "More than one registered person matches this row.",
      };
    }

    const person = candidates[0];
    if (existingPersonIds.has(person.id)) {
      return {
        ...base,
        status: "already_on_register",
        personId: person.id,
        personName: person.fullName,
        reason: "Already on this session register.",
      };
    }
    if (matchedPeopleInFile.has(person.id)) {
      return {
        ...base,
        status: "duplicate_in_file",
        personId: person.id,
        personName: person.fullName,
        reason: "This person appears more than once in the file.",
      };
    }
    matchedPeopleInFile.add(person.id);
    return {
      ...base,
      status: "matched",
      personId: person.id,
      personName: person.fullName,
    };
  });
}

// ---------------------------------------------------------------------------
// File names
// ---------------------------------------------------------------------------

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function buildRegisterFileName(serviceDate: string, serviceTypeName: string): string {
  const type = slugify(serviceTypeName) || "service";
  return `attendance-register-${serviceDate}-${type}.csv`;
}

export function buildReportFileName(dateFrom: string | null, dateTo: string | null): string {
  if (dateFrom && dateTo) return `attendance-report-${dateFrom}-to-${dateTo}.csv`;
  if (dateFrom) return `attendance-report-from-${dateFrom}.csv`;
  if (dateTo) return `attendance-report-to-${dateTo}.csv`;
  return "attendance-report-all-dates.csv";
}
