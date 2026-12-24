"""Generate a bcrypt hash for ADMIN_PASSWORD_HASH (and a random JWT_SECRET).

Usage (from the backend folder):
    python scripts/hash_password.py
The password is read without echo and never written to disk.
"""

import getpass
import secrets
import sys

import bcrypt


def main() -> None:
    pw = getpass.getpass("New admin password (min 12 characters): ")
    if len(pw) < 12:
        sys.exit("Password too short — use at least 12 characters.")
    if pw != getpass.getpass("Repeat password: "):
        sys.exit("Passwords do not match.")
    hashed = bcrypt.hashpw(pw.encode(), bcrypt.gensalt(rounds=12)).decode()
    print("\nOptional: instead of ADMIN_PASSWORD, add these to .env (project root) or your host's environment variables:\n")
    # Single quotes keep the $ signs in the bcrypt hash literal in .env files.
    print("ADMIN_PASSWORD=   (leave empty when using the hash)")
    print(f"ADMIN_PASSWORD_HASH='{hashed}'")
    print(f"JWT_SECRET={secrets.token_urlsafe(48)}")


if __name__ == "__main__":
    main()
