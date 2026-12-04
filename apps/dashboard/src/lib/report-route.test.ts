import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  createReportUnsubscribeToken,
  unsubscribeKey,
  verifyReportUnsubscribeToken,
} from "@logly/email";
import type { ReportSchedule, ReportSettingsResponse } from "@logly/utils";
import {
  handleGetReportSettings,
  handlePortfolioReport,
  handleReportHistory,
  handleReportPreview,
  handleReportUnsubscribe,
  handleTestReport,
  handleUpdateReportSettings,
  parseReportScopeQuery,
  parseReportUpdate,
} from "./report-route";
import { REPORT_CRON_SCHEDULE } from "./report-service";

const ORIGIN = "https://logly.example";
const ADMIN = { id: "admin-1", role: "admin", email: "admin@example.com" };
const VIEWER = { id: "user-1", role: "user", email: "user@example.com" };
const KEY = unsubscribeKey("test-secret-test-secret-test-secret");
const SCHEDULE_ID = "33333333-3333-4333-8333-333333333333";

const schedule: ReportSchedule = {
  id: SCHEDULE_ID,
  enabled: true,
  cadence: "weekly",
  dayOfWeek: 1,
  sendHour: 8,
  timezone: "UTC",
  organizationSlug: null,
  recipientUserIds: ["admin-1"],
  sections: { attention: true, movers: true, releases: true, pages: false },
  excludedProjectSlugs: [],
  nextRunAt: "2026-12-08T07:00:00.000Z",
  updatedAt: "2026-12-04T10:00:00.000Z",
};

