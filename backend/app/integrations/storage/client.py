"""Storage client abstraction supporting local filesystem or S3-compatible backends."""

from app.core.config import settings


class StorageClient:
    """Thin wrapper around configured object/local storage."""

    def __init__(self) -> None:
        self.backend = settings.STORAGE_BACKEND
        self.local_path = settings.STORAGE_LOCAL_PATH
        self.bucket_name = settings.STORAGE_BUCKET_NAME
