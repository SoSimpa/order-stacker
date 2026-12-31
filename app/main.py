from fastapi import FastAPI
from app.api.routes import auth, orders

app = FastAPI(title="Order Stacker API", version="0.1.0")

app.include_router(auth.router)
app.include_router(orders.router)


@app.get("/health")
async def health():
    return {"status": "ok"}
