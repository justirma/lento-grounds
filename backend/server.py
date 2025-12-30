from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import httpx
import uuid
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, timezone, timedelta
import base64

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ============ MODELS ============

class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    created_at: datetime

class SessionDataResponse(BaseModel):
    id: str
    email: str
    name: str
    picture: Optional[str] = None
    session_token: str

class BatchCreate(BaseModel):
    pickup_date: datetime
    coffee_shop: str  # "Summit Coffee" or "Kaldi's Coffee"
    picked_up_by: Optional[str] = None
    weight_lbs: float
    grounds_quality: Optional[str] = "Good"  # Default to "Good"
    photos: Optional[List[str]] = []  # base64 encoded images
    notes: Optional[str] = None

class BatchUpdate(BaseModel):
    pickup_date: Optional[datetime] = None
    coffee_shop: Optional[str] = None
    picked_up_by: Optional[str] = None
    weight_lbs: Optional[float] = None
    grounds_quality: Optional[str] = None
    photos: Optional[List[str]] = None
    check_in_date: Optional[datetime] = None
    material_added: Optional[List[str]] = None
    material_added_other: Optional[str] = None
    material_added_date: Optional[datetime] = None
    ready_for_compost_date: Optional[datetime] = None
    packaged_date: Optional[datetime] = None
    final_yield_lbs: Optional[float] = None
    status: Optional[str] = None
    notes: Optional[str] = None

class Batch(BaseModel):
    batch_id: str
    pickup_date: datetime
    coffee_shop: str
    picked_up_by: Optional[str] = None
    weight_lbs: float
    grounds_quality: str
    photos: List[str] = []
    check_in_date: Optional[datetime] = None
    material_added: List[str] = []
    material_added_other: Optional[str] = None
    material_added_date: Optional[datetime] = None
    ready_for_compost_date: Optional[datetime] = None
    packaged_date: Optional[datetime] = None
    final_yield_lbs: Optional[float] = None
    status: str = "Picked Up"
    notes: Optional[str] = None
    user_id: str
    created_at: datetime
    
    # Computed fields
    days_since_pickup: Optional[int] = None
    days_to_package: Optional[int] = None
    yield_rate: Optional[float] = None

class PackageCreate(BaseModel):
    batch_id: str
    package_size: str  # "1lb", "2lb", "5lb", "10lb", "Sample Cup", "Custom"
    package_weight_lbs: float
    price: Optional[float] = None

class PackageUpdate(BaseModel):
    package_size: Optional[str] = None
    package_weight_lbs: Optional[float] = None
    status: Optional[str] = None
    price: Optional[float] = None

class Package(BaseModel):
    package_id: str
    batch_id: str
    package_size: str
    package_weight_lbs: float
    status: str = "Available"
    packaged_date: datetime
    price: Optional[float] = None
    user_id: str
    created_at: datetime
    
    # Related batch info
    coffee_shop: Optional[str] = None

# ============ AUTH HELPER FUNCTIONS ============

async def get_current_user_from_token(token: str) -> Optional[User]:
    """Get user from session token"""
    try:
        # Find session
        session = await db.user_sessions.find_one(
            {"session_token": token},
            {"_id": 0}
        )
        
        if not session:
            return None
        
        # Check if session is expired
        expires_at = session["expires_at"]
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        
        if expires_at <= datetime.now(timezone.utc):
            # Session expired, delete it
            await db.user_sessions.delete_one({"session_token": token})
            return None
        
        # Get user
        user_doc = await db.users.find_one(
            {"user_id": session["user_id"]},
            {"_id": 0}
        )
        
        if user_doc:
            return User(**user_doc)
        
        return None
    except Exception as e:
        logger.error(f"Error getting user from token: {e}")
        return None

async def get_current_user(request: Request) -> User:
    """Dependency to get current user from request"""
    # Try to get token from Authorization header
    auth_header = request.headers.get("Authorization")
    token = None
    
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.split(" ")[1]
    else:
        # Try to get from cookie
        token = request.cookies.get("session_token")
    
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    user = await get_current_user_from_token(token)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    
    return user

# ============ AUTH ROUTES ============

