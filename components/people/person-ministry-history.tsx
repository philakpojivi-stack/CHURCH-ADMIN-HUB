import Link from "next/link";
import {
  Droplets,
  GraduationCap,
  HeartHandshake,
  ListChecks,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ADMIN_STATUS_BADGE,
  ADMIN_STATUS_LABELS,
  COMPLETION_STATUS_LABELS,
  CONFIRMATION_STATUS_BADGE,
  CONFIRMATION_STATUS_LABELS,
  READINESS_STATUS_BADGE,
  READINESS_STATUS_LABELS,
  VERIFICATION_STATUS_BADGE,
  VERIFICATION_STATUS_LABELS,
} from "@/lib/baptism";
import {
  ASSIGNMENT_STATUS_BADGE,
  ASSIGNMENT_STATUS_LABELS,
  CONTACT_METHOD_LABELS,
  CONTACT_STATUS_BADGE,
  CONTACT_STATUS_LABELS,
  FOLLOW_UP_METHOD_LABELS,
  INTEREST_LEVEL_LABELS,
  isFollowUpOverdue,
} from "@/lib/evangelism";
import {
  DISCIPLESHIP_SCHOOL_BADGE,
  FS_COMPLETION_STATE_LABELS,
  FS_GRADUATION_STATUS_LABELS,
  FS_STUDENT_STATUS_BADGE,
  FS_STUDENT_STATUS_LABELS,
  FS_VERIFICATION_BADGE,
  FS_VERIFICATION_LABELS,
  discipleshipSchoolLabel,
} from "@/lib/foundation-school";
import { formatDateShort } from "@/lib/format";
import type {
  PersonBaptismRegistration,
  PersonMinistryHistory as PersonMinistryHistoryData,
} from "@/lib/people-types";
import { cn } from "@/lib/utils";

function registrationTone(status: PersonBaptismRegistration["registrationStatus"]) {
  switch (status) {
    case "attended":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "absent":
      return "border-red-200 bg-red-50 text-red-700";
    case "cancelled":
      return "border-slate-200 bg-slate-100 text-slate-600";
    default:
      return "border-purple-200 bg-purple-50 text-purple-800";
  }
}

function registrationLabel(status: PersonBaptismRegistration["registrationStatus"]) {
  switch (status) {
    case "attended":
      return "Attended";
    case "absent":
      return "Absent";
    case "cancelled":
      return "Cancelled";
    default:
      return "Registered";
  }
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
      {children}
    </p>
  );
}

function SectionHeading({
  icon: Icon,
  title,
  count,
  href,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  count?: number;
  href: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Icon className="size-4 text-brand-purple" />
        {title}
        {typeof count === "number" ? (
          <span className="text-xs font-normal text-muted-foreground">
            ({count})
          </span>
        ) : null}
      </h3>
      <Link
        href={href}
        className="text-xs font-medium text-brand-purple hover:underline"
      >
        Open module
      </Link>
    </div>
  );
}

