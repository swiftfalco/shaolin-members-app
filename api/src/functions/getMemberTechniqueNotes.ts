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

export async function getMemberTechniqueNotes(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {

  // Validate the signed-in member.
  let authenticatedMember;

  try {
    authenticatedMember = await validateMemberToken(request);
  } catch {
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

    const baseUrl =
      `https://${account}.table.core.windows.net`;

    const membersClient = new TableClient(
      baseUrl,
      "Members",
      credential
    );

    const notesClient = new TableClient(
      baseUrl,
      "MemberTechniqueNotes",
      credential
    );

    // Find the member using their verified Entra identity.
    const matches: any[] = [];

    for await (
      const member of membersClient.listEntities()
    ) {
      if (
        member.EntraObjectId === authenticatedMember.userId
      ) {
        matches.push(member);
      }
    }

    if (matches.length === 0) {
      return {
        status: 404,
        jsonBody: {
          error: "Member record not found.",
        },
      };
    }

    if (matches.length !== 1) {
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

    // Use the member ID from Azure Table Storage.
    // Never accept a member ID from the browser.
    const memberId = String(
      matches[0].rowKey
    ).replace(/"/g, "");

    const notes: {
      techniqueId: string;
      notes: string;
    }[] = [];

    // Retrieve only notes belonging to this member.
    for await (
      const entity of notesClient.listEntities()
    ) {
      const partitionKey = String(
        entity.partitionKey
      ).replace(/"/g, "");

      if (partitionKey === memberId) {
        notes.push({
          techniqueId: String(
            entity.rowKey
          ).replace(/"/g, ""),

          notes: String(
            entity.Notes ?? ""
          ),
        });
      }
    }

    return {
      status: 200,
      jsonBody: notes,
    };

  } catch (error) {
    context.error(
      "Failed to retrieve member technique notes:",
      error
    );

    return {
      status: 500,
      jsonBody: {
        error: "Unable to retrieve technique notes.",
      },
    };
  }
}

app.http("getMemberTechniqueNotes", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: getMemberTechniqueNotes,
});