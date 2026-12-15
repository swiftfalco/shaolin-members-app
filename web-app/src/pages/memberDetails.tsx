import { useEffect, useState } from "react";
import { useMsal } from "@azure/msal-react";
import "../App.css";

import {
  getMyMemberDetails,
  saveMemberDetails,
} from "../Services/memberService";

type Member = {
  FirstName: string;
  LastName: string;
  StreetAddress: string;
  Email: string;
  Mobile: string;
  EmergencyContactName: string;
  EmergencyContactPhone: string;
  EmergencyContactRelationship: string;
};

type EditableField =
  | "StreetAddress"
  | "Email"
  | "Mobile"
  | "EmergencyContactName"
  | "EmergencyContactPhone"
  | "EmergencyContactRelationship";

function MemberDetails() {
  const { accounts, instance } = useMsal();

  const [member, setMember] = useState<Member | null>(null);
  const [editableMember, setEditableMember] =
    useState<Member | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [saveMessage, setSaveMessage] = useState("");

  const currentUser =
    accounts[0]?.homeAccountId || "";

  useEffect(() => {
    let cancelled = false;

    async function loadMember() {
      setIsLoading(true);
      setErrorMessage("");
      setSaveMessage("");
      setMember(null);
      setEditableMember(null);

      try {
        const data = await getMyMemberDetails(instance);

        if (cancelled) return;

        const memberData: Member = {
          FirstName: data.FirstName || "",
          LastName: data.LastName || "",
          StreetAddress: data.StreetAddress || "",
          Email: data.Email || "",
          Mobile: data.Mobile || "",
          EmergencyContactName:
            data.EmergencyContactName || "",
          EmergencyContactPhone:
            data.EmergencyContactPhone || "",
          EmergencyContactRelationship:
            data.EmergencyContactRelationship || "",
        };

        setMember(memberData);
        setEditableMember({ ...memberData });

      } catch (error) {
        console.error("Failed to load member details:", error);

        if (!cancelled) {
          setErrorMessage(
            "Unable to load your member details. " +
            "Please check your account or try again."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    if (currentUser) {
      loadMember();
    } else {
      setIsLoading(false);
      setErrorMessage("No signed-in account found.");
    }

    return () => {
      cancelled = true;
    };
  }, [currentUser, instance]);

  function updateField(
    field: EditableField,
    value: string
  ) {
    setEditableMember((previous) => {
      if (!previous) return previous;

      return {
        ...previous,
        [field]: value,
      };
    });

    setSaveMessage("");
  }

  async function handleSaveDetails() {
    if (!editableMember || isSaving) return;

    setIsSaving(true);
    setSaveMessage("");
    setErrorMessage("");

    try {
      const updates = {
        StreetAddress: editableMember.StreetAddress,
        Email: editableMember.Email,
        Mobile: editableMember.Mobile,
        EmergencyContactName:
          editableMember.EmergencyContactName,
        EmergencyContactPhone:
          editableMember.EmergencyContactPhone,
        EmergencyContactRelationship:
          editableMember.EmergencyContactRelationship,
      };

      await saveMemberDetails(instance, updates);

      setMember({ ...editableMember });

      setSaveMessage(
        "Your member details have been saved successfully."
      );

    } catch (error) {
      console.error("Failed to save member details:", error);

      setErrorMessage(
        "Unable to save your details. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return (
      <div className="member-details-container">
        <div className="member-details-card">
          <h2>My Member Information</h2>
          <p>Loading your details...</p>
        </div>
      </div>
    );
  }

  if (!member || !editableMember) {
    return (
      <div className="member-details-container">
        <div className="member-details-card">
          <h2>My Member Information</h2>
          <p role="alert">{errorMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="member-details-container">

      <h2>My Member Information</h2>

      <div className="member-details-card">

        <h3>
          {member.FirstName} {member.LastName}
        </h3>

        <p>
          You can update your contact and emergency
          contact information below.
        </p>

        <h3>Contact Details</h3>

        <label htmlFor="member-address">
          Street Address
        </label>

        <input
          id="member-address"
          type="text"
          value={editableMember.StreetAddress}
          onChange={(e) =>
            updateField("StreetAddress", e.target.value)
          }
        />

        <label htmlFor="member-email">
          Email Address
        </label>

        <input
          id="member-email"
          type="email"
          value={editableMember.Email}
          onChange={(e) =>
            updateField("Email", e.target.value)
          }
        />

        <label htmlFor="member-mobile">
          Mobile Number
        </label>

        <input
          id="member-mobile"
          type="tel"
          value={editableMember.Mobile}
          onChange={(e) =>
            updateField("Mobile", e.target.value)
          }
        />

        <h3>Emergency Contact</h3>

        <label htmlFor="emergency-name">
          Emergency Contact Name
        </label>

        <input
          id="emergency-name"
          type="text"
          value={editableMember.EmergencyContactName}
          onChange={(e) =>
            updateField(
              "EmergencyContactName",
              e.target.value
            )
          }
        />

        <label htmlFor="emergency-phone">
          Emergency Contact Phone
        </label>

        <input
          id="emergency-phone"
          type="tel"
          value={editableMember.EmergencyContactPhone}
          onChange={(e) =>
            updateField(
              "EmergencyContactPhone",
              e.target.value
            )
          }
        />

        <label htmlFor="emergency-relationship">
          Relationship
        </label>

        <input
          id="emergency-relationship"
          type="text"
          value={
            editableMember.EmergencyContactRelationship
          }
          onChange={(e) =>
            updateField(
              "EmergencyContactRelationship",
              e.target.value
            )
          }
        />

        <button
          type="button"
          className="save-button"
          onClick={handleSaveDetails}
          disabled={isSaving}
        >
          {isSaving ? "Saving..." : "Save My Details"}
        </button>

        {saveMessage && (
          <p className="save-message" role="status">
            {saveMessage}
          </p>
        )}

        {errorMessage && (
          <p role="alert">{errorMessage}</p>
        )}

      </div>
    </div>
  );
}

export default MemberDetails;