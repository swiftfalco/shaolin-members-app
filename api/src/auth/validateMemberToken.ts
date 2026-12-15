import { HttpRequest } from "@azure/functions";

import {
  createRemoteJWKSet,
  jwtVerify,
  JWTPayload,
} from "jose";

const ISSUER =
  "https://4d93244f-08b1-40da-8d66-6587137cf091.ciamlogin.com/4d93244f-08b1-40da-8d66-6587137cf091/v2.0";

const JWKS_URI =
  "https://skfinstructor.ciamlogin.com/4d93244f-08b1-40da-8d66-6587137cf091/discovery/v2.0/keys";

const API_CLIENT_ID =
  "e64195fc-d123-4492-95ce-13909a1a20ce";

const REQUIRED_SCOPE = "MemberDetails.ReadWrite";

const JWKS = createRemoteJWKSet(new URL(JWKS_URI));

export interface AuthenticatedMember {
  userId: string;
  email?: string;
}

export async function validateMemberToken(
  request: HttpRequest
): Promise<AuthenticatedMember> {

const authorization =
  request.headers.get("x-member-access-token");

  if (!authorization?.startsWith("Bearer ")) {
    throw new Error("Missing authentication token.");
  }

  const token = authorization.substring(7).trim();
const tokenParts = token.split(".");

let receivedAlgorithm = "INVALID_TOKEN";

if (tokenParts.length === 3) {
  try {
    const header = JSON.parse(
      Buffer.from(tokenParts[0], "base64url").toString("utf8")
    );

    receivedAlgorithm =
      typeof header.alg === "string"
        ? header.alg
        : "MISSING_ALGORITHM";

  } catch {
    receivedAlgorithm = "INVALID_HEADER";
  }
}
  if (!token) {
    throw new Error("Empty authentication token.");
  }

let payload: JWTPayload;

try {
  const result = await jwtVerify(token, JWKS, {
    issuer: ISSUER,
    audience: API_CLIENT_ID,
    algorithms: ["RS256"],
  });

  payload = result.payload;

} catch (error) {
  const code =
    error instanceof Error && "code" in error
      ? String(error.code)
      : "UNKNOWN";

  console.error("JWT verification failed:", code);

  throw new Error(
  `JWT_DIAGNOSTIC:${code}:${receivedAlgorithm}`
);
}

  const scopes =
    typeof payload.scp === "string"
      ? payload.scp.split(" ")
      : [];

  if (!scopes.includes(REQUIRED_SCOPE)) {
    throw new Error("Insufficient API permissions.");
  }

  const userId = payload.oid;

  if (typeof userId !== "string" || !userId) {
    throw new Error("Missing authenticated user ID.");
  }

  const email =
    typeof payload.email === "string"
      ? payload.email
      : undefined;

  return {
    userId,
    email,
  };
}