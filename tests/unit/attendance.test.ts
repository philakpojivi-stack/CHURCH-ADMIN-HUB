import { describe, expect, it } from "vitest";

import {
  ATTENDANCE_STATUS_OPTIONS,
  attendanceStatusLabel,
  availableSessionActions,
  emptyAttendanceOverview,
  entryMethodLabel,
  formatMonthLabel,
  formatSessionTimeRange,
  formatTimeInput,
  isRegisterEditable,
  serviceSessionStatusLabel,
} from "@/lib/attendance";
import {
  buildAttendanceImportTemplate,
  buildRegisterCsv,
  buildRegisterFileName,
  buildReportCsv,
  buildReportFileName,
  csvEscape,
  matchAttendanceRows,
  parseAttendanceCsv,
  phonesMatch,
  type ParsedAttendanceRow,
} from "@/lib/attendance-csv";
import {
  mapAttendanceRecordJoin,
  mapBreakdownRow,
  mapOverviewRow,
  mapSessionSummaryRow,
} from "@/lib/attendance-mappers";
import type {
  AttendancePersonOption,
  AttendanceSessionSummary,
} from "@/lib/attendance-types";
import {
  addAttendanceRecordSchema,
  addVisitorAttendanceSchema,
  attendanceReportFiltersSchema,
  createServiceSessionSchema,
  recordAttendanceBatchSchema,
  sessionWorkflowSchema,
  updateAttendanceRecordSchema,
  updateServiceSessionSchema,
} from "@/lib/validation/attendance";

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";
const UUID_C = "33333333-3333-4333-8333-333333333333";
const UUID_D = "44444444-4444-4444-8444-444444444444";

describe("attendance labels and helpers", () => {
  it("labels statuses, methods and session states", () => {
    expect(serviceSessionStatusLabel("draft")).toBe("Draft");
    expect(serviceSessionStatusLabel("submitted")).toBe("Submitted for verification");
    expect(serviceSessionStatusLabel("complete")).toBe("Complete (verified)");
    expect(serviceSessionStatusLabel("cancelled")).toBe("Cancelled");
    expect(attendanceStatusLabel("present")).toBe("Present");
    expect(attendanceStatusLabel("absent")).toBe("Absent");
    expect(attendanceStatusLabel("excused")).toBe("Excused");
    expect(entryMethodLabel("manual")).toBe("Manual");
    expect(entryMethodLabel("batch")).toBe("Batch entry");
    expect(entryMethodLabel("import")).toBe("Spreadsheet import");
    expect(ATTENDANCE_STATUS_OPTIONS.map((option) => option.value)).toEqual([
      "present",
      "absent",
      "excused",
    ]);
  });

  it("identifies editable registers", () => {
    expect(isRegisterEditable("draft")).toBe(true);
    expect(isRegisterEditable("submitted")).toBe(true);
    expect(isRegisterEditable("complete")).toBe(false);
    expect(isRegisterEditable("cancelled")).toBe(false);
    expect(isRegisterEditable(null)).toBe(false);
  });

  it("formats times and time ranges", () => {
    expect(formatTimeInput("09:30:00")).toBe("09:30");
    expect(formatTimeInput("18:05:59")).toBe("18:05");
    expect(formatTimeInput("")).toBe("");
    expect(formatTimeInput(null)).toBe("");
    expect(formatSessionTimeRange("09:00:00", "11:30:00")).toBe(
      "09:00 – 11:30",
    );
    expect(formatSessionTimeRange("09:00:00", null)).toBe("From 09:00");
    expect(formatSessionTimeRange(null, "11:00:00")).toBe("Until 11:00");
    expect(formatSessionTimeRange(null, null)).toBe("");
  });

  it("formats month keys without timezone drift", () => {
    expect(formatMonthLabel("2026-12")).toBe("Dec 2026");
    expect(formatMonthLabel("2031-01")).toBe("Jan 2031");
    expect(formatMonthLabel("not-a-month")).toBe("not-a-month");
  });

  it("derives available workflow actions from role permissions", () => {
    const full = { canRecord: true, canVerify: true, canCreateSession: true };
    const assistant = { canRecord: true, canVerify: false, canCreateSession: false };
    const viewer = { canRecord: false, canVerify: false, canCreateSession: false };

    expect(availableSessionActions("draft", full)).toEqual(["submit", "cancel"]);
    expect(availableSessionActions("draft", assistant)).toEqual(["submit"]);
    expect(availableSessionActions("draft", viewer)).toEqual([]);
    expect(availableSessionActions("submitted", full)).toEqual([
      "verify",
      "return",
      "cancel",
    ]);
    expect(availableSessionActions("submitted", assistant)).toEqual([]);
    expect(availableSessionActions("complete", full)).toEqual(["reopen"]);
    expect(availableSessionActions("complete", assistant)).toEqual([]);
    expect(availableSessionActions("cancelled", full)).toEqual([]);
  });

  it("provides a zeroed overview default", () => {
    expect(emptyAttendanceOverview()).toEqual({
      verifiedSessions: 0,
      pendingSessions: 0,
      cancelledSessions: 0,
      verifiedEntries: 0,
      uniqueAttendees: 0,
      firstTimeAttendees: 0,
      returningAttendees: 0,
    });
  });
});

