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

export async function getMemberTechniques(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {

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

    const techniquesClient = new TableClient(
      baseUrl,
      "Techniques",
      credential
    );

    const reviewsClient = new TableClient(
      baseUrl,
      "StudentReviews",
      credential
    );

    // Find the member using their verified Entra identity.
    const matches: any[] = [];

    for await (const member of membersClient.listEntities()) {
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

    // Member ID comes from Azure Table Storage,
    // never from the browser.
    const memberId = String(matches[0].rowKey)
      .replace(/"/g, "");

    const techniques: any[] = [];

    for await (
      const technique of techniquesClient.listEntities()
    ) {
      techniques.push(technique);
    }

    const reviewedIds: string[] = [];

    // Only retrieve reviews belonging to this member.
    for await (
      const review of reviewsClient.listEntities()
    ) {
      const partitionKey = String(
        review.partitionKey
      ).replace(/"/g, "");

      const rowKey = String(
        review.rowKey
      ).replace(/"/g, "");

      if (partitionKey === memberId) {
        reviewedIds.push(rowKey);
      }
    }

    const reviewed = techniques.filter((technique) => {
      const techniqueId = String(
        technique.rowKey
      ).replace(/"/g, "");

      return reviewedIds.includes(techniqueId);
    });

    const outstanding = techniques.filter((technique) => {
      const techniqueId = String(
        technique.rowKey
      ).replace(/"/g, "");

      return !reviewedIds.includes(techniqueId);
    });

    return {
      status: 200,
      jsonBody: {
        reviewedIds,
        reviewed,
        outstanding,
      },
    };

  } catch (error) {
    context.error(
      "Failed to retrieve member techniques:",
      error
    );

    return {
      status: 500,
      jsonBody: {
        error: "Unable to retrieve member techniques.",
      },
    };
  }
}

app.http("getMemberTechniques", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: getMemberTechniques,
});