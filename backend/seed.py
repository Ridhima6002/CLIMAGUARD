"""
Seed runner — run from the backend/ directory:
    python seed.py

Creates demo users and sample facility records in the database.
"""
import sys
import os

# Make 'app' importable and locate the seed script
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
seed_path = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "database", "seeds", "seed_demo_data.py"
)

# Run the seed script with its own directory context
seed_dir = os.path.dirname(seed_path)
sys.path.insert(0, seed_dir)

with open(seed_path, "r", encoding="utf-8") as f:
    code = f.read()

# The seed script uses __file__-relative paths; provide a stub
globals_dict = {"__file__": seed_path, "__name__": "__main__"}
exec(compile(code, seed_path, "exec"), globals_dict)