describe("attendance validation schemas", () => {
  const validSession = {
    serviceTypeId: UUID_A,
    serviceDate: "2026-12-27",
    serviceTitle: "Sunday Service",
    startTime: "09:00",
    endTime: "11:30",
    venue: "Main Auditorium",
    notes: "",
  };

  it("validates service session creation", () => {
    expect(createServiceSessionSchema.safeParse(validSession).success).toBe(true);
    expect(
      createServiceSessionSchema.safeParse({
        ...validSession,
        endTime: "08:00",
      }).success,
    ).toBe(false);
    expect(
      createServiceSessionSchema.safeParse({
        ...validSession,
        serviceDate: "2026-02-30",
      }).success,
    ).toBe(false);
    expect(
      createServiceSessionSchema.safeParse({
        ...validSession,
        serviceTypeId: "not-a-uuid",
      }).success,
    ).toBe(false);
    expect(
      createServiceSessionSchema.safeParse({
        ...validSession,
        serviceTitle: " ",
      }).success,
    ).toBe(false);
    expect(
      createServiceSessionSchema.safeParse({
        ...validSession,
        startTime: "9am",
      }).success,
    ).toBe(false);
    expect(
      createServiceSessionSchema.safeParse({
        ...validSession,
        startTime: "",
        endTime: "",
      }).success,
    ).toBe(true);
  });

  it("validates service session updates with an id", () => {
    expect(
      updateServiceSessionSchema.safeParse({
        sessionId: UUID_B,
        ...validSession,
      }).success,
    ).toBe(true);
    expect(
      updateServiceSessionSchema.safeParse(validSession).success,
    ).toBe(false);
  });

  it("validates workflow actions", () => {
    for (const action of ["submit", "verify", "return", "reopen", "cancel"] as const) {
      expect(
        sessionWorkflowSchema.safeParse({ sessionId: UUID_A, action }).success,
      ).toBe(true);
    }
    expect(
      sessionWorkflowSchema.safeParse({ sessionId: UUID_A, action: "delete" })
        .success,
    ).toBe(false);
  });

  it("validates attendance record entry and updates", () => {
    expect(
      addAttendanceRecordSchema.safeParse({
        sessionId: UUID_A,
        personId: UUID_B,
        attendanceStatus: "present",
        notes: "First service",
      }).success,
    ).toBe(true);
    expect(
      addAttendanceRecordSchema.safeParse({
        sessionId: UUID_A,
        personId: UUID_B,
        attendanceStatus: "late",
      }).success,
    ).toBe(false);
    expect(
      updateAttendanceRecordSchema.safeParse({
        recordId: UUID_C,
        attendanceStatus: "excused",
      }).success,
    ).toBe(true);
    expect(
      updateAttendanceRecordSchema.safeParse({
        recordId: "bad",
        attendanceStatus: "present",
      }).success,
    ).toBe(false);
  });

  it("validates batch recording including entry method and size limits", () => {
    const base = {
      sessionId: UUID_A,
      personIds: [UUID_B, UUID_C],
      attendanceStatus: "present",
      entryMethod: "batch",
      batchName: "Ushering batch",
    };
    expect(recordAttendanceBatchSchema.safeParse(base).success).toBe(true);
    expect(
      recordAttendanceBatchSchema.safeParse({ ...base, entryMethod: "import" })
        .success,
    ).toBe(true);
    expect(
      recordAttendanceBatchSchema.safeParse({ ...base, entryMethod: "manual" })
        .success,
    ).toBe(false);
    expect(
      recordAttendanceBatchSchema.safeParse({ ...base, personIds: [] }).success,
    ).toBe(false);
    expect(
      recordAttendanceBatchSchema.safeParse({
        ...base,
        personIds: Array.from({ length: 501 }, (_, index) => {
          const suffix = String(index + 1).padStart(12, "0");
          return `00000000-0000-4000-8000-${suffix}`;
        }),
      }).success,
    ).toBe(false);
    expect(
      recordAttendanceBatchSchema.safeParse({ ...base, batchName: " " }).success,
    ).toBe(false);
  });

  it("validates visitor capture fields and duplicate confirmation flag", () => {
    const base = {
      sessionId: UUID_A,
      firstName: "Ada",
      lastName: "Obi",
      phone: "08030000000",
      email: "ada@example.com",
    };
    expect(addVisitorAttendanceSchema.safeParse(base).success).toBe(true);
    expect(
      addVisitorAttendanceSchema.safeParse({ ...base, confirmDuplicate: true })
        .success,
    ).toBe(true);
    expect(
      addVisitorAttendanceSchema.safeParse({ ...base, firstName: "" }).success,
    ).toBe(false);
    expect(
      addVisitorAttendanceSchema.safeParse({ ...base, email: "not-an-email" })
        .success,
    ).toBe(false);
    expect(
      addVisitorAttendanceSchema.safeParse({ ...base, phone: "0803abc" }).success,
    ).toBe(false);
  });

  it("validates report filter ordering", () => {
    expect(
      attendanceReportFiltersSchema.safeParse({
        dateFrom: "2026-01-01",
        dateTo: "2026-12-31",
        serviceTypeId: UUID_A,
      }).success,
    ).toBe(true);
    expect(
      attendanceReportFiltersSchema.safeParse({
        dateFrom: "2026-12-31",
        dateTo: "2026-01-01",
      }).success,
    ).toBe(false);
    expect(
      attendanceReportFiltersSchema.safeParse({
        dateFrom: "not-a-date",
      }).success,
    ).toBe(false);
  });
});

