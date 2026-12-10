
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
import sqlite3
import os
from datetime import datetime, timezone


# =================================
# 1. CREATE FASTAPI APPLICATION
# =================================

app = FastAPI()


# =================================
# 2. CORS CONFIGURATION
# =================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =================================
# 3. DATABASE CONFIGURATION
# =================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

DATABASE_PATH = os.environ.get(
    "DATABASE_PATH",
    os.path.join(BASE_DIR, "notes.db")
)

DATABASE_URL = os.environ.get("DATABASE_URL")

USE_POSTGRES = bool(DATABASE_URL)


def get_db_connection():

    if USE_POSTGRES:

        import psycopg
        from psycopg.rows import dict_row

        connection = psycopg.connect(
            DATABASE_URL,
            row_factory=dict_row
        )

    else:

        connection = sqlite3.connect(DATABASE_PATH)

        connection.row_factory = sqlite3.Row

    return connection


def execute_query(cursor, query, parameters=()):

    if USE_POSTGRES:

        query = query.replace("?", "%s")

    cursor.execute(query, parameters)


# =================================
# 4. TIMESTAMP FUNCTION
# =================================

def get_current_time():

    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# =================================
# 5. INITIALIZE DATABASE
# =================================

def initialize_database():

    connection = get_db_connection()
    cursor = connection.cursor()

    if USE_POSTGRES:

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS notes (
                id SERIAL PRIMARY KEY,
                title TEXT NOT NULL,
                content TEXT,
                pinned INTEGER NOT NULL DEFAULT 0,
                created_at TEXT,
                updated_at TEXT
            )
        """)

        cursor.execute("""
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = 'public'
            AND table_name = 'notes'
        """)

        columns = [column["column_name"] for column in cursor.fetchall()]

    else:

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                content TEXT,
                pinned INTEGER NOT NULL DEFAULT 0,
                created_at TEXT,
                updated_at TEXT
            )
        """)

        cursor.execute("PRAGMA table_info(notes)")

        columns = [column["name"] for column in cursor.fetchall()]

    # Add missing columns if necessary

    if "pinned" not in columns:

        cursor.execute("""
            ALTER TABLE notes
            ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0
        """)

    if "created_at" not in columns:

        cursor.execute("""
            ALTER TABLE notes
            ADD COLUMN created_at TEXT
        """)

    if "updated_at" not in columns:

        cursor.execute("""
            ALTER TABLE notes
            ADD COLUMN updated_at TEXT
        """)

    # FIX: Use the correct timestamp type for each database

    if USE_POSTGRES:

        cursor.execute("""
            UPDATE notes
            SET created_at = COALESCE(created_at, CURRENT_TIMESTAMP::TEXT),
                updated_at = COALESCE(
                    updated_at,
                    created_at,
                    CURRENT_TIMESTAMP::TEXT
                )
            WHERE created_at IS NULL OR updated_at IS NULL
        """)

    else:

        cursor.execute("""
            UPDATE notes
            SET created_at = COALESCE(created_at, CURRENT_TIMESTAMP),
                updated_at = COALESCE(updated_at, created_at, CURRENT_TIMESTAMP)
            WHERE created_at IS NULL OR updated_at IS NULL
        """)

    # Get all notes to standardize timestamps

    cursor.execute("""
        SELECT id, created_at, updated_at
        FROM notes
    """)

    notes = cursor.fetchall()

    for note in notes:

        created_at = note["created_at"]
        updated_at = note["updated_at"]

        if created_at and "T" not in created_at:

            created_at = created_at.replace(" ", "T") + "+00:00"

        if updated_at and "T" not in updated_at:

            updated_at = updated_at.replace(" ", "T") + "+00:00"

        execute_query(
            cursor,
            """
            UPDATE notes
            SET created_at = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (created_at, updated_at, note["id"])
        )

    connection.commit()
    connection.close()


initialize_database()


# =================================
# 6. NOTE MODEL
# =================================

class Note(BaseModel):

    title: str = Field(
        min_length=1,
        max_length=100
    )

    content: str

    pinned: bool = False

    @field_validator("title")
    @classmethod
    def validate_title(cls, value):

        if not value.strip():

            raise ValueError("Title cannot contain only spaces")

        return value.strip()

    @field_validator("content")
    @classmethod
    def validate_content(cls, value):

        if not value.strip():

            raise ValueError("Content cannot be empty")

        return value


# =================================
# 7. HELPER FUNCTION
# =================================

def format_note(note):

    return {
        "id": note["id"],
        "title": note["title"],
        "content": note["content"],
        "pinned": bool(note["pinned"]),
        "created_at": note["created_at"],
        "updated_at": note["updated_at"]
    }


# =================================
# 8. HOME ROUTE
# =================================

@app.get("/")
def home():

    return {
        "message": "Welcome to NoteZ Backend!"
    }


# =================================
# 9. GET ALL NOTES
# =================================

@app.get("/notes")
def get_notes():

    connection = get_db_connection()
    cursor = connection.cursor()

    cursor.execute("SELECT * FROM notes ORDER BY id DESC")

    notes = cursor.fetchall()

    connection.close()

    return [format_note(note) for note in notes]


# =================================
# 10. SEARCH NOTES
# =================================

@app.get("/notes/search")
def search_notes(q: str):

    connection = get_db_connection()
    cursor = connection.cursor()

    search_term = f"%{q.strip()}%"

    execute_query(
        cursor,
        """
        SELECT * FROM notes
        WHERE LOWER(title) LIKE LOWER(?)
        OR LOWER(content) LIKE LOWER(?)
        ORDER BY id DESC
        """,
        (search_term, search_term)
    )

    notes = cursor.fetchall()

    connection.close()

    return [format_note(note) for note in notes]


# =================================
# 11. GET ONE NOTE
# =================================

@app.get("/notes/{note_id}")
def get_note(note_id: int):

    connection = get_db_connection()
    cursor = connection.cursor()

    execute_query(
        cursor,
        "SELECT * FROM notes WHERE id = ?",
        (note_id,)
    )

    note = cursor.fetchone()

    connection.close()

    if note is None:

        raise HTTPException(
            status_code=404,
            detail="Note not found"
        )

    return format_note(note)


# =================================
# 12. CREATE A NOTE
# =================================

@app.post("/notes")
def create_note(note: Note):

    connection = get_db_connection()
    cursor = connection.cursor()

    current_time = get_current_time()

    if USE_POSTGRES:

        cursor.execute(
            """
            INSERT INTO notes (
                title,
                content,
                pinned,
                created_at,
                updated_at
            )
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id
            """,
            (
                note.title,
                note.content,
                int(note.pinned),
                current_time,
                current_time
            )
        )

        new_id = cursor.fetchone()["id"]

    else:

        cursor.execute(
            """
            INSERT INTO notes (
                title,
                content,
                pinned,
                created_at,
                updated_at
            )
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                note.title,
                note.content,
                int(note.pinned),
                current_time,
                current_time
            )
        )

        new_id = cursor.lastrowid

    connection.commit()

    execute_query(
        cursor,
        "SELECT * FROM notes WHERE id = ?",
        (new_id,)
    )

    new_note = cursor.fetchone()

    connection.close()

    return format_note(new_note)


