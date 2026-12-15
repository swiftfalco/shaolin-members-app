import type { IPublicClientApplication } from "@azure/msal-browser";

import { memberApiScopes } from "../authConfig";

const API_BASE =
  import.meta.env.DEV
    ? "http://localhost:7071"
    : "";

export async function getMemberTechniques(
  msalInstance: IPublicClientApplication
) {
  const account =
    msalInstance.getActiveAccount() ??
    msalInstance.getAllAccounts()[0];

  if (!account) {
    throw new Error("No signed-in account found.");
  }

  const tokenResponse =
    await msalInstance.acquireTokenSilent({
      scopes: memberApiScopes,
      account,
    });

  const response = await fetch(
    `${API_BASE}/api/getMemberTechniques`,
    {
      method: "GET",
      headers: {
        "X-Member-Access-Token": `Bearer ${tokenResponse.accessToken}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error(
      `Failed to retrieve member techniques: ${response.status}`
    );
  }

  return response.json();
}