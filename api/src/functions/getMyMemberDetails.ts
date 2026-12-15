import {
  app,
  HttpRequest,
  HttpResponseInit,
  InvocationContext,
} from "@azure/functions";

import {
  TableClient,
  AzureNamedKeyCredential,
} from "@azure/data-tables";

import {
  validateMemberToken,
} from "../auth/validateMemberToken";

export async function getMyMemberDetails(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {

let authenticatedMember;

try {
  authenticatedMember = await validateMemberToken(request);
} catch (error) {
  const message =
    error instanceof Error ? error.message : "";

  const diagnostic =
    message.startsWith("JWT_DIAGNOSTIC:")
      ? message.substring("JWT_DIAGNOSTIC:".length)
      : message === "Insufficient API permissions."
      ? "SCOPE_FAILURE"
      : message === "Missing authenticated user ID."
      ? "USER_ID_MISSING"
      : "OTHER_AUTH_FAILURE";

  return {
    status: 401,
    jsonBody: {
      error: "Authentication failed.",
      diagnostic,
    },
  };
}
try {

    const account = process.env.STORAGE_ACCOUNT;
    const key = process.env.STORAGE_KEY;

    if (!account || !key) {
      context.error("Storage configuration is missing.");

      return {
        status: 500,
        jsonBody: {
          error: "Server configuration error.",
        },
      };
    }

    const credential = new AzureNamedKeyCredential(
      account,
      key
    );

    const client = new TableClient(
      `https://${account}.table.core.windows.net`,
      "Members",
      credential
    );

    // Find the record belonging to the authenticated user
    const matchingMembers: any[] = [];

    for await (const member of client.listEntities()) {
      if (
        member.EntraObjectId === authenticatedMember.userId
      ) {
        matchingMembers.push(member);
      }
    }

    if (matchingMembers.length === 0) {
      return {
        status: 404,
        jsonBody: {
          error: "No member record found for this account.",
        },
      };
    }

    // Refuse ambiguous identity mappings
    if (matchingMembers.length > 1) {
      context.error("Duplicate EntraObjectId mapping detected.");

      return {
        status: 409,
        jsonBody: {
          error: "Member account configuration error.",
        },
      };
    }

    const member = matchingMembers[0];

    // Return only the information needed by the member
    return {
      status: 200,
      jsonBody: {
        FirstName: member.FirstName,
        LastName: member.LastName,
        StreetAddress: member.StreetAddress,
        Email: member.Email,
        Mobile: member.Mobile,
        EmergencyContactName: member.EmergencyContactName,
        EmergencyContactPhone: member.EmergencyContactPhone,
        EmergencyContactRelationship:
          member.EmergencyContactRelationship,
      },
    };

} catch (error) {
  context.error("Member details request failed:", error);

  return {
    status: 500,
    jsonBody: {
      error: "Member details request failed.",
    },
  };
}
}

app.http("getMyMemberDetails", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: getMyMemberDetails,
});