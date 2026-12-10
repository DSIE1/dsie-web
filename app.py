import os
import httpx
from fastapi import FastAPI
from fastapi.responses import JSONResponse

app = FastAPI(title="DSIE Backend", docs_url=None, redoc_url=None, openapi_url=None)

@app.get("/")
def health():
    return {"service":"DSIE Backend","status":"online"}

@app.get("/health/apify")
async def apify_health():
    token = os.getenv("APIFY_TOKEN")
    if not token:
        return JSONResponse({"status":"not_configured"}, status_code=503)
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get("https://api.apify.com/v2/acts/compass~crawler-google-places", headers={"Authorization":"Bearer "+token})
        return JSONResponse({"status":"connected" if response.status_code==200 else "verification_failed"}, status_code=200 if response.status_code==200 else 503)
    except httpx.HTTPError:
        return JSONResponse({"status":"unavailable"}, status_code=503)
