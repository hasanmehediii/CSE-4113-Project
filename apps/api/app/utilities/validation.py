import re
from urllib.parse import urlsplit


def normalize_phone(value: str) -> str:
    phone = re.sub(r"[\s()-]", "", value)
    if phone.startswith("01"):
        phone = "+88" + phone
    elif phone.startswith("880"):
        phone = "+" + phone
    if not re.fullmatch(r"\+[1-9]\d{7,14}", phone):
        raise ValueError("Use a phone number with country code, e.g. +8801712345678")
    return phone


UPLOADED_IMAGE = r"/media/[a-f0-9]{32}\.(?:jpg|png|webp)"
UPLOADED_VOICE_NOTE = r"/media/[a-f0-9]{32}\.(?:webm|ogg|m4a|wav)"


def uploaded_image(value: str) -> str:
    """Report photos must be taken in the app and uploaded here, never linked from elsewhere."""
    if not re.fullmatch(UPLOADED_IMAGE, value):
        raise ValueError("Take report photos with the in-app camera; image links are not accepted")
    return value


def uploaded_voice_note(value: str) -> str:
    if not re.fullmatch(UPLOADED_VOICE_NOTE, value):
        raise ValueError("Record the voice note in the app")
    return value


def image_link(value: str) -> str:
    if re.fullmatch(UPLOADED_IMAGE, value):
        return value
    url = urlsplit(value)
    if url.scheme != "https" or not url.hostname or url.username or url.password:
        raise ValueError("Image links must use HTTPS without embedded credentials")
    return value
