"""Entrypoint for crawler subprocess dispatch: python -m crawlers.main --request -"""

from __future__ import annotations

import argparse
import json
import os
import signal
import sys
import traceback
from typing import Any, Dict

from crawlers.common.protocol import (
    ADAPTER_ERROR_CODES,
    PROMPT_PROTOCOL_VERSION,
    PROMPT_SOURCE_KEYS,
    AdapterRequest,
    JsonlEmitter,
    redact_log_message,
)

# Dispatch table mapping source names to adapter modules
ADAPTER_MODULES = {
    "meigen": "crawlers.adapters.meigen",
    "prompthero": "crawlers.adapters.prompthero",
    "prompts-chat": "crawlers.adapters.chat",
    "youmind": "crawlers.adapters.youmind",
}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Crawler Adapter Subprocess Dispatcher")
    parser.add_argument(
        "--request",
        required=True,
        help="Path to JSON request file, or '-' to read from stdin",
    )
    return parser.parse_args()


def load_request_payload(request_arg: str) -> Dict[str, Any]:
    if request_arg == "-":
        content = sys.stdin.read()
    else:
        with open(request_arg, "r", encoding="utf-8") as f:
            content = f.read()

    if not content or not content.strip():
        raise ValueError("EMPTY_REQUEST_PAYLOAD")

    try:
        return json.loads(content)
    except json.JSONDecodeError as e:
        raise ValueError(f"MALFORMED_JSON_REQUEST: {e}") from e


def main() -> int:
    # Ensure stdout/stderr use UTF-8
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8")

    args = parse_args()

    # Step 1: Load payload
    try:
        payload = load_request_payload(args.request)
    except Exception as e:
        sys.stderr.write(f"Protocol Error loading request: {e}\n")
        sys.stderr.flush()
        return 2  # Protocol/validation error

    # Step 2: Validate payload into AdapterRequest
    try:
        adapter_request = AdapterRequest.from_dict(payload)
    except Exception as e:
        sys.stderr.write(f"AdapterRequest validation error: {e}\n")
        sys.stderr.flush()
        return 2  # Protocol/validation error

    emitter = JsonlEmitter(source=adapter_request.source, run_id=adapter_request.run_id)

    # Step 3: Setup signal handling for graceful cancellation
    cancelled = False

    def handle_signal(sig, frame):
        nonlocal cancelled
        if not cancelled:
            cancelled = True
            emitter.emit_checkpoint(
                phase="extraction",
                cursor=adapter_request.cursor,
                can_advance_cursor=False,
                coverage_note="Cancelled by signal",
            )
            emitter.emit_error(
                code="CANCELLED",
                message="Subprocess received termination signal",
                retryable=True,
                requires_user_action=False,
            )
            sys.exit(4)

    try:
        signal.signal(signal.SIGINT, handle_signal)
        signal.signal(signal.SIGTERM, handle_signal)
    except Exception:
        pass

    # Step 4: Dispatch to source adapter
    module_name = ADAPTER_MODULES.get(adapter_request.source)
    if not module_name:
        emitter.emit_error(
            code="INTERNAL_ERROR",
            message=f"No adapter registered for source: {adapter_request.source}",
        )
        return 2

    try:
        adapter_mod = __import__(module_name, fromlist=["run_adapter"])
        if not hasattr(adapter_mod, "run_adapter"):
            emitter.emit_error(
                code="INTERNAL_ERROR",
                message=f"Adapter module {module_name} missing 'run_adapter' function",
            )
            return 1

        exit_code = adapter_mod.run_adapter(adapter_request, emitter)
        return int(exit_code)

    except SystemExit as e:
        return e.code if isinstance(e.code, int) else 1
    except Exception as e:
        tb = traceback.format_exc()
        masked_tb = redact_log_message(tb)
        emitter.emit_error(
            code="INTERNAL_ERROR",
            message=f"Unhandled exception in adapter: {masked_tb}",
            retryable=True,
        )
        return 1


if __name__ == "__main__":
    sys.exit(main())