const put = (body: unknown, origin: string | null = ORIGIN) =>
  new Request(`${ORIGIN}/api/reports`, {
    method: "PUT",
    headers: origin ? { origin, "content-type": "application/json" } : {},
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("parseReportUpdate", () => {
  test("accepts every editable field", () => {
    const parsed = parseReportUpdate({
      enabled: true,
      cadence: "daily",
      dayOfWeek: 7,
      sendHour: 0,
      timezone: "Africa/Lagos",
      organizationSlug: "northwind",
      recipientUserIds: ["a", "b"],
      sections: { attention: false, movers: true, releases: true, pages: true },
      excludedProjectSlugs: ["ledger-admin"],
    });
    expect(parsed.ok).toBe(true);
  });

  test.each([
    [{ cadence: "hourly" }, "cadence"],
    [{ dayOfWeek: 0 }, "dayOfWeek"],
    [{ dayOfWeek: 8 }, "dayOfWeek"],
    [{ sendHour: 24 }, "sendHour"],
    [{ sendHour: 7.5 }, "sendHour"],
    [{ timezone: "Mars/Base" }, "timezone"],
    [{ organizationSlug: "Not A Slug" }, "organizationSlug"],
    [{ recipientUserIds: "admin" }, "recipientUserIds"],
    [{ recipientUserIds: Array(51).fill("x") }, "recipientUserIds"],
    [{ sections: { attention: true } }, "sections"],
    [{ excludedProjectSlugs: Array(51).fill("a") }, "excludedProjectSlugs"],
    [{ enabled: "yes" }, "enabled"],
    [{ id: SCHEDULE_ID }, "Unknown field"],
  ])("rejects %j", (body, message) => {
    const parsed = parseReportUpdate(body);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain(message);
  });

  test("null organization means every project", () => {
    const parsed = parseReportUpdate({ organizationSlug: null });
    expect(parsed).toEqual({ ok: true, changes: { organizationSlug: null } });
  });
});

describe("settings routes", () => {
  const settings: ReportSettingsResponse = {
    schedule,
    operators: [{ id: "admin-1", name: "Admin", role: "admin", isSelf: true }],
    sending: { enabled: false, reason: "Email is sent only from production" },
    cron: { schedule: REPORT_CRON_SCHEDULE, hourly: false },
  };

  test("GET fails closed for non-admins and signed-out users", async () => {
    for (const user of [null, VIEWER]) {
      const response = await handleGetReportSettings({
        getUser: async () => user,
        load: async () => settings,
      });
      expect(response.status).toBe(401);
    }
  });

  test("GET returns settings without addresses", async () => {
    const response = await handleGetReportSettings({
      getUser: async () => ADMIN,
      load: async () => settings,
    });
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).not.toContain("@example.com");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  test("PUT requires same origin and an admin", async () => {
    let saved = false;
    const save = async () => {
      saved = true;
      return { status: "saved" as const, schedule };
    };
    expect(
      (
        await handleUpdateReportSettings(put({ enabled: true }, null), {
          getUser: async () => ADMIN,
          save,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await handleUpdateReportSettings(
          put({ enabled: true }, "https://evil.example"),
          {
            getUser: async () => ADMIN,
            save,
          },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await handleUpdateReportSettings(put({ enabled: true }), {
          getUser: async () => VIEWER,
          save,
        })
      ).status,
    ).toBe(401);
    expect(saved).toBe(false);
  });

  test("PUT validates, saves and maps lookup failures", async () => {
    const ok = await handleUpdateReportSettings(put({ cadence: "monthly" }), {
      getUser: async () => ADMIN,
      save: async (changes) => {
        expect(changes).toEqual({ cadence: "monthly" });
        return {
          status: "saved",
          schedule: { ...schedule, cadence: "monthly" },
        };
      },
    });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as ReportSchedule).cadence).toBe("monthly");

    expect(
      (
        await handleUpdateReportSettings(put({ cadence: "yearly" }), {
          getUser: async () => ADMIN,
          save: async () => ({ status: "saved", schedule }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await handleUpdateReportSettings(put("x".repeat(9_000)), {
          getUser: async () => ADMIN,
          save: async () => ({ status: "saved", schedule }),
        })
      ).status,
    ).toBe(413);
    const missing = await handleUpdateReportSettings(
      put({ recipientUserIds: ["ghost"] }),
      {
        getUser: async () => ADMIN,
        save: async () => ({
          status: "recipient_not_found",
          userIds: ["ghost"],
        }),
      },
    );
    expect(missing.status).toBe(400);
    expect(await missing.json()).toMatchObject({ userIds: ["ghost"] });
  });
});

describe("read routes", () => {
  test("scope query parsing", () => {
    expect(
      parseReportScopeQuery(
        new URLSearchParams("cadence=daily&organization=all&sections=pages"),
      ),
    ).toEqual({
      ok: true,
      query: {
        cadence: "daily",
        organizationSlug: null,
        sections: {
          attention: false,
          movers: false,
          releases: false,
          pages: true,
        },
      },
    });
    expect(parseReportScopeQuery(new URLSearchParams("cadence=x")).ok).toBe(
      false,
    );
    expect(
      parseReportScopeQuery(new URLSearchParams("organization=Bad Slug")).ok,
    ).toBe(false);
  });

  test("portfolio, preview and history require an admin", async () => {
    const request = new Request(`${ORIGIN}/api/reports/portfolio`);
    expect(
      (
        await handlePortfolioReport(request, {
          getUser: async () => VIEWER,
          load: async () => null,
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await handleReportPreview(request, {
          getUser: async () => null,
          render: async () => null,
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await handleReportHistory({
          getUser: async () => VIEWER,
          load: async () => [],
        })
      ).status,
    ).toBe(401);
  });

  test("unknown organization is a 404", async () => {
    const response = await handlePortfolioReport(
      new Request(`${ORIGIN}/api/reports/portfolio?organization=ghost`),
      { getUser: async () => ADMIN, load: async () => null },
    );
    expect(response.status).toBe(404);
  });

  test("preview serves HTML with a locked-down CSP, or text", async () => {
    const email = {
      subject: "Logly weekly report",
      html: "<p>Hi</p>",
      text: "Hi",
    };
    const html = await handleReportPreview(
      new Request(`${ORIGIN}/api/reports/preview?cadence=daily`),
      {
        getUser: async () => ADMIN,
        render: async (query) => {
          expect(query.cadence).toBe("daily");
          return email;
        },
      },
    );
    expect(html.headers.get("content-type")).toContain("text/html");
    expect(html.headers.get("content-security-policy")).toContain(
      "default-src 'none'",
    );
    const text = await handleReportPreview(
      new Request(`${ORIGIN}/api/reports/preview?format=text`),
      { getUser: async () => ADMIN, render: async () => email },
    );
    expect(await text.text()).toBe("Subject: Logly weekly report\n\nHi");
  });
});

describe("test send", () => {
  const post = (origin: string | null = ORIGIN) =>
    new Request(`${ORIGIN}/api/reports/test`, {
      method: "POST",
      headers: origin ? { origin } : {},
    });

  test("refused cross-origin, for non-admins and when sending is off", async () => {
    let sent = false;
    const send = async () => {
      sent = true;
      return "sent" as const;
    };
    expect(
      (
        await handleTestReport(post(null), {
          getUser: async () => ADMIN,
          transportEnabled: true,
          send,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await handleTestReport(post(), {
          getUser: async () => VIEWER,
          transportEnabled: true,
          send,
        })
      ).status,
    ).toBe(401);
    const disabled = await handleTestReport(post(), {
      getUser: async () => ADMIN,
      transportEnabled: false,
      transportReason: "Email is sent only from the production deployment",
      send,
    });
    expect(disabled.status).toBe(409);
    expect(await disabled.json()).toMatchObject({
      reason: "Email is sent only from the production deployment",
    });
    expect(sent).toBe(false);
  });

  test("sends to the signed-in admin only", async () => {
    let to = "";
    const response = await handleTestReport(post(), {
      getUser: async () => ADMIN,
      transportEnabled: true,
      send: async (address) => {
        to = address;
        return "sent";
      },
    });
    expect(response.status).toBe(200);
    expect(to).toBe(ADMIN.email);
  });
});

describe("unsubscribe", () => {
  const token = createReportUnsubscribeToken(KEY, {
    scheduleId: SCHEDULE_ID,
    userId: "admin-1",
  });
  const dependencies = (removed: string[]) => ({
    verify: (value: string | null) => verifyReportUnsubscribeToken(KEY, value),
    remove: async (claim: { userId: string }) => {
      removed.push(claim.userId);
      return true;
    },
  });

  test("GET is inert, POST removes the recipient", async () => {
    const removed: string[] = [];
    const url = `${ORIGIN}/api/reports/unsubscribe?token=${encodeURIComponent(token)}`;
    const get = await handleReportUnsubscribe(
      new Request(url),
      dependencies(removed),
    );
    expect(get.status).toBe(200);
    expect(await get.text()).toContain('<form method="post"');
    expect(removed).toEqual([]);
    const post = await handleReportUnsubscribe(
      new Request(url, { method: "POST" }),
      dependencies(removed),
    );
    expect(post.status).toBe(200);
    expect(removed).toEqual(["admin-1"]);
  });

  test("a forged token changes nothing", async () => {
    const removed: string[] = [];
    const response = await handleReportUnsubscribe(
      new Request(`${ORIGIN}/api/reports/unsubscribe?token=${token}x`, {
        method: "POST",
      }),
      dependencies(removed),
    );
    expect(response.status).toBe(400);
    expect(removed).toEqual([]);
  });
});

test("the report cron constant matches vercel.json", () => {
  const config = JSON.parse(
    readFileSync(join(import.meta.dir, "../../../../vercel.json"), "utf8"),
  ) as { crons: Array<{ path: string; schedule: string }> };
  expect(
    config.crons.find((cron) => cron.path === "/api/cron/email")?.schedule,
  ).toBe(REPORT_CRON_SCHEDULE);
});
