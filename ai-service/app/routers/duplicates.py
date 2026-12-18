import imagehash
from fastapi import APIRouter, Depends, UploadFile
from pydantic import BaseModel, ConfigDict, Field
from app.security import service_auth
from app.services.vision.preprocessing import decode

router = APIRouter(prefix="/api/v1/duplicates", tags=["Duplicates"],
                   dependencies=[Depends(service_auth)])


class HashPair(BaseModel):
    model_config = ConfigDict(extra="forbid")
    hash1: str = Field(pattern=r"^[0-9a-fA-F]{16}$")
    hash2: str = Field(pattern=r"^[0-9a-fA-F]{16}$")


@router.post("/hash")
def hash_image(image: UploadFile):
    return {"hash": str(imagehash.phash(decode(image.file), hash_size=8))}


@router.post("/compare")
def compare(pair: HashPair):
    return {"distance": int(imagehash.hex_to_hash(pair.hash1) - imagehash.hex_to_hash(pair.hash2))}
