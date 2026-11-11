"""Tests for contentHash v1 algorithm verifying all 12 test vectors from hash-vectors.json."""

import json
import os
import unittest
from pathlib import Path

from crawlers.common.hash import compute_content_hash


class TestContentHashVectors(unittest.TestCase):
    def setUp(self):
        # Resolve hash-vectors.json relative to this file
        current_dir = Path(__file__).resolve().parent
        vectors_path = current_dir.parent / "hash-vectors.json"
        if not vectors_path.exists():
            # Try repo path
            vectors_path = Path("D:/Claude-storage/personal-workspace/crawlers/hash-vectors.json")
        self.assertTrue(vectors_path.exists(), f"Missing hash-vectors.json at {vectors_path}")

        with open(vectors_path, "r", encoding="utf-8") as f:
            self.fixture = json.load(f)

    def test_all_twelve_hash_vectors(self):
        vectors = self.fixture.get("vectors", [])
        self.assertEqual(len(vectors), 12, "Must contain exactly 12 vectors")

        for vec in vectors:
            vec_id = vec["id"]
            input_data = vec["input"]
            expected_sha = vec["expectedSha256"]

            actual_sha = compute_content_hash(input_data)
            self.assertEqual(
                actual_sha,
                expected_sha,
                f"Vector {vec_id} failed: expected {expected_sha}, got {actual_sha}",
            )

    def test_skill_delimiter_preservation(self):
        skill_text = "\x1fFILE:SKILL.md\x1e# Title\n\x1fFILE:run.py\x1eprint(1)\n"
        input_data = {
            "promptText": skill_text,
            "normalizedType": "skill",
            "categories": ["Coding"],
            "tags": ["skill"],
        }
        res_sha = compute_content_hash(input_data)
        self.assertEqual(len(res_sha), 64)
        self.assertTrue(res_sha.isalnum())


if __name__ == "__main__":
    unittest.main()
