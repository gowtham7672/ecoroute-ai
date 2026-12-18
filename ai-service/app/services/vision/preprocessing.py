from io import BytesIO
from PIL import Image, ImageOps
from fastapi import HTTPException


def decode(file):
    data = file.read(5 * 1024**2 + 1)
    if len(data) > 5 * 1024**2:
        raise HTTPException(413, "Image too large")
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as im:
            if max(im.size) > 9000 or im.width * im.height > 20_000_000:
                raise HTTPException(413, "Image dimensions too large")
            if getattr(im, "is_animated", False):
                raise ValueError
            return ImageOps.exif_transpose(im).convert("RGB")
    except (OSError, ValueError, Image.DecompressionBombError, SyntaxError):
        raise HTTPException(415, "Invalid or unsupported photo") from None
