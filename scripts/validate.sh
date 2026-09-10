#!/usr/bin/env bash
# Validation script for Diplon project
# Checks: JSON files in assets/data (and root prd.json), and node --check on all JS files

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

node "$SCRIPT_DIR/validate.js"
