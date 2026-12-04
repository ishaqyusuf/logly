import { describe, expect, test } from "bun:test";
import type { PortfolioProjectRow, PortfolioReport } from "@logly/utils";
import {
  type ReportJobSchedule,
  type ReportJobStore,
  type ReportRecipient,
  runReportJob,
} from "./report-job";
import {
  dueReportPeriod,
  nextCronRun,
  nextReportRun,
  parseReportCron,
  reportPeriod,
  reportSparkWindow,
} from "./report-period";
import {
  type PortfolioEmailData,
  pickGrowth,
  renderPortfolioReportEmail,
} from "./report-render";
import type { EmailMessage, EmailSendResult, EmailTransport } from "./sender";
import {
  createReportUnsubscribeToken,
  unsubscribeKey,
  verifyReportUnsubscribeToken,
} from "./unsubscribe";

const KEY = unsubscribeKey("test-secret-test-secret-test-secret");
const SCHEDULE_ID = "22222222-2222-4222-8222-222222222222";
const DAILY_CRON = { hourly: false as const, utcHour: 7 };
const HOURLY_CRON = { hourly: true as const };

describe("reportPeriod", () => {
  const now = new Date("2026-12-03T07:00:00Z"); // Thursday

  test("daily is the previous local day", () => {
    const period = reportPeriod("daily", now);
    expect(period.key).toBe("daily:2026-12-02");
    expect(period.start.toISOString()).toBe("2026-12-02T00:00:00.000Z");
    expect(period.end.toISOString()).toBe("2026-12-03T00:00:00.000Z");
    expect(period.previousStart.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(period.label).toBe("Wed, Dec 2");
    expect(period.previousLabel).toBe("Tue, Dec 1");
  });

  test("weekly is the last complete Monday–Sunday", () => {
    const period = reportPeriod("weekly", now);
    expect(period.key).toBe("weekly:2026-11-23");
    expect(period.start.toISOString()).toBe("2026-11-23T00:00:00.000Z");
    expect(period.end.toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(period.label).toBe("Nov 23 – Nov 29, 2026");
    expect(period.previousLabel).toBe("Nov 16 – Nov 22, 2026");
  });

  test("monthly is the previous calendar month", () => {
    const period = reportPeriod("monthly", now);
    expect(period.key).toBe("monthly:2026-11");
    expect(period.start.toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(period.end.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(period.previousStart.toISOString()).toBe("2026-10-01T00:00:00.000Z");
    expect(period.label).toBe("November 2026");
    expect(period.previousLabel).toBe("October 2026");
  });

  test("monthly crosses a year boundary", () => {
    const period = reportPeriod("monthly", new Date("2027-01-01T09:00:00Z"));
    expect(period.key).toBe("monthly:2026-12");
    expect(period.previousLabel).toBe("November 2026");
  });

  test("uses local midnights in the schedule time zone", () => {
    const period = reportPeriod(
      "weekly",
      new Date("2026-11-30T06:30:00Z"), // Monday 07:30 in Lagos
      "Africa/Lagos",
    );
    expect(period.key).toBe("weekly:2026-11-23");
    expect(period.start.toISOString()).toBe("2026-11-22T23:00:00.000Z");
    expect(period.end.toISOString()).toBe("2026-11-29T23:00:00.000Z");
  });

  test("DST weeks and days are 169 and 25 hours", () => {
    const week = reportPeriod(
      "weekly",
      new Date("2026-11-03T12:00:00Z"),
      "America/New_York",
    );
    expect(week.start.toISOString()).toBe("2026-10-26T04:00:00.000Z");
    expect(week.end.toISOString()).toBe("2026-11-02T05:00:00.000Z");
    const day = reportPeriod(
      "daily",
      new Date("2026-11-02T12:00:00Z"),
      "America/New_York",
    );
    expect(day.start.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(day.end.toISOString()).toBe("2026-11-02T05:00:00.000Z");
  });

  test("an invalid time zone falls back to UTC", () => {
    expect(reportPeriod("daily", new Date(), "Mars/Base").timeZone).toBe("UTC");
  });

  test("spark window covers the 14 local days ending with the period", () => {
    const spark = reportSparkWindow(
      reportPeriod("weekly", new Date("2026-12-03T07:00:00Z")),
    );
    expect(spark.days).toHaveLength(14);
    expect(spark.days[0]).toBe("2026-11-16");
    expect(spark.days[13]).toBe("2026-11-29");
    expect(spark.start.toISOString()).toBe("2026-11-16T00:00:00.000Z");
  });
});

describe("due periods", () => {
  const weeklyMonday8 = {
    cadence: "weekly" as const,
    dayOfWeek: 1,
    sendHour: 8,
    timezone: "UTC",
  };

  test("nothing is due before the send time", () => {
    expect(
      dueReportPeriod(weeklyMonday8, new Date("2026-11-30T07:00:00Z")),
    ).toBeNull();
  });

  test("the daily cron after the send time picks it up within the window", () => {
    expect(
      dueReportPeriod(weeklyMonday8, new Date("2026-12-01T07:00:00Z"))?.key,
    ).toBe("weekly:2026-11-23");
  });

  test("the send hour equal to the cron hour sends the same day", () => {
    const lagos = { ...weeklyMonday8, timezone: "Africa/Lagos" };
    expect(dueReportPeriod(lagos, new Date("2026-11-30T07:00:00Z"))?.key).toBe(
      "weekly:2026-11-23",
    );
  });

  test("a period is skipped once the window passes", () => {
    expect(
      dueReportPeriod(weeklyMonday8, new Date("2026-12-02T09:00:00Z")),
    ).toBeNull();
  });

  test("a later send day reports the last complete week", () => {
    const sunday = { ...weeklyMonday8, dayOfWeek: 7 };
    expect(dueReportPeriod(sunday, new Date("2026-12-06T08:30:00Z"))?.key).toBe(
      "weekly:2026-11-23",
    );
    expect(
      dueReportPeriod(sunday, new Date("2026-12-05T08:30:00Z")),
    ).toBeNull();
  });

  test("daily cadence after the cron hour sends the day before, never a backlog", () => {
    const daily = {
      cadence: "daily" as const,
      dayOfWeek: 1,
      sendHour: 9,
      timezone: "UTC",
    };
    expect(dueReportPeriod(daily, new Date("2026-12-03T07:00:00Z"))?.key).toBe(
      "daily:2026-12-01",
    );
    expect(dueReportPeriod(daily, new Date("2026-12-03T09:00:00Z"))?.key).toBe(
      "daily:2026-12-02",
    );
  });

  test("monthly is due on the 1st", () => {
    const monthly = { ...weeklyMonday8, cadence: "monthly" as const };
    expect(
      dueReportPeriod(monthly, new Date("2026-12-01T08:00:00Z"))?.key,
    ).toBe("monthly:2026-11");
  });
});

describe("next run", () => {
  const weeklyMonday8 = {
    cadence: "weekly" as const,
    dayOfWeek: 1,
    sendHour: 8,
    timezone: "UTC",
  };

  test("waits for the next daily cron run after the send time", () => {
    expect(
      nextReportRun(
        weeklyMonday8,
        new Date("2026-11-30T07:00:00Z"),
        DAILY_CRON,
      )?.toISOString(),
    ).toBe("2026-12-01T07:00:00.000Z");
  });

  test("an hourly cron delivers at the send hour", () => {
    expect(
      nextReportRun(
        weeklyMonday8,
        new Date("2026-11-30T07:30:00Z"),
        HOURLY_CRON,
      )?.toISOString(),
    ).toBe("2026-11-30T08:00:00.000Z");
  });

  test("after a send, the next run is the following period", () => {
    expect(
      nextReportRun(
        weeklyMonday8,
        new Date("2026-12-01T07:00:01Z"),
        DAILY_CRON,
      )?.toISOString(),
    ).toBe("2026-12-08T07:00:00.000Z");
  });

  test("cron helpers", () => {
    expect(parseReportCron("0 7 * * *")).toEqual({ hourly: false, utcHour: 7 });
    expect(parseReportCron("0 * * * *")).toEqual({ hourly: true });
    expect(parseReportCron("*/5 * * * *")).toBeNull();
    expect(
      nextCronRun(new Date("2026-11-30T07:00:00Z"), DAILY_CRON).toISOString(),
    ).toBe("2026-11-30T07:00:00.000Z");
    expect(
      nextCronRun(new Date("2026-11-30T07:00:01Z"), DAILY_CRON).toISOString(),
    ).toBe("2026-12-01T07:00:00.000Z");
  });
});

function row(overrides: Partial<PortfolioProjectRow>): PortfolioProjectRow {
  return {
    slug: "web",
    name: "Northwind Web",
    organizationSlug: "northwind",
    organizationName: "Northwind",
    surface: "web",
    visitors: 120,
    previousVisitors: 100,
    events: 900,
    previousEvents: 1000,
    dailyVisitors: Array(14).fill(10),
    health: "collecting",
    lastEventAt: "2026-12-03T06:59:00Z",
    alert: null,
    topMover: { name: "checkout_started", current: 40, previous: 20 },
    latestRelease: null,
    excluded: false,
    ...overrides,
  };
}

function report(projects: PortfolioProjectRow[]): PortfolioReport {
  const included = projects.filter((project) => !project.excluded);
  return {
    cadence: "weekly",
    timezone: "UTC",
    period: {
      start: "2026-11-23T00:00:00.000Z",
      end: "2026-11-30T00:00:00.000Z",
      label: "Nov 23 – Nov 29, 2026",
    },
    previousPeriod: {
      start: "2026-11-16T00:00:00.000Z",
      end: "2026-11-23T00:00:00.000Z",
      label: "Nov 16 – Nov 22, 2026",
    },
    scope: { organizationSlug: null, name: "All projects" },
    totals: {
      visitors: included.reduce((sum, p) => sum + p.visitors, 0),
      previousVisitors: included.reduce(
        (sum, p) => sum + p.previousVisitors,
        0,
      ),
      events: included.reduce((sum, p) => sum + p.events, 0),
      previousEvents: included.reduce((sum, p) => sum + p.previousEvents, 0),
      projects: included.length,
      attention: included.filter((p) => p.alert).length,
      releases: included.filter((p) => p.latestRelease).length,
    },
    projects,
  };
}

const ALL_SECTIONS = {
  attention: true,
  movers: true,
  releases: true,
  pages: true,
};

describe("renderPortfolioReportEmail", () => {
  const data: PortfolioEmailData = {
    report: report([
      row({}),
      row({
        slug: "ledger",
        name: "Ledger <Admin>",
        health: "stopped",
        alert: { kind: "stopped", openedAt: "2026-11-28T10:00:00Z" },
        topMover: null,
      }),
      row({
        slug: "app",
        name: "Northwind App",
        latestRelease: {
          version: "v4.2.0",
          deployedAt: "2026-11-27T12:00:00Z",
        },
      }),
      row({ slug: "hidden", name: "Hidden Project", excluded: true }),
    ]),
    sections: ALL_SECTIONS,
    topPages: [
      {
        project: { name: "Northwind Web", slug: "web" },
        view: "page_view",
        rows: [{ route: "/pricing", views: 50, previousViews: 40 }],
      },
    ],
  };
  const links = {
    manageUrl: "https://logly.example/reports",
    unsubscribeUrl: "https://logly.example/api/reports/unsubscribe?token=t",
  };

  test("subject, sections, escaping and exclusions", () => {
    const email = renderPortfolioReportEmail(data, links);
    expect(email.subject).toBe(
      "Logly weekly report · All projects · Nov 23 – Nov 29, 2026",
    );
    for (const heading of [
      "Needs attention",
      "Biggest growth",
      "Top event movers",
      "Releases",
      "Top pages · Northwind Web",
      "All projects",
    ])
      expect(email.html).toContain(heading);
    expect(email.html).toContain("Ledger &lt;Admin&gt;");
    expect(email.html).not.toContain("Ledger <Admin>");
    expect(email.html).not.toContain("Hidden Project");
    expect(email.html).toContain("v4.2.0");
    expect(email.html).toContain(links.unsubscribeUrl);
    expect(email.text).toContain("Visitors: 360 (+20% vs the week before)");
    expect(email.text).toContain("Ledger <Admin>: Tracking stopped");
    expect(email.text).not.toContain("Hidden Project");
  });

  test("turned-off sections are left out", () => {
    const email = renderPortfolioReportEmail(
      {
        ...data,
        sections: {
          attention: false,
          movers: false,
          releases: false,
          pages: false,
        },
      },
      { ...links, unsubscribeUrl: null },
    );
    for (const heading of [
      "Needs attention",
      "Biggest growth",
      "Top event movers",
      "Releases",
      "Top pages",
    ])
      expect(email.html).not.toContain(heading);
    expect(email.html).toContain("All projects");
    expect(email.html).not.toContain("Unsubscribe");
  });

  test("growth needs volume and an increase", () => {
    const picked = pickGrowth([
      row({ slug: "a", name: "A", visitors: 30, previousVisitors: 10 }),
      row({ slug: "b", name: "B", visitors: 5, previousVisitors: 1 }),
      row({ slug: "c", name: "C", visitors: 90, previousVisitors: 100 }),
      row({ slug: "d", name: "D", visitors: 25, previousVisitors: 0 }),
    ]);
    expect(picked.map((p) => p.name)).toEqual(["D", "A"]);
  });
});

describe("report unsubscribe tokens", () => {
  test("round trip with a non-UUID user id", () => {
    const token = createReportUnsubscribeToken(KEY, {
      scheduleId: SCHEDULE_ID,
      userId: "user_abc.123",
    });
    expect(verifyReportUnsubscribeToken(KEY, token)).toEqual({
      scheduleId: SCHEDULE_ID,
      userId: "user_abc.123",
    });
  });

  test("forged or digest tokens are rejected", () => {
    const token = createReportUnsubscribeToken(KEY, {
      scheduleId: SCHEDULE_ID,
      userId: "u1",
    });
    expect(verifyReportUnsubscribeToken(KEY, `${token}x`)).toBeNull();
    expect(
      verifyReportUnsubscribeToken(
        unsubscribeKey("another-secret-another-secret"),
        token,
      ),
    ).toBeNull();
    expect(verifyReportUnsubscribeToken(KEY, null)).toBeNull();
    expect(
      verifyReportUnsubscribeToken(KEY, token.replace("r1.", "u1.")),
    ).toBeNull();
  });
});

function fakeStore(options: { recipients?: ReportRecipient[] } = {}) {
  const sends = new Map<
    string,
    { id: string; status: string; attempts: number }
  >();
  let loads = 0;
  const schedule: ReportJobSchedule = {
    id: SCHEDULE_ID,
    cadence: "weekly",
    dayOfWeek: 1,
    sendHour: 8,
    timezone: "UTC",
    sections: ALL_SECTIONS,
    organizationSlug: null,
    excludedProjectIds: [],
  };
  const store: ReportJobStore = {
    listSchedules: async () => [schedule],
    listRecipients: async () =>
      options.recipients ?? [
        { userId: "u1", email: "one@example.com" },
        { userId: "u2", email: "two@example.com" },
      ],
    loadReport: async () => {
      loads += 1;
      return {
        report: report([row({})]),
        sections: ALL_SECTIONS,
        topPages: [],
      };
    },
    claimSend: async (input) => {
      const key = `${input.scheduleId}|${input.periodKey}|${input.userId}`;
      const existing = sends.get(key);
      if (!existing) {
        const id = `send-${sends.size + 1}`;
        sends.set(key, { id, status: "sending", attempts: 1 });
        return id;
      }
      if (existing.status === "failed" && existing.attempts < 3) {
        existing.status = "sending";
        existing.attempts += 1;
        return existing.id;
      }
      return null;
    },
    finishSend: async (id, result) => {
      for (const send of sends.values())
        if (send.id === id)
          send.status =
            result.status === "sent"
              ? "sent"
              : result.retryable
                ? "failed"
                : "rejected";
    },
  };
  return { store, sends, loads: () => loads };
}

function fakeTransport(
  result: (message: EmailMessage) => EmailSendResult = () => ({
    status: "sent",
    id: "msg",
  }),
): EmailTransport & { sent: EmailMessage[] } {
  const sent: EmailMessage[] = [];
  return {
    enabled: true,
    sent,
    async send(message) {
      sent.push(message);
      return result(message);
    },
  };
}

describe("runReportJob", () => {
  const dueNow = new Date("2026-11-30T08:30:00Z");
  const base = {
    baseUrl: "https://logly.example",
    unsubscribeKey: KEY,
    deadline: Number.POSITIVE_INFINITY,
    maxSends: 100,
    spacingMs: 0,
  };

  test("sends once per recipient and period, even when re-run", async () => {
    const { store, loads } = fakeStore();
    const transport = fakeTransport();
    const first = await runReportJob({
      ...base,
      now: dueNow,
      store,
      transport,
    });
    expect(first).toMatchObject({ sent: 2, failed: 0, schedules: 1 });
    expect(transport.sent.map((m) => m.to)).toEqual([
      "one@example.com",
      "two@example.com",
    ]);
    expect(transport.sent[0]?.headers?.["List-Unsubscribe"]).toContain(
      "/api/reports/unsubscribe?token=r1.",
    );
    expect(transport.sent[0]?.idempotencyKey).toBe("logly-report-send-1");
    expect(loads()).toBe(1);
    const second = await runReportJob({
      ...base,
      now: dueNow,
      store,
      transport,
    });
    expect(second.sent).toBe(0);
    expect(transport.sent).toHaveLength(2);
  });

  test("retries a retryable failure on the next run", async () => {
    const { store } = fakeStore({
      recipients: [{ userId: "u1", email: "one@example.com" }],
    });
    let calls = 0;
    const transport = fakeTransport(() =>
      ++calls === 1
        ? { status: "failed", error: "timeout", retryable: true }
        : { status: "sent", id: "ok" },
    );
    expect(
      (await runReportJob({ ...base, now: dueNow, store, transport })).failed,
    ).toBe(1);
    expect(
      (await runReportJob({ ...base, now: dueNow, store, transport })).sent,
    ).toBe(1);
  });

  test("nothing is loaded or sent when no period is due", async () => {
    const { store, loads } = fakeStore();
    const transport = fakeTransport();
    const summary = await runReportJob({
      ...base,
      now: new Date("2026-12-03T08:30:00Z"),
      store,
      transport,
    });
    expect(summary).toMatchObject({ sent: 0, schedules: 0 });
    expect(loads()).toBe(0);
  });

  test("respects the send cap and the deadline", async () => {
    const capped = fakeStore();
    const cappedSummary = await runReportJob({
      ...base,
      maxSends: 1,
      now: dueNow,
      store: capped.store,
      transport: fakeTransport(),
    });
    expect(cappedSummary).toMatchObject({ sent: 1, truncated: true });
    const late = fakeStore();
    const lateSummary = await runReportJob({
      ...base,
      deadline: 0,
      clock: () => 1,
      now: dueNow,
      store: late.store,
      transport: fakeTransport(),
    });
    expect(lateSummary).toMatchObject({ sent: 0, truncated: true });
  });

  test("a disabled transport sends nothing", async () => {
    const { store, loads } = fakeStore();
    const summary = await runReportJob({
      ...base,
      now: dueNow,
      store,
      transport: {
        enabled: false,
        reason: "off",
        send: async () => ({
          status: "failed",
          error: "off",
          retryable: false,
        }),
      },
    });
    expect(summary).toMatchObject({ status: "disabled", reason: "off" });
    expect(loads()).toBe(0);
  });
});
