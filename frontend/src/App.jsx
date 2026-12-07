// Import this component's styles and React's state hook.
import "./App.css";
import { useRef, useState } from "react";
import templateUrl from "./template/bank-accounts-template (16).csv?url";

// A component is a function that describes part of the interface.
function App() {
  // A ref lets the Upload button open the hidden file input.
  const fileInputRef = useRef(null);
  // State is remembered between renders and updated using its setter.
  const [selectedFile, setSelectedFile] = useState(null);
  const [results, setResults] = useState(null);
  const [isValidating, setIsValidating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [missingHeaders, setMissingHeaders] = useState([]);

  // Keep the batch response separate from the validatin results.
  const [batchResult, setBatchResults] = useState(null);

  // React calls this handler when the file input changes.
  function handleFileChange(event) {
    // Save the selected file and clear its previous validation feedback.
    setSelectedFile(event.target.files[0]);
    setResults(null);
    setApiError(null);
    setMissingHeaders([]);
    setBatchResults(null);
  }

  // async lets this handler use await while the backend responds.
  async function handleValidate() {
    // Clear previous validation results and errors before trying again.
    setResults(null);
    setMissingHeaders([]);
    setApiError(null);
    setBatchResults(null);
    // Stop immediately if no file is selected.
    if (!selectedFile) return;

    // Show that validation is in progress.
    setIsValidating(true);

    // FormData holds the file under "file", the field expected by the backend.
    const formData = new FormData();
    formData.append("file", selectedFile);

    // Send the file and handle the response or any request errors.
    try {
      const response = await fetch("http://127.0.0.1:8000/validate", {
        method: "POST",
        body: formData,
      });
      // Throw an error for an unsuccessful HTTP response.
      if (!response.ok) throw new Error("Request Failed");

      // Read the JSON response into a JavaScript value.
      const data = await response.json();
      // Save missing headers separately instead of treating them as results.
      if (data.valid === false) {
        setMissingHeaders(data.missing_headers);
        return;
      }
      // Save the validation results for display.
      setResults(data);
    } catch (error) {
      // Store request or response errors for the UI.
      setApiError(error);
    } finally {
      // Stop loading whether the request succeeded or failed.
      setIsValidating(false);
    }
  }

  // Send the selected file for batch processing after validation.
  async function handleSubmitBatch() {
    setIsSubmitting(true);
    // The submit endpoint expects the file as form data too.
    const formData = new FormData();
    formData.append("file", selectedFile);
    try {
      const response = await fetch("http://127.0.0.1:8000/submit-batch", {
        method: "POST",
        body: formData,
      });
      if (!response.ok) throw new Error("Request Failed");

      // Save the batch response separately from the validation results.
      const data = await response.json();
      setBatchResults(data);
    } catch (error) {
      // Store request or response errors for the UI.
      setApiError(error);
    } finally {
      // Stop loading whether submission succeeded or failed.
      setIsSubmitting(false);
    }
  }
  // JSX describes what React should display. Curly braces embed JavaScript.
  return (
    <main>
      <h1>COP Batch Validator</h1>
      <p>Upload a CSV file to check your customer records.</p>
      <section className="upload-card">
        {/* download saves the template rather than navigating to it. */}
        <div className="upload-actions">
          <a
            className="template-button"
            href={templateUrl}
            download="bank-accounts-template.csv"
          >
            Download Template
          </a>
          {/* Keep the native file picker, but open it through our styled button. */}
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
          {/* Disable validation without a file or while a request is running. */}
          <button
            className="validate-button"
            disabled={!selectedFile || isValidating || isSubmitting}
            onClick={handleValidate}
            type="button"
          >
            {isValidating ? "Validating..." : "Validate"}
          </button>
          {/* Allow submission only for a non-empty, valid batch while not loading. */}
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
        {/* && renders the paragraph only when a file has been selected. */}
        {selectedFile && (
          <p className="selected-file">File Selected: {selectedFile.name}</p>
        )}
      </section>
      {/* Show this message if either request fails. */}
      {apiError && <p>Validation failed. Please try again</p>}
      {/* Show missing headers as a comma-separated list. */}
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

      {/* Show the backend's summary only once results are available. */}
      {results && (
        <section className="summary-card" aria-labelledby="preflight-heading">
          <h2 id="preflight-heading">Validation summary</h2>
          <p>Total Records: {results.summary.total_records}</p>
          <p>Valid Records: {results.summary.valid_records}</p>
          <p>Failed Records: {results.summary.failed_records}</p>
          {/* === compares the failed-record count with zero. */}
          {results.summary.failed_records === 0 && (
            <p>No Validation Errors Found</p>
          )}
        </section>
      )}
      {/* map creates a paragraph for each error; key helps React track items. */}
      {results &&
        results.validation.errors.map((error) => (
          <p key={error.row + "-" + error.field}>
            Row {error.row}: {error.field}{" "}
            {/* Remove this prefix from the displayed message. */}
            {error.message.replace("Value error, ", "")}
          </p>
        ))}
      {batchResult && <p>Batch Status: {batchResult.status}</p>}
      {batchResult && <p>Submitted Records: {batchResult.submitted_records}</p>}
      {batchResult &&
        batchResult.results &&
        batchResult.results.map((result, index) => (
          <p key={index}>
            {result.Name}: {result.Result}
          </p>
        ))}
    </main>
  );
}

// Make App available for main.jsx to import and render.
export default App;
