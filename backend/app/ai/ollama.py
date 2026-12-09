"""Translate between Ollama chat messages and the advisor's tool-call format."""

import json
from uuid import uuid4


def request_payload(model, messages, tools, required, json_schema, max_tokens):
    history = []
    names_by_call = {}
    for message in messages:
        role = message["role"]
        item = {"role": role, "content": message.get("content") or ""}
        if role == "assistant" and message.get("tool_calls"):
            item["tool_calls"] = []
            for call in message["tool_calls"]:
                function = call["function"]
                name = function["name"]
                names_by_call[call["id"]] = name
                item["tool_calls"].append(
                    {"function": {"name": name, "arguments": json.loads(function["arguments"])}}
                )
        if role == "tool":
            item["tool_name"] = names_by_call[message["tool_call_id"]]
        history.append(item)
    if required:
        history[0]["content"] += " Call a listed tool now before writing an answer."
    if model.partition(":")[0] == "qwen3":
        # Some Ollama versions still generate reasoning with think=false for Qwen3.
        user_message = next(
            (message for message in reversed(history) if message["role"] == "user"), None
        )
        if user_message is not None and not user_message["content"].rstrip().endswith("/no_think"):
            user_message["content"] += "\n/no_think"
    payload = {
        "model": model,
        "messages": history,
        "stream": False,
        "think": False,
        "options": {"num_predict": max_tokens, "temperature": 0},
    }
    if tools:
        payload["tools"] = [
            {
                "type": tool["type"],
                "function": {
                    key: value for key, value in tool["function"].items() if key != "strict"
                },
            }
            for tool in tools
        ]
    if json_schema:
        payload["format"] = json_schema
    return payload


def response_message(body):
    message = body["message"]
    content = message.get("content", "")
    if message.get("role") != "assistant" or not isinstance(content, str):
        raise ValueError("Invalid Ollama assistant message")
    calls = []
    for call in message.get("tool_calls") or []:
        function = call["function"]
        name, arguments = function["name"], function["arguments"]
        if not isinstance(name, str) or not isinstance(arguments, dict):
            raise ValueError("Invalid Ollama tool call")
        calls.append(
            {
                "id": uuid4().hex,
                "type": "function",
                "function": {"name": name, "arguments": json.dumps(arguments, ensure_ascii=False)},
            }
        )
    return {
        "role": "assistant",
        "content": content,
        "tool_calls": calls,
        "finish_reason": body.get("done_reason"),
    }
