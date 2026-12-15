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

const editableFields = [
  "StreetAddress",
  "Email",
  "Mobile",
  "EmergencyContactName",
  "EmergencyContactPhone",
  "EmergencyContactRelationship",
] as const;

export async function saveMemberDetails(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {

  // Authenticate before accessing member data.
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
    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return {
        status: 400,
        jsonBody: {
          error: "Invalid member details.",
        },
      };
    }

    const input = body as Record<string, unknown>;

    const updates: Record<string, string> = {};

    for (const field of editableFields) {
      if (Object.prototype.hasOwnProperty.call(input, field)) {
        const value = input[field];

        if (
          typeof value !== "string" ||
          value.length > 500
        ) {
          return {
            status: 400,
            jsonBody: {
              error: `Invalid value for ${field}.`,
            },
          };
        }

        updates[field] = value.trim();
      }
    }

    if (Object.keys(updates).length === 0) {
      return {
        status: 400,
        jsonBody: {
          error: "No editable fields supplied.",
        },
      };
    }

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

    // Locate the member using their verified Entra identity.
    const matches: any[] = [];

    for await (const member of client.listEntities()) {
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
      context.error("Duplicate member identity mapping.");

      return {
        status: 409,
        jsonBody: {
          error: "Member account configuration error.",
        },
      };
    }

    const member = matches[0];

    // Re-read the exact entity before updating it.
    const current = await client.getEntity(
      member.partitionKey,
      member.rowKey
    );

    if (
      current.EntraObjectId !== authenticatedMember.userId
    ) {
      return {
        status: 403,
        jsonBody: {
          error: "Access denied.",
        },
      };
    }

    // Only update approved contact fields.
    const updatedEntity = {
      partitionKey: current.partitionKey,
      rowKey: current.rowKey,
      ...updates,
    };

    // Merge preserves existing membership and grading fields.
    await client.updateEntity(
      updatedEntity,
      "Merge",
      {
        etag: current.etag,
      }
    );

    return {
      status: 200,
      jsonBody: {
        message: "Member details saved successfully.",
      },
    };

  } catch (error: any) {
    context.error("Failed to save member details:", error);

    if (error?.statusCode === 412) {
      return {
        status: 409,
        jsonBody: {
          error: "Member details changed. Reload and try again.",
        },
      };
    }

    return {
      status: 500,
      jsonBody: {
        error: "Unable to save member details.",
      },
    };
  }
}

app.http("saveMemberDetails", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: saveMemberDetails,
});