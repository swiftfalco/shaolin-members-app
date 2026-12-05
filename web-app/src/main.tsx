import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";

import App from "./App";
import "./index.css";

import {
  PublicClientApplication,
} from "@azure/msal-browser";

import {
  MsalProvider,
} from "@azure/msal-react";

import { msalConfig } from "./authConfig";

registerSW({immediate: true,});

const msalInstance =
  new PublicClientApplication(msalConfig);

msalInstance.initialize().then(() => {
  createRoot(
    document.getElementById("root")!
  ).render(
    <StrictMode>
      <MsalProvider
        instance={msalInstance}
      >
        <App />
      </MsalProvider>
    </StrictMode>
  );
});