export function PersonMinistryHistory({
  history,
  today,
  canViewEvangelism,
  canViewBaptism,
  canViewFoundationSchool,
}: {
  history: PersonMinistryHistoryData;
  today: string;
  canViewEvangelism: boolean;
  canViewBaptism: boolean;
  canViewFoundationSchool: boolean;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ListChecks className="size-4 text-brand-purple" />
          Ministry history
        </CardTitle>
        <CardDescription>
          Evangelism, baptism and Discipleship Schools records linked to this
          person. Sections are shown according to your module view permissions.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {canViewEvangelism ? (
          <section className="space-y-3">
            <SectionHeading
              icon={HeartHandshake}
              title="Evangelism & follow-up"
              count={
                history.evangelismContacts.length +
                history.followUpAssignments.length +
                history.followUpRecords.length
              }
              href="/evangelism"
            />

            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Contacts
                </p>
                {history.evangelismContacts.length === 0 ? (
                  <EmptyLine>No evangelism contacts recorded for this person.</EmptyLine>
                ) : (
                  <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {history.evangelismContacts.map((contact) => (
                      <li
                        key={contact.id}
                        className="rounded-lg border border-border/80 bg-white p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-medium text-foreground">
                              {formatDateShort(contact.contactDate)} ·{" "}
                              {CONTACT_METHOD_LABELS[contact.contactMethod]}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {contact.activityName ?? "No activity linked"} ·{" "}
                              {INTEREST_LEVEL_LABELS[contact.interestLevel]}
                            </p>
                          </div>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "font-medium",
                              CONTACT_STATUS_BADGE[contact.status],
                            )}
                          >
                            {CONTACT_STATUS_LABELS[contact.status]}
                          </Badge>
                        </div>
                        {contact.response ? (
                          <p className="mt-2 text-xs leading-relaxed text-foreground">
                            {contact.response}
                          </p>
                        ) : null}
                        <p className="mt-2 text-xs text-muted-foreground">
                          Assigned follow-up:{" "}
                          {contact.assignedFollowUpUserName ?? "Unassigned"}
                          {contact.nextFollowUpDate
                            ? ` · Next follow-up ${formatDateShort(contact.nextFollowUpDate)}`
                            : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Follow-up assignments
                </p>
                {history.followUpAssignments.length === 0 ? (
                  <EmptyLine>No follow-up assignments recorded for this person.</EmptyLine>
                ) : (
                  <ul className="max-h-60 space-y-2 overflow-y-auto pr-1">
                    {history.followUpAssignments.map((assignment) => {
                      const overdue = isFollowUpOverdue(
                        assignment.dueDate,
                        assignment.status,
                        today,
                      );
                      return (
                        <li
                          key={assignment.id}
                          className="rounded-lg border border-border/80 bg-white p-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-medium text-foreground">
                                {formatDateShort(assignment.assignmentDate)} ·{" "}
                                {assignment.assignedToName ?? "Unassigned"}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {assignment.dueDate
                                  ? `Due ${formatDateShort(assignment.dueDate)}`
                                  : "No due date"}
                                {assignment.completionDate
                                  ? ` · Completed ${formatDateShort(assignment.completionDate)}`
                                  : ""}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {overdue ? (
                                <Badge
                                  variant="secondary"
                                  className="border border-red-200 bg-red-50 font-medium text-red-700"
                                >
                                  Overdue
                                </Badge>
                              ) : null}
                              <Badge
                                variant="secondary"
                                className={cn(
                                  "font-medium",
                                  ASSIGNMENT_STATUS_BADGE[assignment.status],
                                )}
                              >
                                {ASSIGNMENT_STATUS_LABELS[assignment.status]}
                              </Badge>
                            </div>
                          </div>
                          {assignment.notes ? (
                            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                              {assignment.notes}
                            </p>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Follow-up outcomes
                </p>
                {history.followUpRecords.length === 0 ? (
                  <EmptyLine>No follow-up outcomes recorded for this person.</EmptyLine>
                ) : (
                  <ul className="max-h-60 space-y-2 overflow-y-auto pr-1">
                    {history.followUpRecords.map((record) => (
                      <li
                        key={record.id}
                        className="rounded-lg border border-border/80 bg-white p-3"
                      >
                        <p className="text-sm font-medium text-foreground">
                          {formatDateShort(record.followUpDate)} ·{" "}
                          {FOLLOW_UP_METHOD_LABELS[record.followUpMethod]}
                          {record.assignedToName
                            ? ` · ${record.assignedToName}`
                            : ""}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-foreground">
                          {record.outcome}
                        </p>
                        {record.nextAction ? (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Next: {record.nextAction}
                            {record.nextActionDate
                              ? ` (${formatDateShort(record.nextActionDate)})`
                              : ""}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        ) : null}

        {canViewBaptism ? (
          <section className="space-y-3 border-t border-border/70 pt-5">
            <SectionHeading
              icon={Droplets}
              title="Baptism"
              count={
                (history.baptismCandidate ? 1 : 0) +
                history.baptismRegistrations.length +
                history.baptismRecords.length
              }
              href="/baptism"
            />

            {!history.baptismCandidate ? (
              <EmptyLine>No baptism candidate record for this person.</EmptyLine>
            ) : (
              <div className="space-y-3">
                <div className="rounded-lg border border-border/80 bg-white p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-foreground">
                      Candidate since{" "}
                      {formatDateShort(history.baptismCandidate.applicationDate)}
                    </p>
                    <Badge
                      variant="secondary"
                      className={cn(
                        "font-medium",
                        READINESS_STATUS_BADGE[
                          history.baptismCandidate.readinessStatus
                        ],
                      )}
                    >
                      {
                        READINESS_STATUS_LABELS[
                          history.baptismCandidate.readinessStatus
                        ]
                      }
                    </Badge>
                    <Badge
                      variant="secondary"
                      className={cn(
                        "font-medium",
                        ADMIN_STATUS_BADGE[
                          history.baptismCandidate.administrativeStatus
                        ],
                      )}
                    >
                      {
                        ADMIN_STATUS_LABELS[
                          history.baptismCandidate.administrativeStatus
                        ]
                      }
                    </Badge>
                  </div>
                  {history.baptismCandidate.notes ? (
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      {history.baptismCandidate.notes}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Session registrations
                  </p>
                  {history.baptismRegistrations.length === 0 ? (
                    <EmptyLine>No baptism session registrations yet.</EmptyLine>
                  ) : (
                    <ul className="space-y-2">
                      {history.baptismRegistrations.map((registration) => (
                        <li
                          key={registration.id}
                          className="rounded-lg border border-border/80 bg-white p-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-medium text-foreground">
                                {registration.sessionTitle}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {formatDateShort(registration.baptismDate)}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                variant="secondary"
                                className={cn(
                                  "font-medium",
                                  registrationTone(registration.registrationStatus),
                                )}
                              >
                                {registrationLabel(registration.registrationStatus)}
                              </Badge>
                              <Badge
                                variant="secondary"
                                className={cn(
                                  "font-medium",
                                  CONFIRMATION_STATUS_BADGE[
                                    registration.confirmationStatus
                                  ],
                                )}
                              >
                                {
                                  CONFIRMATION_STATUS_LABELS[
                                    registration.confirmationStatus
                                  ]
                                }
                              </Badge>
                            </div>
                          </div>
                          {registration.notes ? (
                            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                              {registration.notes}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Baptism records
                  </p>
                  {history.baptismRecords.length === 0 ? (
                    <EmptyLine>No baptism completion record yet.</EmptyLine>
                  ) : (
                    <ul className="space-y-2">
                      {history.baptismRecords.map((record) => (
                        <li
                          key={record.id}
                          className="rounded-lg border border-border/80 bg-white p-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-medium text-foreground">
                                {formatDateShort(record.baptismDate)}
                                {record.sessionTitle
                                  ? ` · ${record.sessionTitle}`
                                  : ""}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {COMPLETION_STATUS_LABELS[record.completionStatus]}
                              </p>
                            </div>
                            <Badge
                              variant="secondary"
                              className={cn(
                                "font-medium",
                                VERIFICATION_STATUS_BADGE[record.verificationStatus],
                              )}
                            >
                              {VERIFICATION_STATUS_LABELS[record.verificationStatus]}
                            </Badge>
                          </div>
                          {record.notes ? (
                            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                              {record.notes}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </section>
        ) : null}

        {canViewFoundationSchool ? (
          <section className="space-y-3 border-t border-border/70 pt-5">
            <SectionHeading
              icon={GraduationCap}
              title="Discipleship Schools"
              count={history.foundationEnrolments.length}
              href="/foundation-school"
            />
            {history.foundationEnrolments.length === 0 ? (
              <EmptyLine>
                No Discipleship Schools enrolments recorded for this person.
              </EmptyLine>
            ) : (
              <ul className="space-y-2">
                {history.foundationEnrolments.map((enrolment) => (
                  <li
                    key={enrolment.id}
                    className="rounded-lg border border-border/80 bg-white p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {enrolment.className}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {enrolment.classLevel} · {enrolment.enrolmentNumber} ·
                          Enrolled {formatDateShort(enrolment.enrolmentDate)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={cn(
                            "font-medium",
                            DISCIPLESHIP_SCHOOL_BADGE[enrolment.schoolType],
                          )}
                        >
                          {discipleshipSchoolLabel(enrolment.schoolType)}
                        </Badge>
                        <Badge
                          variant="secondary"
                          className={cn(
                            "font-medium",
                            FS_STUDENT_STATUS_BADGE[enrolment.studentStatus],
                          )}
                        >
                          {FS_STUDENT_STATUS_LABELS[enrolment.studentStatus]}
                        </Badge>
                        <Badge variant="secondary" className="font-medium">
                          {FS_COMPLETION_STATE_LABELS[enrolment.completionState]}
                        </Badge>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {enrolment.completionVerificationStatus ? (
                        <span className="inline-flex items-center gap-1.5">
                          Completion record:
                          <Badge
                            variant="secondary"
                            className={cn(
                              "font-medium",
                              FS_VERIFICATION_BADGE[
                                enrolment.completionVerificationStatus
                              ],
                            )}
                          >
                            {
                              FS_VERIFICATION_LABELS[
                                enrolment.completionVerificationStatus
                              ]
                            }
                          </Badge>
                          {enrolment.completionDate
                            ? ` · ${formatDateShort(enrolment.completionDate)}`
                            : ""}
                        </span>
                      ) : null}
                      {enrolment.graduationStatus ? (
                        <span>
                          Graduation:{" "}
                          {FS_GRADUATION_STATUS_LABELS[enrolment.graduationStatus]}
                          {enrolment.graduationDate
                            ? ` · ${formatDateShort(enrolment.graduationDate)}`
                            : ""}
                          {enrolment.certificateReference
                            ? ` · Cert. ${enrolment.certificateReference}`
                            : ""}
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}
      </CardContent>
    </Card>
  );
}
