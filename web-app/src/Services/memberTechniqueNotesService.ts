import type { IPublicClientApplication } from "@azure/msal-browser";

import { memberApiScopes } from "../authConfig";

const API_BASE =
  import.meta.env.DEV
    ? "http://localhost:7071"
    : "";

async function getAccessToken(
  msalInstance: IPublicClientApplication
): Promise<string> {
  const account =
    msalInstance.getActiveAccount() ??
    msalInstance.getAllAccounts()[0];

  if (!account) {
    throw new Error("No signed-in account found.");
  }

  const response = await msalInstance.acquireTokenSilent({
    scopes: memberApiScopes,
    account,
  });

  return response.accessToken;
}

export async function getMemberTechniqueNotes(
  msalInstance: IPublicClientApplication
) {
  const token = await getAccessToken(msalInstance);

  const response = await fetch(
    `${API_BASE}/api/getMemberTechniqueNotes`,
    {
      method: "GET",
      headers: {
        "X-Member-Access-Token": `Bearer ${token}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error(
      `Failed to retrieve technique notes: ${response.status}`
    );
  }

  return response.json();
}

export async function saveMemberTechniqueNote(
  msalInstance: IPublicClientApplication,
  techniqueId: string,
  notes: string
) {
  const token = await getAccessToken(msalInstance);

  const response = await fetch(
    `${API_BASE}/api/saveMemberTechniqueNote`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Member-Access-Token": `Bearer ${token}`,
      },
      body: JSON.stringify({
        techniqueId,
        notes,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      `Failed to save technique note: ${response.status}`
    );
  }

  return response.json();
}