import hashlib
import io
from typing import Any, Dict, List, Tuple
from PIL import ExifTags, Image

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
VIDEO_EXTENSIONS = {".mp4", ".mov"}
AUDIO_EXTENSIONS = {".wav", ".mp3"}

IMAGE_MIMES = {"image/jpeg", "image/png", "image/webp"}
VIDEO_MIMES = {"video/mp4", "video/quicktime"}
AUDIO_MIMES = {"audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp3"}

AI_SOFTWARE_HINTS = ("midjourney", "stable diffusion", "dall-e", "comfyui", "automatic1111", "runway", "sora", "photoshop")


def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def validate_media_upload(filename: str, content_type: str, data: bytes, expected_kind: str, max_bytes: int) -> Tuple[bool, str]:
    if not data:
        return False, "Uploaded file is empty."
    if len(data) > max_bytes:
        return False, f"File exceeds maximum allowed size ({max_bytes // (1024 * 1024)} MB)."

    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if expected_kind == "image":
        if ext not in IMAGE_EXTENSIONS or content_type.lower() not in IMAGE_MIMES:
            return False, "Unsupported image type. Allowed: JPG, JPEG, PNG, WebP."
        try:
            with Image.open(io.BytesIO(data)) as img:
                img.verify()
        except Exception:
            return False, "File failed image integrity validation."
    elif expected_kind == "video":
        if ext not in VIDEO_EXTENSIONS or content_type.lower() not in VIDEO_MIMES:
            return False, "Unsupported video type. Allowed: MP4, MOV."
    elif expected_kind == "audio":
        if ext not in AUDIO_EXTENSIONS or content_type.lower() not in AUDIO_MIMES:
            return False, "Unsupported audio type. Allowed: WAV, MP3."
    else:
        return False, "Unknown media category."

    return True, "ok"


def analyze_image_metadata_and_screen(filename: str, data: bytes) -> Dict[str, Any]:
    """Perform safe metadata and structural screening; report MODEL NOT CONFIGURED for neural deepfake detection."""
    sha256_hash = compute_sha256(data)
    indicators: List[Dict[str, str]] = []
    observations: Dict[str, Any] = {}

    with Image.open(io.BytesIO(data)) as img:
        observations["format"] = img.format
        observations["mode"] = img.mode
        observations["width"] = img.width
        observations["height"] = img.height
        exif_summary: Dict[str, str] = {}
        try:
            exif = img.getexif()
            for tag_id, val in exif.items():
                tag_name = ExifTags.TAGS.get(tag_id, str(tag_id))
                if tag_name in {"Make", "Model", "Software", "DateTime", "Artist"}:
                    exif_summary[tag_name] = str(val)[:120]
        except Exception:
            exif_summary = {}

        observations["exif_summary"] = exif_summary
        software_tag = exif_summary.get("Software", "").lower()
        if any(hint in software_tag for hint in AI_SOFTWARE_HINTS):
            indicators.append(
                {
                    "type": "metadata_software_tag",
                    "severity": "medium",
                    "detail": f"EXIF Software tag references image generation or editing software: '{exif_summary.get('Software')}'.",
                }
            )
        if not exif_summary:
            indicators.append(
                {
                    "type": "missing_exif_metadata",
                    "severity": "info",
                    "detail": "No camera EXIF metadata present (common when re-saved via messaging apps or generated synthetically).",
                }
            )

    return {
        "sha256_hash": sha256_hash,
        "model_status": "MODEL NOT CONFIGURED",
        "confidence": None,
        "indicators": indicators,
        "technical_observations": observations,
        "limitations": (
            "Neural facial-manipulation model is NOT CONFIGURED. Only file integrity, SHA-256 hash, "
            "dimensions, and EXIF metadata screening were performed. No synthetic-probability claim is made."
        ),
        "recommended_next_steps": [
            "Preserve the original file and its SHA-256 hash if needed for reporting.",
            "Configure a local or API-based vision deepfake model adapter for pixel-level inference.",
            "If this media involves harassment or non-consensual sharing, document it in Victim Protection Centre.",
        ],
    }


def analyze_video_or_audio_screen(media_type: str, filename: str, content_type: str, data: bytes) -> Dict[str, Any]:
    """Perform safe container/header validation and honest MODEL NOT CONFIGURED response."""
    sha256_hash = compute_sha256(data)
    header_hex = data[:16].hex()
    observations: Dict[str, Any] = {
        "media_type": media_type,
        "content_type": content_type,
        "size_bytes": len(data),
        "header_signature_prefix": header_hex,
    }
    indicators: List[Dict[str, str]] = []

    if media_type == "video" and b"ftyp" in data[:32]:
        observations["container_marker"] = "ISO Base Media (ftyp) detected"
    elif media_type == "audio" and (data[:4] == b"RIFF" or data[:3] == b"ID3" or data[:2] == b"\xff\xfb"):
        observations["container_marker"] = "Standard WAV/MP3 header marker detected"
    else:
        indicators.append(
            {
                "type": "unusual_container_header",
                "severity": "low",
                "detail": "Container header did not match common MP4/MOV/WAV/MP3 signatures; inspect source carefully.",
            }
        )

    return {
        "sha256_hash": sha256_hash,
        "model_status": "MODEL NOT CONFIGURED",
        "confidence": None,
        "indicators": indicators,
        "technical_observations": observations,
        "limitations": (
            f"Dedicated {media_type} deepfake/synthetic-voice neural model is NOT CONFIGURED. "
            "Only safe upload validation, SHA-256 hashing, and container signature checks were executed. "
            "Voice ownership or identity is never claimed."
        ),
        "recommended_next_steps": [
            "Store the evidence hash if you suspect impersonation or non-consensual distribution.",
            "Verify suspicious voice/video calls through an independent callback to a known official number.",
            "Configure an audio/video forensics model adapter before relying on automated deepfake scores.",
        ],
    }
