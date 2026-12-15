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

  // Authenticate the signed-in member.
  let authenticatedMember;

  try {
    authenticatedMember = await validateMemberToken(request);
  } catch (error) {
    context.warn("Member authentication failed.");

    return {
      status: 401,
      jsonBody: {
        error: "Authentication failed.",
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

    // Find the member using their verified Entra Object ID.
    const matchingMembers: any[] = [];

    for await (const member of client.listEntities()) {
      if (
        member.EntraObjectId === authenticatedMember.userId
      ) {
        matchingMembers.push(member);
      }
    }

    // No matching member record.
    if (matchingMembers.length === 0) {
      return {
        status: 404,
        jsonBody: {
          error: "No member record found for this account.",
        },
      };
    }

    // Prevent ambiguous member identity mappings.
    if (matchingMembers.length > 1) {
      context.error(
        "Duplicate EntraObjectId mapping detected."
      );

      return {
        status: 409,
        jsonBody: {
          error: "Member account configuration error.",
        },
      };
    }

    const member = matchingMembers[0];

    // Return only the signed-in member's permitted details.
    return {
      status: 200,
      jsonBody: {
        FirstName: member.FirstName,
        LastName: member.LastName,
        StreetAddress: member.StreetAddress,
        Email: member.Email,
        Mobile: member.Mobile,
        EmergencyContactName:
          member.EmergencyContactName,
        EmergencyContactPhone:
          member.EmergencyContactPhone,
        EmergencyContactRelationship:
          member.EmergencyContactRelationship,
      },
    };

  } catch (error) {
    context.error(
      "Member details request failed:",
      error
    );

    return {
      status: 500,
      jsonBody: {
        error: "Unable to retrieve member details.",
      },
    };
  }
}

app.http("getMyMemberDetails", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: getMyMemberDetails,
});