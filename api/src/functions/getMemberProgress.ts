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

export async function getMemberProgress(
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

    const sashClient = new TableClient(
      baseUrl,
      "SashLevels",
      credential
    );

    // Find the member using their verified Entra Object ID.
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
    // Never trust a member ID supplied by the browser.
    const memberId = String(
      matches[0].rowKey
    ).replace(/"/g, "");

    const reviewedIds = new Set<string>();

    // Find reviewed techniques belonging to this member.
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
        reviewedIds.add(rowKey);
      }
    }

    // Calculate current points.
    let currentPoints = 0;

    for await (
      const technique of techniquesClient.listEntities()
    ) {
      const techniqueId = String(
        technique.rowKey
      ).replace(/"/g, "");

      if (reviewedIds.has(techniqueId)) {
        const points = Number(
          String(
            technique.Points ?? 0
          ).replace(/"/g, "")
        );

        if (Number.isFinite(points)) {
          currentPoints += points;
        }
      }
    }

    // Load sash levels.
    const sashLevels: {
      sash: string;
      minPoints: number;
    }[] = [];

    for await (
      const sash of sashClient.listEntities()
    ) {
      const minPoints = Number(
        String(
          sash.MinPoints ?? 0
        ).replace(/"/g, "")
      );

      if (!Number.isFinite(minPoints)) {
        continue;
      }

      sashLevels.push({
        sash: String(
          sash.rowKey
        ).replace(/"/g, ""),
        minPoints,
      });
    }

    sashLevels.sort(
      (a, b) => a.minPoints - b.minPoints
    );

    // Preserve existing sash calculations.
    let currentSash = "Grey";
    let nextSash = "Black";
    let pointsNeeded = 0;

    for (let i = 0; i < sashLevels.length; i++) {
      const sash = sashLevels[i];

      if (currentPoints >= sash.minPoints) {
        currentSash = sash.sash;

        if (i < sashLevels.length - 1) {
          nextSash = sashLevels[i + 1].sash;

          pointsNeeded =
            sashLevels[i + 1].minPoints -
            currentPoints;
        } else {
          nextSash = "Black";
          pointsNeeded = 0;
        }
      }
    }

    return {
      status: 200,
      jsonBody: {
        currentPoints,
        currentSash,
        nextSash,
        pointsNeeded,
      },
    };

  } catch (error) {
    context.error(
      "Failed to retrieve member progress:",
      error
    );

    return {
      status: 500,
      jsonBody: {
        error: "Unable to retrieve member progress.",
      },
    };
  }
}

app.http("getMemberProgress", {
  methods: ["GET"],
  authLevel: "anonymous",
  handler: getMemberProgress,
});