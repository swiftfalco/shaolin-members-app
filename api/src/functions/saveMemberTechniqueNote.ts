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

export async function saveMemberTechniqueNote(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {

  // Authenticate the member.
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
          error: "Invalid request.",
        },
      };
    }

    const input = body as Record<string, unknown>;

    const techniqueId = input.techniqueId;
    const notes = input.notes;

    if (
      typeof techniqueId !== "string" ||
      !techniqueId.trim() ||
      techniqueId.length > 200 ||
      techniqueId.includes('"')
    ) {
      return {
        status: 400,
        jsonBody: {
          error: "Invalid technique ID.",
        },
      };
    }

    if (
      typeof notes !== "string" ||
      notes.length > 10000
    ) {
      return {
        status: 400,
        jsonBody: {
          error: "Invalid notes.",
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

    const techniquesClient = new TableClient(
      baseUrl,
      "Techniques",
      credential
    );

    // Identify the member using their verified Entra ID.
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
      context.error("Duplicate member identity mapping.");

      return {
        status: 409,
        jsonBody: {
          error: "Member account configuration error.",
        },
      };
    }

    // Verify that the technique exists.
    const techniqueMatches: any[] = [];

    for await (
      const technique of techniquesClient.listEntities()
    ) {
      if (technique.rowKey === techniqueId) {
        techniqueMatches.push(technique);
      }
    }

    if (techniqueMatches.length === 0) {
      return {
        status: 404,
        jsonBody: {
          error: "Technique not found.",
        },
      };
    }

    // The member ID comes from trusted storage,
    // never from the browser.
    const memberId = String(
      matches[0].rowKey
    ).replace(/"/g, "");

    await notesClient.upsertEntity(
      {
        partitionKey: memberId,
        rowKey: techniqueId,
        Notes: notes,
      },
      "Merge"
    );

    return {
      status: 200,
      jsonBody: {
        success: true,
      },
    };

  } catch (error) {
    context.error(
      "Failed to save member technique note:",
      error
    );

    return {
      status: 500,
      jsonBody: {
        error: "Unable to save technique note.",
      },
    };
  }
}

app.http("saveMemberTechniqueNote", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: saveMemberTechniqueNote,
});