# =================================
# 13. UPDATE A NOTE
# =================================

@app.put("/notes/{note_id}")
def update_note(note_id: int, updated_note: Note):

    connection = get_db_connection()
    cursor = connection.cursor()

    current_time = get_current_time()

    execute_query(
        cursor,
        """
        UPDATE notes
        SET title = ?,
            content = ?,
            pinned = ?,
            updated_at = ?
        WHERE id = ?
        """,
        (
            updated_note.title,
            updated_note.content,
            int(updated_note.pinned),
            current_time,
            note_id
        )
    )

    connection.commit()

    updated = cursor.rowcount

    if updated == 0:

        connection.close()

        raise HTTPException(
            status_code=404,
            detail="Note not found"
        )

    execute_query(
        cursor,
        "SELECT * FROM notes WHERE id = ?",
        (note_id,)
    )

    note = cursor.fetchone()

    connection.close()

    result = format_note(note)

    result["message"] = "Note updated successfully"

    return result


# =================================
# 14. DELETE A NOTE
# =================================

@app.delete("/notes/{note_id}")
def delete_note(note_id: int):

    connection = get_db_connection()
    cursor = connection.cursor()

    execute_query(
        cursor,
        "DELETE FROM notes WHERE id = ?",
        (note_id,)
    )

    connection.commit()

    deleted = cursor.rowcount

    connection.close()

    if deleted == 0:

        raise HTTPException(
            status_code=404,
            detail="Note not found"
        )

    return {
        "message": "Note deleted successfully",
        "id": note_id
    }
