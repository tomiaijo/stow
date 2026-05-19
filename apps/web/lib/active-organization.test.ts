import { describe, expect, it } from "vitest";

import {
  getActiveOrganizationContext,
  type ActiveOrganizationClient,
  type OrganizationMembershipRow,
} from "./active-organization";

describe("getActiveOrganizationContext", () => {
  it("returns the first organization membership for the verified user", async () => {
    const client = createMembershipClient([
      {
        created_at: "2026-04-10T08:00:00.000Z",
        org_id: "99999999-9999-9999-9999-999999999999",
        organizations: {
          id: "99999999-9999-9999-9999-999999999999",
          name: "Harbor Supply Co",
        },
      },
    ]);

    await expect(
      getActiveOrganizationContext(client, {
        email: "planner@harbor.example",
        id: "88888888-8888-8888-8888-888888888888",
      }),
    ).resolves.toEqual({
      orgId: "99999999-9999-9999-9999-999999999999",
      orgName: "Harbor Supply Co",
      userEmail: "planner@harbor.example",
      userId: "88888888-8888-8888-8888-888888888888",
    });
  });

  it("returns null when the signed-in user has no organization membership", async () => {
    const client = createMembershipClient([]);

    await expect(
      getActiveOrganizationContext(client, {
        email: "planner@harbor.example",
        id: "88888888-8888-8888-8888-888888888888",
      }),
    ).resolves.toBeNull();
  });
});

function createMembershipClient(rows: OrganizationMembershipRow[]): ActiveOrganizationClient {
  return {
    from(table: string) {
      expect(table).toBe("organization_members");

      return {
        select(query: string) {
          expect(query).toContain("organizations");

          return {
            eq(column: string, value: string) {
              expect(column).toBe("user_id");
              expect(value).toBe("88888888-8888-8888-8888-888888888888");

              return {
                order(columnName: string, options: { ascending: boolean }) {
                  expect(columnName).toBe("created_at");
                  expect(options).toEqual({ ascending: true });

                  return {
                    limit(count: number) {
                      expect(count).toBe(1);

                      return Promise.resolve({
                        data: rows,
                        error: null,
                      });
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };
}
