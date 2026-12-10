
import sqlite3

# Connect to the database
connection = sqlite3.connect("notes.db")

# Create a cursor
cursor = connection.cursor()

# Create notes table
cursor.execute("""
CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT
)
""")

# Save changes
connection.commit()

# Close connection
connection.close()
