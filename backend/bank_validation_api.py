import csv
import io

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError

from backend.pydantic_bank_validation import (
    get_batch_summary,
    validate_csv,
    validate_records,
    process_valid_batch,
    revalidate_record,
    HeaderValidationResult
)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["POST"],
    allow_headers=["*"],
)

@app.get("/health")
def read_root():
    return {"message": "Are you running?"}

async def validate_helper(file: UploadFile = File(...)):
    file_bytes = await file.read()
    file_text = file_bytes.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(file_text))
    valid_headers = validate_csv(reader.fieldnames)
    if not valid_headers.valid:
        return valid_headers
    else:
        record_validation = validate_records(reader)
        preflight_summary = get_batch_summary(record_validation.valid_records, record_validation.failed_records, record_validation.errors )
        return {
                "summary": preflight_summary,
                "validation": record_validation,
}

@app.post("/validate")
async def validate_file(file: UploadFile = File(...)):
    return await validate_helper(file)

@app.post("/revalidate-row")
async def revalidate_row(record: dict):
    try:
        validate_record = revalidate_record(record)
    except ValidationError as error:
        field_errors = []
        for item in error.errors():
            field_errors.append({
                "field": item["loc"][0],
                "message": item["msg"],
            })
        return {"valid": False, "errors": field_errors}
    
    return {
        "valid": True,
        "record": validate_record.model_dump(by_alias=True),
    }
    

@app.post("/submit-batch")
async def submit_batch(file: UploadFile = File(...)):
    validation_result = await validate_helper(file)
    if isinstance(validation_result, HeaderValidationResult):
        raise HTTPException(
            400,
            detail={
                "missing_headers": list(validation_result.missing_headers),
                "message": "File has incorrect headers",
            },
        )
    if validation_result["summary"].failed_records > 0:
        raise HTTPException(400, detail={
            "message": "File contains failed records",
            "failed_records": validation_result["summary"].failed_records,
            "failed_rows": [error.model_dump() for error in validation_result["validation"].errors]
            })
    if validation_result["summary"].total_records == 0:
        raise HTTPException(400, detail="Batch File contains no records")
    return process_valid_batch(validation_result["validation"].valid_records)

   

