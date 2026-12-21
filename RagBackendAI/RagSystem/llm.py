# llm.py — Gemini API Client with 4-key failover
# ─────────────────────────────────────────────────────────────
from .config import MAX_TOKENS, TEMPERATURE
from .gemini_client import (
    configured_gemini_key_entries,
    generate_text,
    get_generation_model,
)
from .prompt_builder import (
    SYSTEM_PROMPT,
    build_gemini_contents,
    build_gemini_system_instruction,
)


def create_client(api_key: str):
    """Compatibility helper returning the stripped key if present."""
    key = (api_key or "").strip()
    return key or None


def get_response(
    client,
    conversation,
    rag_results=None,
    model=None,
    system_prompt=SYSTEM_PROMPT,
    server_url="",
):
    """Calls Gemini API once with RAG context."""
    if not client:
        return "", "No Gemini API key provided."
    return get_response_with_failover(
        api_keys=[client],
        conversation=conversation,
        rag_results=rag_results,
        model=model,
        system_prompt=system_prompt,
        server_url=server_url,
    )


def get_response_with_failover(
    api_keys=None,
    conversation=None,
    rag_results=None,
    model=None,
    system_prompt=SYSTEM_PROMPT,
    server_url="",
):
    """Try up to 4 configured Gemini keys in order with automatic failover and admin alerts.

    Raw API keys are never logged or returned to the caller.
    """
    key_list = api_keys if api_keys is not None else configured_gemini_key_entries()
    system_instruction = build_gemini_system_instruction(
        system_prompt=system_prompt,
        rag_results=rag_results or [],
    )
    contents = build_gemini_contents(conversation or [])
    if not contents:
        return "", "Conversation message is empty."

    return generate_text(
        system_prompt=system_instruction,
        contents=contents,
        api_keys=key_list,
        model=model or get_generation_model(),
        temperature=TEMPERATURE,
        max_output_tokens=MAX_TOKENS,
        server_url=server_url,
    )
