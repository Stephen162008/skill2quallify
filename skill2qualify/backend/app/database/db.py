import json
import sqlite3
from contextlib import contextmanager
from typing import Iterator
from app.config import DB_PATH, UPLOAD_DIR, QUALIFICATION_SEED_PATH, STANDARD_SKILL_CATEGORIES


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                mobile TEXT NOT NULL DEFAULT '',
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'candidate' CHECK(role IN ('candidate', 'assessor', 'admin')),
                state TEXT NOT NULL DEFAULT '',
                district TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS candidate_profiles (
                user_id INTEGER PRIMARY KEY,
                education_level TEXT NOT NULL DEFAULT '',
                preferred_sector TEXT NOT NULL DEFAULT '',
                languages TEXT NOT NULL DEFAULT '',
                bio TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS experiences (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                experience_type TEXT NOT NULL CHECK(experience_type IN (
                    'employment', 'apprenticeship', 'self_learning', 'independent_practical_work', 'other'
                )),
                title TEXT NOT NULL,
                organisation TEXT NOT NULL DEFAULT '',
                occupation TEXT NOT NULL DEFAULT '',
                duration_months INTEGER NOT NULL DEFAULT 1,
                start_date TEXT NOT NULL DEFAULT '',
                end_date TEXT NOT NULL DEFAULT '',
                activities TEXT NOT NULL DEFAULT '',
                tools_used TEXT NOT NULL DEFAULT '',
                skills_applied TEXT NOT NULL DEFAULT '',
                responsibilities TEXT NOT NULL DEFAULT '',
                ai_stale INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                updated_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS evidence_files (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                experience_id INTEGER,
                original_filename TEXT NOT NULL,
                stored_filename TEXT NOT NULL UNIQUE,
                mime_type TEXT NOT NULL,
                file_size INTEGER NOT NULL,
                evidence_type TEXT NOT NULL DEFAULT 'supporting_document',
                description TEXT NOT NULL DEFAULT '',
                verification_status TEXT NOT NULL DEFAULT 'submitted' CHECK(verification_status IN ('submitted', 'verified')),
                uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (experience_id) REFERENCES experiences(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS skill_categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                description TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS identified_skills (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                experience_id INTEGER,
                category_id INTEGER NOT NULL,
                skill_name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                related_activity TEXT NOT NULL DEFAULT '',
                reason TEXT NOT NULL DEFAULT '',
                candidate_feedback TEXT NOT NULL DEFAULT '' CHECK(candidate_feedback IN ('', 'accurate', 'needs_correction')),
                feedback_note TEXT NOT NULL DEFAULT '',
                model_name TEXT NOT NULL DEFAULT '',
                is_stale INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (experience_id) REFERENCES experiences(id) ON DELETE SET NULL,
                FOREIGN KEY (category_id) REFERENCES skill_categories(id) ON DELETE RESTRICT
            );

            CREATE TABLE IF NOT EXISTS qualifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                slug TEXT NOT NULL UNIQUE,
                title TEXT NOT NULL,
                qualification_code TEXT,
                occupation TEXT NOT NULL,
                nsqf_level TEXT,
                description TEXT NOT NULL DEFAULT '',
                source_reference TEXT NOT NULL DEFAULT '',
                verification_status TEXT NOT NULL DEFAULT 'unverified_sample' CHECK(verification_status IN ('unverified_sample', 'verified')),
                is_sample INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS qualification_competencies (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                qualification_id INTEGER NOT NULL,
                competency_title TEXT NOT NULL,
                required_skills_json TEXT NOT NULL DEFAULT '[]',
                relevant_activities_json TEXT NOT NULL DEFAULT '[]',
                FOREIGN KEY (qualification_id) REFERENCES qualifications(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS qualification_matches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                qualification_id INTEGER NOT NULL,
                match_score INTEGER NOT NULL DEFAULT 0,
                matched_skills_json TEXT NOT NULL DEFAULT '[]',
                related_competencies_json TEXT NOT NULL DEFAULT '[]',
                missing_requirements_json TEXT NOT NULL DEFAULT '[]',
                explanation TEXT NOT NULL DEFAULT '',
                is_stale INTEGER NOT NULL DEFAULT 0,
                computed_at TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (qualification_id) REFERENCES qualifications(id) ON DELETE CASCADE,
                UNIQUE(user_id, qualification_id)
            );
            """
        )

        # Seed standard skill categories
        for name, desc in STANDARD_SKILL_CATEGORIES:
            conn.execute(
                "INSERT OR IGNORE INTO skill_categories (name, description) VALUES (?, ?)",
                (name, desc),
            )

        # Seed sample qualifications idempotently
        if QUALIFICATION_SEED_PATH.exists():
            data = json.loads(QUALIFICATION_SEED_PATH.read_text(encoding="utf-8"))
            for q in data:
                existing = conn.execute(
                    "SELECT id FROM qualifications WHERE slug = ?", (q["slug"],)
                ).fetchone()
                if existing:
                    continue
                cur = conn.execute(
                    """
                    INSERT INTO qualifications (
                        slug, title, qualification_code, occupation, nsqf_level,
                        description, source_reference, verification_status, is_sample
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        q["slug"],
                        q["title"],
                        q.get("qualification_code"),
                        q["occupation"],
                        q.get("nsqf_level"),
                        q.get("description", ""),
                        q.get("source_reference", ""),
                        q.get("verification_status", "unverified_sample"),
                        1 if q.get("is_sample", True) else 0,
                    ),
                )
                q_id = cur.lastrowid
                for comp in q.get("competencies", []):
                    conn.execute(
                        """
                        INSERT INTO qualification_competencies (
                            qualification_id, competency_title, required_skills_json, relevant_activities_json
                        ) VALUES (?, ?, ?, ?)
                        """,
                        (
                            q_id,
                            comp["competency_title"],
                            json.dumps(comp.get("required_skills", [])),
                            json.dumps(comp.get("relevant_activities", [])),
                        ),
                    )
