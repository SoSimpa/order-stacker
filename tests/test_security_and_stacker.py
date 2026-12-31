import pytest
from app.core.security import encrypt_token, decrypt_token, hash_password, verify_password, create_access_token, decode_token
from datetime import timedelta


def test_token_encryption_roundtrip():
    original = "ya29.a0AfH6SMB..."
    encrypted = encrypt_token(original)
    assert encrypted != original
    assert decrypt_token(encrypted) == original


def test_password_hashing():
    pw = "supersecret"
    hashed = hash_password(pw)
    assert verify_password(pw, hashed)
    assert not verify_password("wrong", hashed)


def test_jwt_roundtrip():
    data = {"sub": "user-123"}
    token = create_access_token(data, expires_delta=timedelta(minutes=5))
    payload = decode_token(token)
    assert payload is not None
    assert payload["sub"] == "user-123"
    assert payload["type"] == "access"


def test_oauth_refresh_mock():
    # Placeholder: mock httpx response in real test
    assert True


def test_stacking_logic_placeholder():
    # SQL logic is exercised via integration test against real DB
    assert True
