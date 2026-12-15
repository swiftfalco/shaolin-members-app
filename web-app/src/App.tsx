import skfLogo from "./assets/skf-logo.png";

import { useEffect, useState } from "react";
import "./App.css";

import { getMyMemberDetails } from "./Services/memberService";

import { useMsal } from "@azure/msal-react";

import {
  BrowserRouter,
  Routes,
  Route,
} from "react-router-dom";

import Dashboard from "./pages/Dashboard";
import Reviews from "./pages/reviews";
import MemberDetails from "./pages/memberDetails";

function App() {
  const { accounts, instance } = useMsal();

  const isAuthenticated = accounts.length > 0;

  const currentAccountId =
    accounts[0]?.homeAccountId || "";

  const [isAuthorized, setIsAuthorized] =
    useState<boolean | null>(null);

  useEffect(() => {
    if (
      !instance.getActiveAccount() &&
      accounts.length > 0
    ) {
      instance.setActiveAccount(accounts[0]);
    }
  }, [accounts, instance]);

  useEffect(() => {
    let cancelled = false;

    if (!isAuthenticated) {
      setIsAuthorized(null);
      return;
    }

    setIsAuthorized(null);

    async function validateMember() {
      try {
        const memberData =
          await getMyMemberDetails(instance);

        if (cancelled) return;

        const authorised =
          memberData !== null &&
          typeof memberData === "object" &&
          typeof memberData.FirstName === "string" &&
          typeof memberData.LastName === "string";

        setIsAuthorized(authorised);

      } catch (error) {
        console.error(
          "Member authorisation failed:",
          error
        );

        if (!cancelled) {
          setIsAuthorized(false);
        }
      }
    }

    validateMember();

    return () => {
      cancelled = true;
    };
  }, [currentAccountId, isAuthenticated, instance]);

  if (!isAuthenticated) {
    return (
      <div className="login-container">

        <img
          className="login-logo"
          src={skfLogo}
          alt="Shaolin Kung Fu Academy Logo"
        />

        <h2>
          Sign in to access the Member's Dashboard
        </h2>

        <button
          className="review-button"
          onClick={() =>
            instance.loginRedirect({
              scopes: [
                "openid",
                "profile",
                "email",
              ],
            })
          }
        >
          Sign In
        </button>

      </div>
    );
  }

  if (isAuthorized === null) {
    return (
      <div className="instructor-container">

        <h1>
          Shaolin Kung Fu Academy
        </h1>

        <p>Checking your membership...</p>

      </div>
    );
  }

  if (isAuthorized === false) {
    return (
      <div className="instructor-container">

        <h1>
          Shaolin Kung Fu Academy Member's Dashboard
        </h1>

        <p>
          Your account could not be authorised
          to access this application.
        </p>

        <p>
          {accounts[0]?.username}
        </p>

        <button
          onClick={() =>
            instance.logoutRedirect()
          }
        >
          Sign Out
        </button>

      </div>
    );
  }

  return (
    <BrowserRouter>

      <div className="instructor-container">

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "20px",
            gap: "15px",
            flexWrap: "wrap",
          }}
        >

          <h1>
            Shaolin Kung Fu Academy Member's Dashboard
          </h1>

          <div>

            <span>
              {accounts[0]?.username}
            </span>

            <button
              onClick={() =>
                instance.logoutRedirect()
              }
              style={{
                marginLeft: "10px",
              }}
            >
              Sign Out
            </button>

          </div>

        </div>

        <Routes>

          <Route
            path="/"
            element={<Dashboard />}
          />

          <Route
            path="/reviews"
            element={<Reviews />}
          />

          <Route
            path="/memberDetails"
            element={<MemberDetails />}
          />

        </Routes>

      </div>

    </BrowserRouter>
  );
}

export default App;