describe("attendance CSV parsing and matching", () => {
  it("builds the import template headers", () => {
    expect(buildAttendanceImportTemplate()).toBe(
      "first_name,last_name,phone,email\r\n",
    );
  });

  it("escapes CSV values with commas, quotes and newlines", () => {
    expect(csvEscape("plain")).toBe("plain");
    expect(csvEscape("Ade, Bola")).toBe('"Ade, Bola"');
    expect(csvEscape('He said "hi"')).toBe('"He said ""hi"""');
    expect(csvEscape("line1\nline2")).toBe('"line1\nline2"');
    expect(csvEscape(null)).toBe("");
    expect(csvEscape(12)).toBe("12");
  });

  it("parses a valid CSV with BOM, CRLF and quoted fields", () => {
    const csv =
      "\uFEFFFirst Name,Last Name,Phone,Email\r\n" +
      'Ada,Obi,0803 000 0000,ADA@example.com\r\n' +
      '"Bola, Jr.","Ade ""B"", Ojo",+2348031112222,\r\n' +
      "\r\n";
    const result = parseAttendanceCsv(csv);
    expect(result.headerError).toBeNull();
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      {
        lineNumber: 2,
        firstName: "Ada",
        lastName: "Obi",
        phone: "0803 000 0000",
        email: "ada@example.com",
      },
      {
        lineNumber: 3,
        firstName: "Bola, Jr.",
        lastName: 'Ade "B", Ojo',
        phone: "+2348031112222",
        email: "",
      },
    ]);
  });

  it("handles quoted multi-line values with line numbers", () => {
    const csv =
      "first_name,last_name,phone\n" +
      '"Chinedu","Okafor\nEmeka",08030000001\n' +
      "Grace,Eze,08030000002\n";
    const result = parseAttendanceCsv(csv);
    expect(result.headerError).toBeNull();
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].lastName).toBe("Okafor\nEmeka");
    expect(result.rows[1].lineNumber).toBe(4);
  });

  it("rejects files without a usable header", () => {
    expect(parseAttendanceCsv("").headerError).toBe("The file is empty.");
    expect(
      parseAttendanceCsv("email,address\nfoo@example.com,Lagos").headerError,
    ).not.toBeNull();
    expect(
      parseAttendanceCsv("first_name,email\nAda,ada@example.com").headerError,
    ).not.toBeNull();
    expect(
      parseAttendanceCsv("first_name,phone\nAda,08030000000").headerError,
    ).toBeNull();
  });

  it("reports row-level validation errors and skips blank lines", () => {
    const csv =
      "first_name,last_name,phone,email\n" +
      "Ada,,08030000000,\n" +
      "Bola,Obi,not-a-phone,\n" +
      "Chidi,Eze,0803 000 0001,bad-email\n" +
      ",,,\n" +
      ",,08030000002,\n" +
      ",onlyone,,\n" +
      "Dayo,Adamu,08030000003,dayo@example.com\n";
    const result = parseAttendanceCsv(csv);
    expect(result.headerError).toBeNull();
    expect(result.rows.map((row) => row.firstName)).toEqual(["Ada", "", "Dayo"]);
    expect(result.errors).toHaveLength(3);
    expect(result.errors.map((error) => error.lineNumber)).toEqual([3, 4, 7]);
  });

  it("allows phone-only rows and name-only rows when header has both name columns", () => {
    const csv =
      "first_name,last_name,phone\n" +
      ",,08030000009\n" +
      "Ada,Obi,\n";
    const result = parseAttendanceCsv(csv);
    expect(result.headerError).toBeNull();
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({
      firstName: "",
      lastName: "",
      phone: "08030000009",
    });
    expect(result.rows[1]).toMatchObject({
      firstName: "Ada",
      lastName: "Obi",
      phone: "",
    });
  });

  it("compares phone numbers ignoring formatting and country prefix", () => {
    expect(phonesMatch("0803 000 0000", "+2348030000000")).toBe(true);
    expect(phonesMatch("08030000000", "08030000001")).toBe(false);
    expect(phonesMatch("", "08030000000")).toBe(false);
    expect(phonesMatch(null, undefined)).toBe(false);
    expect(phonesMatch("12345", "12345")).toBe(true);
  });

  const people: AttendancePersonOption[] = [
    {
      id: UUID_A,
      firstName: "Ada",
      middleName: null,
      lastName: "Obi",
      fullName: "Ada Obi",
      phone: "0803 000 0000",
    },
    {
      id: UUID_B,
      firstName: "Bola",
      middleName: null,
      lastName: "Ade",
      fullName: "Bola Ade",
      phone: "0803 111 2222",
    },
    {
      id: UUID_C,
      firstName: "Bola",
      middleName: null,
      lastName: "Ade",
      fullName: "Bola Ade",
      phone: "0803 333 4444",
    },
    {
      id: UUID_D,
      firstName: "Chidi",
      middleName: null,
      lastName: "Eze",
      fullName: "Chidi Eze",
      phone: "+2348035556666",
    },
  ];

  function row(
    lineNumber: number,
    firstName: string,
    lastName: string,
    phone: string,
  ): ParsedAttendanceRow {
    return { lineNumber, firstName, lastName, phone, email: "" };
  }

  it("matches by phone across formatting and country code", () => {
    const matches = matchAttendanceRows(
      [row(2, "Wrong", "Name", "+2348030000000")],
      people,
    );
    expect(matches[0]).toMatchObject({
      status: "matched",
      personId: UUID_A,
      personName: "Ada Obi",
    });
  });

  it("falls back to exact name matching when no phone is supplied", () => {
    const matches = matchAttendanceRows(
      [
        row(2, "ada", "OBI", ""),
        row(3, "Bola", "Ade", ""),
        row(4, "Chidi", "Eze", ""),
      ],
      people,
    );
    expect(matches[0].status).toBe("matched");
    expect(matches[0].personId).toBe(UUID_A);
    expect(matches[1].status).toBe("ambiguous");
    expect(matches[2].status).toBe("matched");
    expect(matches[2].personId).toBe(UUID_D);
  });

  it("narrows phone candidates using exact name when more than one shares a number", () => {
    const sharedPhonePeople = people.map((person) => ({
      ...person,
      phone: "08030000000",
    }));
    const matches = matchAttendanceRows(
      [row(2, "Bola", "Ade", "08030000000")],
      sharedPhonePeople,
    );
    expect(matches[0].status).toBe("ambiguous");

    const narrowed = matchAttendanceRows(
      [row(2, "Chidi", "Eze", "08030000000")],
      sharedPhonePeople,
    );
    expect(narrowed[0]).toMatchObject({
      status: "matched",
      personId: UUID_D,
    });
  });

  it("flags already registered people, duplicate rows and unmatched rows", () => {
    const matches = matchAttendanceRows(
      [
        row(2, "Ada", "Obi", "08030000000"),
        row(3, "Ada", "Obi", "08030000000"),
        row(4, "Unknown", "Person", "08099999999"),
        row(5, "Chidi", "Eze", "08035556666"),
        row(6, "Chidi", "Eze", "08035556666"),
      ],
      people,
      new Set([UUID_D]),
    );
    expect(matches.map((match) => match.status)).toEqual([
      "matched",
      "duplicate_in_file",
      "unmatched",
      "already_on_register",
      "already_on_register",
    ]);
    expect(matches[1].personId).toBe(UUID_A);
    expect(matches[2].reason).toContain("phone");
    expect(matches[3].personId).toBe(UUID_D);
  });

  it("uses the name matching path for blank phone rows", () => {
    const matches = matchAttendanceRows(
      [row(2, "Unknown", "Surname", ""), row(3, "Ada", "Obi", "")],
      people,
    );
    expect(matches[0]).toMatchObject({
      status: "unmatched",
      reason: "No registered person has this exact name.",
    });
    expect(matches[1]).toMatchObject({ status: "matched", personId: UUID_A });
  });
});

