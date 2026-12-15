import { useEffect, useRef, useState } from "react";
import { useMsal } from "@azure/msal-react";
import "../App.css";

import { getMyMemberDetails } from "../Services/memberService";
import { getMemberTechniques } from "../Services/techniqueService";
import { getMemberProgress } from "../Services/progressServices";

import {
  getMemberTechniqueNotes,
  saveMemberTechniqueNote,
} from "../Services/memberTechniqueNotesService";

type Technique = {
  rowKey: string;
  Name: string;
  SashOrder?: string | number;
  DisplayOrder?: string | number;
};

type MemberInfo = {
  FirstName: string;
  LastName: string;
};

type MemberProgress = {
  currentSash: string;
  currentPoints: number;
  nextSash: string;
  pointsNeeded: number;
};

type TechniqueNote = {
  techniqueId: string;
  notes: string;
};

const sashNames: Record<string, string> = {
  "01": "Grey Sash",
  "02": "White Sash",
  "03": "Yellow Sash",
  "04": "Orange Sash",
  "05": "Blue Sash",
};

function cleanText(value: unknown): string {
  return String(value ?? "").replace(/"/g, "");
}

function sortTechniques(
  techniques: Technique[]
): Technique[] {
  return [...techniques].sort((a, b) => {
    const sashCompare =
      Number(a.SashOrder || 0) -
      Number(b.SashOrder || 0);

    if (sashCompare !== 0) {
      return sashCompare;
    }

    return (
      Number(a.DisplayOrder || 0) -
      Number(b.DisplayOrder || 0)
    );
  });
}

function Reviews() {
  const { accounts, instance } = useMsal();

  const currentAccountId =
    accounts[0]?.homeAccountId || "";

  const [member, setMember] =
    useState<MemberInfo | null>(null);

  const [outstandingTechniques, setOutstandingTechniques] =
    useState<Technique[]>([]);

  const [completedTechniques, setCompletedTechniques] =
    useState<Technique[]>([]);

  const [progress, setProgress] =
    useState<MemberProgress | null>(null);

  const [techniqueNotes, setTechniqueNotes] =
    useState<Record<string, string>>({});

  const [techniqueFilter, setTechniqueFilter] =
    useState("outstanding");

  const [isLoading, setIsLoading] =
    useState(true);

  const [errorMessage, setErrorMessage] =
    useState("");

  const [noteStatus, setNoteStatus] =
    useState<Record<string, string>>({});

  const saveTimers = useRef<
    Record<string, ReturnType<typeof setTimeout>>
  >({});

  const saveVersions = useRef<Record<string, number>>({});

  const pendingSaves = useRef<
    Record<string, Promise<void>>
  >({});

  useEffect(() => {
    let cancelled = false;

    async function loadMemberData() {
      setIsLoading(true);
      setErrorMessage("");
      setMember(null);
      setProgress(null);
      setOutstandingTechniques([]);
      setCompletedTechniques([]);
      setTechniqueNotes({});

      try {
        const memberData =
          await getMyMemberDetails(instance);

        if (cancelled) return;

        setMember({
          FirstName: memberData.FirstName || "",
          LastName: memberData.LastName || "",
        });

        const [
          techniqueData,
          progressData,
          notesData,
        ] = await Promise.all([
          getMemberTechniques(instance),
          getMemberProgress(instance),
          getMemberTechniqueNotes(instance),
        ]);

        if (cancelled) return;

        setOutstandingTechniques(
          sortTechniques(techniqueData.outstanding || [])
        );

        setCompletedTechniques(
          sortTechniques(techniqueData.reviewed || [])
        );

        setProgress(progressData);

        const notesMap: Record<string, string> = {};

        (notesData as TechniqueNote[]).forEach((note) => {
          notesMap[cleanText(note.techniqueId)] =
            note.notes || "";
        });

        setTechniqueNotes(notesMap);

      } catch (error) {
        console.error(
          "Failed to load member techniques:",
          error
        );

        if (!cancelled) {
          setErrorMessage(
            "Unable to load your techniques and notes. " +
            "Please try again."
          );
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    if (currentAccountId) {
      loadMemberData();
    } else {
      setIsLoading(false);
      setErrorMessage("No signed-in account found.");
    }

    return () => {
      cancelled = true;
    };
  }, [currentAccountId, instance]);

  useEffect(() => {
    const timers = saveTimers.current;

    return () => {
      Object.values(timers).forEach(clearTimeout);
    };
  }, []);

  function handleNoteChange(
    techniqueId: string,
    value: string
  ) {
    const id = cleanText(techniqueId);

    setTechniqueNotes((previous) => ({
      ...previous,
      [id]: value,
    }));

    const version =
      (saveVersions.current[id] || 0) + 1;

    saveVersions.current[id] = version;

    setNoteStatus((previous) => ({
      ...previous,
      [id]: "Unsaved changes",
    }));

    if (saveTimers.current[id]) {
      clearTimeout(saveTimers.current[id]);
    }

    saveTimers.current[id] = setTimeout(() => {
      const previousSave =
        pendingSaves.current[id] ??
        Promise.resolve();

      const save = previousSave
        .catch(() => {})
        .then(async () => {
          if (saveVersions.current[id] !== version) {
            return;
          }

          setNoteStatus((previous) => ({
            ...previous,
            [id]: "Saving...",
          }));

          try {
            await saveMemberTechniqueNote(
              instance,
              id,
              value
            );

            if (saveVersions.current[id] === version) {
              setNoteStatus((previous) => ({
                ...previous,
                [id]: "Saved",
              }));
            }
          } catch (error) {
            console.error(
              "Failed to save technique note:",
              error
            );

            if (saveVersions.current[id] === version) {
              setNoteStatus((previous) => ({
                ...previous,
                [id]: "Save failed. Edit to retry.",
              }));
            }
          }
        });

      pendingSaves.current[id] = save;
    }, 700);
  }

  let displayedTechniques = outstandingTechniques;

  if (techniqueFilter === "completed") {
    displayedTechniques = completedTechniques;
  }

  if (techniqueFilter === "all") {
    const uniqueTechniques = new Map<string, Technique>();

    [
      ...completedTechniques,
      ...outstandingTechniques,
    ].forEach((technique) => {
      uniqueTechniques.set(
        cleanText(technique.rowKey),
        technique
      );
    });

    displayedTechniques = sortTechniques(
      Array.from(uniqueTechniques.values())
    );
  }

  const groupedTechniques = displayedTechniques.reduce(
    (groups: Record<string, Technique[]>, technique) => {
      const sash = String(
        technique.SashOrder ?? "00"
      ).padStart(2, "0");

      if (!groups[sash]) {
        groups[sash] = [];
      }

      groups[sash].push(technique);

      return groups;
    },
    {}
  );

  const completedIds = new Set(
    completedTechniques.map((technique) =>
      cleanText(technique.rowKey)
    )
  );

  if (isLoading) {
    return (
      <div className="instructor-container">
        <h2>Techniques & Notes</h2>
        <p>Loading your techniques...</p>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="instructor-container">
        <h2>Techniques & Notes</h2>
        <p role="alert">{errorMessage}</p>
      </div>
    );
  }

  return (
    <div className="instructor-container">

      <h2>Techniques & Notes</h2>

      {member && (
        <h3>
          {cleanText(member.FirstName)}{" "}
          {cleanText(member.LastName)}
        </h3>
      )}

      {progress && (
        <div className="progress-card">

          <div className="progress-row">
            <span>
              <strong>Current Sash:</strong>{" "}
              {progress.currentSash}
            </span>

            <span>
              <strong>Current Points:</strong>{" "}
              {progress.currentPoints}
            </span>
          </div>

          <div className="progress-row">
            <span>
              <strong>Next Sash:</strong>{" "}
              {progress.nextSash}
            </span>

            <span>
              <strong>Points Needed:</strong>{" "}
              {progress.pointsNeeded}
            </span>
          </div>

        </div>
      )}

      <div className="technique-box">

        <label htmlFor="technique-filter">
          Show:
        </label>

        <select
          id="technique-filter"
          className="member-select"
          value={techniqueFilter}
          onChange={(e) =>
            setTechniqueFilter(e.target.value)
          }
        >
          <option value="outstanding">
            Outstanding Items
          </option>

          <option value="completed">
            Completed Items
          </option>

          <option value="all">
            All Items
          </option>
        </select>

        <h2>
          {techniqueFilter === "completed"
            ? "Completed Techniques"
            : techniqueFilter === "all"
            ? "All Techniques"
            : "Outstanding Techniques"}
        </h2>

        {Object.keys(groupedTechniques)
          .sort()
          .map((sash) => (
            <div
              key={sash}
              className="sash-section"
            >
              <h3>
                {sashNames[sash] || `Level ${sash}`}
              </h3>

              <ul>
                {groupedTechniques[sash].map(
                  (technique) => {
                    const techniqueId =
                      cleanText(technique.rowKey);

                    const isCompleted =
                      completedIds.has(techniqueId);

                    return (
                      <li
                        key={techniqueId}
                        className="technique-item"
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "flex-start",
                          marginBottom: "15px",
                        }}
                      >

                        <span>
                          {isCompleted ? "✓ " : ""}
                          {cleanText(technique.Name)}
                        </span>

                        <textarea
                          aria-label={
                            `Personal notes for ${cleanText(technique.Name)}`
                          }
                          placeholder="Add personal notes..."
                          rows={1}
                          maxLength={10000}
                          value={
                            techniqueNotes[techniqueId] || ""
                          }
                          style={{
                            width: "100%",
                            boxSizing: "border-box",
                            marginTop: "8px",
                            minHeight: "40px",
                            overflow: "hidden",
                            resize: "vertical",
                            background: "#0f224d",
                            color: "white",
                            border: "1px solid #2c4370",
                            borderRadius: "8px",
                            padding: "10px",
                            fontSize: "16px",
                          }}
                          onInput={(e) => {
                            e.currentTarget.style.height =
                              "auto";

                            e.currentTarget.style.height =
                              e.currentTarget.scrollHeight +
                              "px";
                          }}
                          onChange={(e) =>
                            handleNoteChange(
                              techniqueId,
                              e.target.value
                            )
                          }
                        />

                        {noteStatus[techniqueId] && (
                          <small
                            role="status"
                            style={{
                              color: "#cbd5e1",
                              marginTop: "4px",
                            }}
                          >
                            {noteStatus[techniqueId]}
                          </small>
                        )}

                      </li>
                    );
                  }
                )}
              </ul>

            </div>
          ))}

        {displayedTechniques.length === 0 && (
          <p>No techniques found.</p>
        )}

      </div>
    </div>
  );
}

export default Reviews;