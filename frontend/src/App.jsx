import "./App.css";
import { useRef, useState } from "react";
import templateUrl from "./template/bank-accounts-template (16).csv?url";
import { DataGrid, useGridApiRef } from "@mui/x-data-grid";
import Tooltip from "@mui/material/Tooltip";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContentText from "@mui/material/DialogContentText";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Stack from "@mui/material/Stack";
import MenuItem from "@mui/material/MenuItem";

function App() {
  // The ref lets the Upload button open the hidden file input.
  const fileInputRef = useRef(null);
  const gridApiRef = useGridApiRef();
  // State is remembered between renders and updated using its setter.
  const [selectedFile, setSelectedFile] = useState(null);
  const [results, setResults] = useState(null);
  const [editingRow, setEditingRow] = useState(null);
  const [rowErrors, setRowErrors] = useState([]);
  const [correctedRows, setCorrectedRows] = useState([]);
  const [draftData, setDraftData] = useState(null);
  const [isValidating, setIsValidating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [missingHeaders, setMissingHeaders] = useState([]);

  // Batch processing results are separate from validation results.
  const [batchResult, setBatchResults] = useState(null);

  // Store the selected file and reset stale results.
  function handleFileChange(event) {
    // Clear feedback from the previously selected file.
    setSelectedFile(event.target.files[0]);
    setResults(null);
    setApiError(null);
    setMissingHeaders([]);
    setBatchResults(null);
  }

  // Send the selected file to the backend for validation.
  async function handleValidate() {
    // Clear previous results and errors before validating again.
    setResults(null);
    setMissingHeaders([]);
    setApiError(null);
    setBatchResults(null);
    if (!selectedFile) return;

    setIsValidating(true);

    // The backend expects the uploaded file in a field named "file".
    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const response = await fetch("http://127.0.0.1:8000/validate", {
        method: "POST",
        body: formData,
      });
      // fetch does not throw automatically for unsuccessful HTTP responses.
      if (!response.ok) throw new Error("Request Failed");

      const data = await response.json();
      // Missing headers have a different response shape from validation results.
      if (data.valid === false) {
        setMissingHeaders(data.missing_headers);
        return;
      }
      setResults(data);
    } catch (error) {
      setApiError(error);
    } finally {
      // Reset the loading state even if the request fails.
      setIsValidating(false);
    }
  }

  async function handleRevalidateRow() {
    // Send the edited row to the backend for validation.
    const response = await fetch("http://127.0.0.1:8000/revalidate-row", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: draftData }),
    });

    if (!response.ok) throw new Error("Revalidation request failed");

    const data = await response.json();

    // Keep the dialog open and show errors if the row is still invalid.
    if (data.valid === false) {
      setRowErrors(data.errors);
      return;
    }

    // Clear old errors and identify the row that was just corrected.
    setRowErrors([]);
    const rowNumber = editingRow.row_number;

    // Save the validated row, replacing any previous correction for that row.
    setCorrectedRows((previous) => [
      ...previous.filter((row) => row.row_number !== rowNumber),
      { row_number: rowNumber, data: data.record },
    ]);

    // Close the dialog after saving the corrected row.
    setEditingRow(null);
  }

  // Submit the selected file after it passes validation.
  async function handleSubmitBatch() {
    setIsSubmitting(true);
    const formData = new FormData();
    formData.append("file", selectedFile);
    try {
      const response = await fetch("http://127.0.0.1:8000/submit-batch", {
        method: "POST",
        body: formData,
      });
      if (!response.ok) throw new Error("Request Failed");

      const data = await response.json();
      setBatchResults(data);
    } catch (error) {
      setApiError(error);
    } finally {
      // Reset the loading state even if the request fails.
      setIsSubmitting(false);
    }
  }

  // Match grid fields to CSV headers and show field-specific errors.
  const fieldNameMap = {
    account_number: "Bank Account Number (Mandatory)",
    sort_code: "Sort Code (Mandatory)",
    account_type: "Account Type (Mandatory)",
  };

  function renderValidationCell(params) {
    {
      const matchingError = results.validation.errors.find(
        (error) =>
          error.row === params.id && error.field === fieldNameMap[params.field],
      );

      if (!matchingError) return params.value;

      return (
        <Tooltip
          title={matchingError.message.replace("Value error, ", "")}
          describeChild
        >
          <span tabIndex={params.hasFocus ? 0 : -1}>
            {params.value} <span aria-hidden="true">&#9888;</span>
          </span>
        </Tooltip>
      );
    }
  }

  // Keep dialog edits in a separate draft until they are revalidated.
  function handleDraftChange(header, value) {
    setDraftData((previous) => ({ ...previous, [header]: value }));
  }

  // Define the invalid-record grid columns and row actions.
  const columns = [
    { field: "row_number", headerName: "Row", width: 100, resizable: false },
    {
      field: "customerName",
      headerName: "Customer Name",
      width: 200,
      resizable: false,
      minWidth: 150,
      valueGetter: (_, row) => row.data["Customer Name (Mandatory)"],
    },
    {
      field: "account_type",
      headerName: "Account Type",
      valueGetter: (_, row) => row.data["Account Type (Mandatory)"],
      width: 150,
      resizable: false,
      renderCell: renderValidationCell,
    },
    {
      field: "sort_code",
      headerName: "Sort Code",
      valueGetter: (_, row) => row.data["Sort Code (Mandatory)"],
      editable: true,
      width: 160,
      resizable: false,
      renderCell: renderValidationCell,
    },
    {
      field: "account_number",
      headerName: "Account Number",
      valueGetter: (_, row) => row.data["Bank Account Number (Mandatory)"],
      editable: true,
      width: 220,
      resizable: false,
      renderCell: renderValidationCell,
    },
    {
      field: "clientReference",
      headerName: "Client Reference",
      flex: 1,
      minWidth: 200,
      valueGetter: (_, row) => row.data["Client Reference (Optional)"],
    },
    {
      field: "actions",
      headerName: "Actions",
      width: 100,
      resizable: false,
      renderCell: (params) => (
        <button
          aria-label={`Edit row ${params.row.row_number}`}
          onClick={() => {
            setEditingRow(params.row);
            setDraftData({ ...params.row.data });
          }}
          type="button"
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 20l4-.8L20 7l-3-3L4.8 16z" />
            <path d="M14.5 6.5l3 3" />
          </svg>
        </button>
      ),
    },
  ];

  return (
    <main>
      <h1>COP Batch Validator</h1>
      <p>Upload a CSV file to check your customer records.</p>
      {/* Upload a CSV and trigger validation or batch submission. */}
      <section className="upload-card">
        <div className="upload-actions">
          <a
            className="template-button"
            href={templateUrl}
            download="bank-accounts-template.csv"
          >
            Download Template
          </a>
          {/* The styled button opens the hidden native file picker. */}
          <input
            ref={fileInputRef}
            hidden
            aria-label="Upload CSV file"
            disabled={isValidating || isSubmitting}
            id="csv-file"
            type="file"
            accept=".csv"
            onChange={handleFileChange}
          />
          <button
            className="upload-button"
            disabled={isValidating || isSubmitting}
            onClick={() => fileInputRef.current.click()}
            type="button"
          >
            Upload file
          </button>
          <button
            className="validate-button"
            disabled={!selectedFile || isValidating || isSubmitting}
            onClick={handleValidate}
            type="button"
          >
            {isValidating ? "Validating..." : "Validate"}
          </button>
          {/* Only a non-empty, valid batch can be submitted. */}
          <button
            className="submit-button"
            disabled={
              isValidating ||
              isSubmitting ||
              !results ||
              !results.summary.batch_result ||
              results.summary.total_records === 0 ||
              !selectedFile
            }
            onClick={handleSubmitBatch}
            type="button"
          >
            {isSubmitting ? "Submitting..." : "Submit"}
          </button>
        </div>
        {selectedFile && (
          <p className="selected-file">File Selected: {selectedFile.name}</p>
        )}
      </section>
      {/* Show file, API, and missing-header feedback. */}
      {apiError && <p>Validation failed. Please try again</p>}
      {missingHeaders.length > 0 && (
        <div className="error-card" role="alert">
          <h2>CSV columns are missing</h2>
          <p>Missing Headers: {missingHeaders.join(", ")}</p>
          <p>
            Download the template, copy your records into the matching columns,
            save as CSV, then upload and validate again.
          </p>
        </div>
      )}
      {/* Show the validation summary once results are available. */}
      {results && (
        <section className="summary-card" aria-labelledby="preflight-heading">
          <h2 id="preflight-heading">Validation summary</h2>
          <p>Total Records: {results.summary.total_records}</p>
          <p>Valid Records: {results.summary.valid_records}</p>
          <p>Failed Records: {results.summary.failed_records}</p>
          {results.summary.failed_records === 0 &&
            !isSubmitting &&
            !batchResult && (
              <p>No validation errors found, your file is ready to submit</p>
            )}
        </section>
      )}
      {batchResult && (
        <section className="summary-card">
          <p>Batch Status: {batchResult.status}</p>
          <p>Submitted Records: {batchResult.submitted_records}</p>
        </section>
      )}
      {/* Each field error is shown separately. */}
      {results &&
        results.validation.errors.map((error) => (
          <p key={error.row + "-" + error.field}>
            Row {error.row}: {error.field}{" "}
            {error.message.replace("Value error, ", "")}
          </p>
        ))}
      {/* Show invalid records and highlight cells with validation errors. */}
      {results && results.validation.invalid_records.length > 0 && (
        <DataGrid
          rows={results.validation.invalid_records}
          columns={columns}
          getRowId={(row) => row.row_number}
          editMode="row"
          apiRef={gridApiRef}
          getCellClassName={(params) => {
            const matchingError = results.validation.errors.find(
              (error) =>
                error.row === params.id &&
                error.field === fieldNameMap[params.field],
            );
            if (matchingError) {
              return "invalid_cell";
            }
            return "";
          }}
        />
      )}

      {/* Edit the selected invalid record in a dialog. */}
      <Dialog
        open={editingRow !== null}
        onClose={() => setEditingRow(null)}
        fullWidth
        maxWidth="sm"
      >
        {editingRow && (
          <>
            <DialogTitle>
              {editingRow.data["Customer Name (Mandatory)"]}
            </DialogTitle>
            <DialogContent>
              <Stack spacing={2}>
                <DialogContentText>
                  Account Type: {editingRow.data["Account Type (Mandatory)"]}
                </DialogContentText>
                <TextField
                  select
                  label="Account Type"
                  value={draftData["Account Type (Mandatory)"]}
                  onChange={(event) =>
                    handleDraftChange(
                      "Account Type (Mandatory)",
                      event.target.value,
                    )
                  }
                >
                  <MenuItem value="Personal">Personal</MenuItem>
                  <MenuItem value="Business">Business</MenuItem>
                </TextField>
                <TextField
                  label="Sort Code"
                  value={draftData["Sort Code (Mandatory)"]}
                  onChange={(event) =>
                    handleDraftChange(
                      "Sort Code (Mandatory)",
                      event.target.value,
                    )
                  }
                />
                <TextField
                  label="Account Number "
                  value={draftData["Bank Account Number (Mandatory)"]}
                  onChange={(event) =>
                    handleDraftChange(
                      "Bank Account Number (Mandatory)",
                      event.target.value,
                    )
                  }
                />
                {rowErrors.map((error) => (
                  <p key={error.field}>
                    {error.field}: {error.message.replace("Value error, ", "")}
                  </p>
                ))}
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button variant="outlined" onClick={() => setEditingRow(null)}>
                Cancel
              </Button>
              <Button variant="outlined" onClick={handleRevalidateRow}>
                Revalidate
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Pending batches may not have results yet. */}
      {batchResult && batchResult.results && (
        <section className="results-card">
          <h2>Batch Results</h2>
          <table className="results-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Name </th>
                <th>Account type</th>
                <th>Client reference</th>
                <th>Result</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {/* map creates one table row for each batch result. */}
              {batchResult.results.map((result, index) => (
                <tr key={index}>
                  <td>-</td>
                  <td>{result.Name}</td>
                  <td>{result["Account Type"]}</td>
                  <td>{result["Client Reference ID"]}</td>
                  <td>{result.Result}</td>
                  <td>-</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}

export default App;