describe("attendance CSV builders and mappers", () => {
  const session: AttendanceSessionSummary = {
    id: UUID_A,
    serviceDate: "2026-12-27",
    serviceTitle: "Sunday Service",
    serviceTypeId: UUID_B,
    serviceTypeName: "Sunday Service",
    serviceTypeKey: "sunday_service",
    startTime: "09:00:00",
    endTime: "11:30:00",
    venue: "Main Auditorium",
    notes: null,
    status: "complete",
    verifiedAt: "2026-12-27T12:00:00.000Z",
    createdAt: "2026-12-27T08:00:00.000Z",
    presentCount: 2,
    absentCount: 1,
    excusedCount: 0,
    totalCount: 3,
    batchCount: 1,
  };

  it("maps Postgres numeric strings to numbers and defaults missing overview", () => {
    const overview = mapOverviewRow({
      verified_sessions: "2",
      pending_sessions: 1,
      cancelled_sessions: null,
      verified_entries: "5",
      unique_attendees: "4",
      first_time_attendees: "1",
      returning_attendees: "3",
    });
    expect(overview).toEqual({
      verifiedSessions: 2,
      pendingSessions: 1,
      cancelledSessions: 0,
      verifiedEntries: 5,
      uniqueAttendees: 4,
      firstTimeAttendees: 1,
      returningAttendees: 3,
    });
    expect(mapOverviewRow(null).verifiedSessions).toBe(0);
  });

  it("maps session summary rows", () => {
    const mapped = mapSessionSummaryRow({
      session_id: UUID_A,
      service_date: "2026-12-27",
      service_title: "Sunday Service",
      service_type_id: UUID_B,
      service_type_name: "Sunday Service",
      service_type_key: "sunday_service",
      start_time: "09:00:00",
      end_time: "11:30:00",
      venue: null,
      notes: null,
      attendance_status: "complete",
      verified_at: "2026-12-27T12:00:00.000Z",
      created_at: "2026-12-27T08:00:00.000Z",
      present_count: "2",
      absent_count: "1",
      excused_count: 0,
      total_count: "3",
      batch_count: "1",
    });
    expect(mapped).toMatchObject({
      id: UUID_A,
      status: "complete",
      presentCount: 2,
      absentCount: 1,
      totalCount: 3,
      batchCount: 1,
    });
  });

  it("maps breakdown rows", () => {
    expect(
      mapBreakdownRow({
        breakdown_type: "service_type",
        breakdown_key: UUID_B,
        breakdown_label: "Sunday Service",
        session_count: "2",
        attendance_entries: "10",
        unique_attendees: "7",
      }),
    ).toEqual({
      breakdownType: "service_type",
      breakdownKey: UUID_B,
      breakdownLabel: "Sunday Service",
      sessionCount: 2,
      attendanceEntries: 10,
      uniqueAttendees: 7,
    });
    expect(
      mapBreakdownRow({
        breakdown_type: "month",
        breakdown_key: "2026-12",
        breakdown_label: "2026-12",
        session_count: 1,
        attendance_entries: 1,
        unique_attendees: 1,
      }).breakdownType,
    ).toBe("month");
  });

  it("maps attendance record joins for object and array relations", () => {
    const base = {
      id: UUID_C,
      service_session_id: UUID_A,
      person_id: UUID_B,
      attendance_status: "present",
      entry_method: "manual",
      batch_id: null,
      notes: null,
      created_at: "2026-12-27T09:00:00.000Z",
      updated_at: "2026-12-27T09:00:00.000Z",
    };
    const person = {
      first_name: "Ada",
      middle_name: "N.",
      last_name: "Obi",
      phone: "08030000000",
    };
    expect(mapAttendanceRecordJoin({ ...base, persons: person })).toMatchObject({
      personName: "Ada N. Obi",
      personPhone: "08030000000",
    });
    expect(
      mapAttendanceRecordJoin({ ...base, persons: [person] }).personName,
    ).toBe("Ada N. Obi");
    expect(
      mapAttendanceRecordJoin({ ...base, persons: null }).personName,
    ).toBe("Restricted person record");
  });

  it("builds register CSV with header and escaped entries", () => {
    const csv = buildRegisterCsv({
      serviceDate: "2026-12-27",
      serviceTypeName: "Sunday Service",
      serviceTitle: "Sunday, Service",
      sessionStatus: "complete",
      records: [
        {
          personName: "Ada Obi",
          personPhone: "08030000000",
          attendanceStatus: "present",
          entryMethod: "manual",
          notes: 'Note "A", line',
          createdAt: "2026-12-27T09:00:00.000Z",
        },
      ],
    });
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe(
      "Service Date,Service Type,Service Title,Session Status,Person,Phone,Attendance Status,Entry Method,Recorded At,Notes",
    );
    expect(lines[1]).toContain('"Sunday, Service"');
    expect(lines[1]).toContain('"Note ""A"", line"');
  });

  it("builds report CSV with summary metadata and verified sessions", () => {
    const csv = buildReportCsv({
      dateFrom: "2026-12-01",
      dateTo: "2026-12-31",
      serviceTypeName: "Sunday Service",
      generatedAt: "2026-12-31T12:00:00.000Z",
      summary: {
        verifiedSessions: 1,
        pendingSessions: 2,
        cancelledSessions: 0,
        verifiedEntries: 2,
        uniqueAttendees: 2,
        firstTimeAttendees: 1,
        returningAttendees: 1,
      },
      sessions: [session],
    });
    expect(csv).toContain(
      "Report,Attendance report (verified complete registers only)",
    );
    expect(csv).toContain("Verified sessions,1");
    expect(csv).toContain("Attendance entries (present instances),2");
    expect(csv).toContain("Pending registers excluded,2");
    expect(csv).toContain(
      "Session Date,Service Type,Session Title,Register Status,Present,Absent,Excused,Total Entries,Verified At (UTC)",
    );
    expect(csv).toContain(
      "2026-12-27,Sunday Service,Sunday Service,complete,2,1,0,3,2026-12-27T12:00:00.000Z",
    );
  });

  it("builds safe export file names", () => {
    expect(
      buildRegisterFileName("2026-12-27", "Sunday Service / Special"),
    ).toBe("attendance-register-2026-12-27-sunday-service-special.csv");
    expect(buildReportFileName("2026-01-01", "2026-12-31")).toBe(
      "attendance-report-2026-01-01-to-2026-12-31.csv",
    );
    expect(buildReportFileName("2026-01-01", null)).toBe(
      "attendance-report-from-2026-01-01.csv",
    );
    expect(buildReportFileName(null, "2026-12-31")).toBe(
      "attendance-report-to-2026-12-31.csv",
    );
    expect(buildReportFileName(null, null)).toBe(
      "attendance-report-all-dates.csv",
    );
  });
});