@api_router.post("/auth/session")
async def create_session(request: Request, response: Response):
    """Exchange session_id for session data and create session"""
    try:
        # Get session_id from request body
        body = await request.json()
        session_id = body.get("session_id")
        
        if not session_id:
            raise HTTPException(status_code=400, detail="session_id is required")
        
        # Call Emergent Auth API
        async with httpx.AsyncClient() as client:
            auth_response = await client.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": session_id}
            )
            
            if auth_response.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid session_id")
            
            user_data = auth_response.json()
        
        # Create SessionDataResponse
        session_data = SessionDataResponse(**user_data)
        
        # Check if user exists
        existing_user = await db.users.find_one(
            {"email": session_data.email},
            {"_id": 0}
        )
        
        if existing_user:
            user_id = existing_user["user_id"]
        else:
            # Create new user with custom user_id
            user_id = f"user_{uuid.uuid4().hex[:12]}"
            user_doc = {
                "user_id": user_id,
                "email": session_data.email,
                "name": session_data.name,
                "picture": session_data.picture,
                "created_at": datetime.now(timezone.utc)
            }
            await db.users.insert_one(user_doc)
        
        # Create session in database
        session_doc = {
            "user_id": user_id,
            "session_token": session_data.session_token,
            "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
            "created_at": datetime.now(timezone.utc)
        }
        await db.user_sessions.insert_one(session_doc)
        
        # Set cookie
        response.set_cookie(
            key="session_token",
            value=session_data.session_token,
            httponly=True,
            secure=True,
            samesite="none",
            max_age=7 * 24 * 60 * 60,  # 7 days
            path="/"
        )
        
        return {
            "user_id": user_id,
            "email": session_data.email,
            "name": session_data.name,
            "picture": session_data.picture,
            "session_token": session_data.session_token
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating session: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")

@api_router.get("/auth/me")
async def get_me(current_user: User = Depends(get_current_user)):
    """Get current user info"""
    return current_user

@api_router.post("/auth/logout")
async def logout(request: Request, response: Response, current_user: User = Depends(get_current_user)):
    """Logout user"""
    # Get token
    auth_header = request.headers.get("Authorization")
    token = None
    
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.split(" ")[1]
    else:
        token = request.cookies.get("session_token")
    
    if token:
        # Delete session from database
        await db.user_sessions.delete_one({"session_token": token})
    
    # Clear cookie
    response.delete_cookie(key="session_token", path="/")
    
    return {"message": "Logged out successfully"}

# ============ BATCH ROUTES ============

def compute_batch_fields(batch_doc: dict) -> dict:
    """Compute derived fields for batch"""
    # Days since pickup
    if batch_doc.get("pickup_date"):
        pickup_date = batch_doc["pickup_date"]
        if isinstance(pickup_date, str):
            pickup_date = datetime.fromisoformat(pickup_date.replace('Z', '+00:00'))
        elif pickup_date.tzinfo is None:
            # If datetime is naive, assume it's UTC
            pickup_date = pickup_date.replace(tzinfo=timezone.utc)
        days_diff = (datetime.now(timezone.utc) - pickup_date).days
        batch_doc["days_since_pickup"] = days_diff
    
    # Days to package
    if batch_doc.get("packaged_date") and batch_doc.get("pickup_date"):
        packaged = batch_doc["packaged_date"]
        pickup = batch_doc["pickup_date"]
        if isinstance(packaged, str):
            packaged = datetime.fromisoformat(packaged.replace('Z', '+00:00'))
        elif packaged.tzinfo is None:
            packaged = packaged.replace(tzinfo=timezone.utc)
        if isinstance(pickup, str):
            pickup = datetime.fromisoformat(pickup.replace('Z', '+00:00'))
        elif pickup.tzinfo is None:
            pickup = pickup.replace(tzinfo=timezone.utc)
        batch_doc["days_to_package"] = (packaged - pickup).days
    
    # Yield rate
    if batch_doc.get("final_yield_lbs") and batch_doc.get("weight_lbs"):
        batch_doc["yield_rate"] = round((batch_doc["final_yield_lbs"] / batch_doc["weight_lbs"]) * 100, 2)
    
    return batch_doc

@api_router.post("/batches", response_model=Batch)
async def create_batch(batch: BatchCreate, current_user: User = Depends(get_current_user)):
    """Create a new batch"""
    batch_id = f"batch_{uuid.uuid4().hex[:8]}"
    
    batch_doc = {
        "batch_id": batch_id,
        "pickup_date": batch.pickup_date,
        "coffee_shop": batch.coffee_shop,
        "picked_up_by": batch.picked_up_by,
        "weight_lbs": batch.weight_lbs,
        "grounds_quality": batch.grounds_quality,
        "photos": batch.photos if batch.photos else [],
        "check_in_date": batch.pickup_date,  # Auto-populate to pickup_date
        "material_added": [],
        "material_added_other": None,
        "material_added_date": None,
        "ready_for_compost_date": None,
        "packaged_date": None,
        "final_yield_lbs": None,
        "status": "Picked Up",  # Auto-populate
        "notes": batch.notes,
        "user_id": current_user.user_id,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.batches.insert_one(batch_doc)
    
    # Compute fields and return
    batch_doc = compute_batch_fields(batch_doc)
    return Batch(**batch_doc)

@api_router.get("/batches", response_model=List[Batch])
async def get_batches(
    status: Optional[str] = None,
    coffee_shop: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get all batches with optional filters"""
    query = {"user_id": current_user.user_id}
    
    if status:
        query["status"] = status
    if coffee_shop:
        query["coffee_shop"] = coffee_shop
    
    batches = await db.batches.find(query, {"_id": 0}).sort("pickup_date", -1).to_list(1000)
    
    # Compute fields for each batch
    for batch in batches:
        compute_batch_fields(batch)
    
    return [Batch(**batch) for batch in batches]

@api_router.get("/batches/{batch_id}", response_model=Batch)
async def get_batch(batch_id: str, current_user: User = Depends(get_current_user)):
    """Get a single batch"""
    batch = await db.batches.find_one(
        {"batch_id": batch_id, "user_id": current_user.user_id},
        {"_id": 0}
    )
    
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
    
    batch = compute_batch_fields(batch)
    return Batch(**batch)

@api_router.put("/batches/{batch_id}", response_model=Batch)
async def update_batch(
    batch_id: str,
    batch_update: BatchUpdate,
    current_user: User = Depends(get_current_user)
):
    """Update a batch"""
    # Check if batch exists and belongs to user
    existing = await db.batches.find_one(
        {"batch_id": batch_id, "user_id": current_user.user_id}
    )
    
    if not existing:
        raise HTTPException(status_code=404, detail="Batch not found")
    
    # Update only provided fields
    update_data = batch_update.dict(exclude_unset=True)
    
    if update_data:
        await db.batches.update_one(
            {"batch_id": batch_id},
            {"$set": update_data}
        )
    
    # Get updated batch
    batch = await db.batches.find_one(
        {"batch_id": batch_id},
        {"_id": 0}
    )
    
    batch = compute_batch_fields(batch)
    return Batch(**batch)

@api_router.delete("/batches/{batch_id}")
async def delete_batch(batch_id: str, current_user: User = Depends(get_current_user)):
    """Delete a batch"""
    result = await db.batches.delete_one(
        {"batch_id": batch_id, "user_id": current_user.user_id}
    )
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Batch not found")
    
    # Also delete related packages
    await db.packages.delete_many({"batch_id": batch_id})
    
    return {"message": "Batch deleted successfully"}

@api_router.post("/batches/{batch_id}/photos")
async def add_batch_photos(
    batch_id: str,
    request: Request,
    current_user: User = Depends(get_current_user)
):
    """Add photos to a batch"""
    body = await request.json()
    photos = body.get("photos", [])
    
    if not photos:
        raise HTTPException(status_code=400, detail="No photos provided")
    
    # Get existing batch
    batch = await db.batches.find_one(
        {"batch_id": batch_id, "user_id": current_user.user_id}
    )
    
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
    
    # Append new photos
    existing_photos = batch.get("photos", [])
    updated_photos = existing_photos + photos
    
    await db.batches.update_one(
        {"batch_id": batch_id},
        {"$set": {"photos": updated_photos}}
    )
    
    return {"message": "Photos added successfully", "photo_count": len(updated_photos)}

# ============ PACKAGE ROUTES ============

@api_router.post("/packages", response_model=Package)
async def create_package(package: PackageCreate, current_user: User = Depends(get_current_user)):
    """Create a new package"""
    # Verify batch exists and belongs to user
    batch = await db.batches.find_one(
        {"batch_id": package.batch_id, "user_id": current_user.user_id},
        {"_id": 0}
    )
    
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
    
    package_id = f"pkg_{uuid.uuid4().hex[:8]}"
    
    package_doc = {
        "package_id": package_id,
        "batch_id": package.batch_id,
        "package_size": package.package_size,
        "package_weight_lbs": package.package_weight_lbs,
        "status": "Available",
        "packaged_date": datetime.now(timezone.utc),
        "price": package.price,
        "user_id": current_user.user_id,
        "created_at": datetime.now(timezone.utc),
        "coffee_shop": batch["coffee_shop"]
    }
    
    await db.packages.insert_one(package_doc)
    
    return Package(**package_doc)

@api_router.get("/packages", response_model=List[Package])
async def get_packages(
    status: Optional[str] = None,
    batch_id: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get all packages with optional filters"""
    query = {"user_id": current_user.user_id}
    
    if status:
        query["status"] = status
    if batch_id:
        query["batch_id"] = batch_id
    
    packages = await db.packages.find(query, {"_id": 0}).sort("packaged_date", -1).to_list(1000)
    
    return [Package(**pkg) for pkg in packages]

@api_router.get("/packages/{package_id}", response_model=Package)
async def get_package(package_id: str, current_user: User = Depends(get_current_user)):
    """Get a single package"""
    package = await db.packages.find_one(
        {"package_id": package_id, "user_id": current_user.user_id},
        {"_id": 0}
    )
    
    if not package:
        raise HTTPException(status_code=404, detail="Package not found")
    
    return Package(**package)

@api_router.put("/packages/{package_id}", response_model=Package)
async def update_package(
    package_id: str,
    package_update: PackageUpdate,
    current_user: User = Depends(get_current_user)
):
    """Update a package"""
    # Check if package exists and belongs to user
    existing = await db.packages.find_one(
        {"package_id": package_id, "user_id": current_user.user_id}
    )
    
    if not existing:
        raise HTTPException(status_code=404, detail="Package not found")
    
    # Update only provided fields
    update_data = package_update.dict(exclude_unset=True)
    
    if update_data:
        await db.packages.update_one(
            {"package_id": package_id},
            {"$set": update_data}
        )
    
    # Get updated package
    package = await db.packages.find_one(
        {"package_id": package_id},
        {"_id": 0}
    )
    
    return Package(**package)

@api_router.delete("/packages/{package_id}")
async def delete_package(package_id: str, current_user: User = Depends(get_current_user)):
    """Delete a package"""
    result = await db.packages.delete_one(
        {"package_id": package_id, "user_id": current_user.user_id}
    )
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Package not found")
    
    return {"message": "Package deleted successfully"}

# ============ STATS ROUTES ============

@api_router.get("/stats/overview")
async def get_stats_overview(current_user: User = Depends(get_current_user)):
    """Get overview statistics"""
    # Get current month's start
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    
    # Total batches this month
    batches_this_month = await db.batches.count_documents({
        "user_id": current_user.user_id,
        "pickup_date": {"$gte": month_start}
    })
    
    # Total weight collected this month
    pipeline = [
        {
            "$match": {
                "user_id": current_user.user_id,
                "pickup_date": {"$gte": month_start}
            }
        },
        {
            "$group": {
                "_id": None,
                "total_weight": {"$sum": "$weight_lbs"}
            }
        }
    ]
    
    result = await db.batches.aggregate(pipeline).to_list(1)
    total_weight = result[0]["total_weight"] if result else 0
    
    # Batches ready to package
    ready_to_package = await db.batches.count_documents({
        "user_id": current_user.user_id,
        "status": "Ready to Package"
    })
    
    # Available packages
    available_packages = await db.packages.count_documents({
        "user_id": current_user.user_id,
        "status": "Available"
    })
    
    return {
        "batches_this_month": batches_this_month,
        "total_weight_this_month": round(total_weight, 2),
        "ready_to_package": ready_to_package,
        "available_packages": available_packages
    }

@api_router.get("/stats/comparison")
async def get_stats_comparison(
    coffee_shop: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get comparison statistics by coffee shop"""
    match_query = {"user_id": current_user.user_id}
    if coffee_shop:
        match_query["coffee_shop"] = coffee_shop
    
    # Get all completed batches
    batches = await db.batches.find(
        {**match_query, "status": "Packaged"},
        {"_id": 0}
    ).to_list(1000)
    
    if not batches:
        return {
            "coffee_shop": coffee_shop,
            "total_batches": 0,
            "average_yield_rate": 0,
            "average_days_to_package": 0,
            "quality_distribution": {}
        }
    
    # Calculate averages
    total_yield_rate = 0
    total_days = 0
    yield_count = 0
    days_count = 0
    quality_dist = {}
    
    for batch in batches:
        # Yield rate
        if batch.get("final_yield_lbs") and batch.get("weight_lbs"):
            yield_rate = (batch["final_yield_lbs"] / batch["weight_lbs"]) * 100
            total_yield_rate += yield_rate
            yield_count += 1
        
        # Days to package
        if batch.get("packaged_date") and batch.get("pickup_date"):
            days = (batch["packaged_date"] - batch["pickup_date"]).days
            total_days += days
            days_count += 1
        
        # Quality distribution
        quality = batch.get("grounds_quality", "Unknown")
        quality_dist[quality] = quality_dist.get(quality, 0) + 1
    
    avg_yield = round(total_yield_rate / yield_count, 2) if yield_count > 0 else 0
    avg_days = round(total_days / days_count, 2) if days_count > 0 else 0
    
    return {
        "coffee_shop": coffee_shop if coffee_shop else "All",
        "total_batches": len(batches),
        "average_yield_rate": avg_yield,
        "average_days_to_package": avg_days,
        "quality_distribution": quality_dist
    }

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
