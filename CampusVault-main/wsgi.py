"""
PythonAnywhere WSGI configuration file for Campus Vault.
Edit the USERNAME below to match your PythonAnywhere account name.
"""
import sys
import os

# ⚠️ Replace 'yourusername' with your actual PythonAnywhere username
USERNAME = 'yourusername'

# Add the backend directory to Python path
path = f'/home/{USERNAME}/campus_vault/backend'
if path not in sys.path:
    sys.path.insert(0, path)

# Also add project root
root = f'/home/{USERNAME}/campus_vault'
if root not in sys.path:
    sys.path.insert(0, root)

from app import app as application  # noqa
