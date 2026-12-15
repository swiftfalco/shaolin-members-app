import type { IPublicClientApplication } from "@azure/msal-browser";
import { memberApiScopes } from "../authConfig";

const API_BASE = import.meta.env.DEV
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

export async function getMembers(
  msalInstance: IPublicClientApplication
) {
  const token = await getAccessToken(msalInstance);

  const response = await fetch(
    `${API_BASE}/api/getMembers`,
    {
      headers: {
        "X-Member-Access-Token": `Bearer ${token}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error("Failed to retrieve member details.");
  }

  return response.json();
}

export async function saveMemberDetails(
  msalInstance: IPublicClientApplication,
  member: any
) {
  const token = await getAccessToken(msalInstance);

  const response = await fetch(
    `${API_BASE}/api/saveMemberDetails`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
         "X-Member-Access-Token": `Bearer ${token}`,
      },
      body: JSON.stringify(member),
    }
  );

  if (!response.ok) {
    throw new Error("Failed to save member details.");
  }

  return response.json();
}

export async function getMyMemberDetails(
  msalInstance: IPublicClientApplication
) {
  const token = await getAccessToken(msalInstance);

  const response = await fetch(
    `${API_BASE}/api/getMyMemberDetails`,
    {
      headers: {
         "X-Member-Access-Token": `Bearer ${token}`,
      },
    }
  );

  if (!response.ok) {
    throw new Error(
      `Failed to retrieve member details: ${response.status}`
    );
  }

  return response.json();
}